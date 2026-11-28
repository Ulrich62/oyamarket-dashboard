import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { createOrderNotification } from "@/lib/notifications";
import { sendMetaCapiLead } from "@/lib/actions/meta-capi";
import { priceOrderItem, type PricedOrderItem } from "@/lib/order-pricing";
import { normalizeBeninPhone } from "@/lib/phone";

// Anti-abuse limits (fake orders pollute Meta Lead optimisation)
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000; // same phone + same product
const MAX_ORDERS_PER_PHONE_PER_DAY = 5;

function getCorsHeaders(req: NextRequest) {
  const origin = req.headers.get("origin");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };

  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  } else {
    headers["Access-Control-Allow-Origin"] = "*";
  }

  return headers;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 200, headers: getCorsHeaders(req) });
}

/**
 * POST /api/v1/orders
 * Creates a new order for the given store.
 * Public endpoint — called from the storefront form.
 *
 * Body:
 * {
 *   storeId: string,
 *   customerName: string,
 *   customerPhone: string,
 *   customerCity?: string,
 *   quartier?: string,
 *   notes?: string,
 *   eventId?: string,    // Meta event_id for Lead deduplication
 *   fbc?: string,        // Facebook click ID (from _fbc cookie)
 *   fbp?: string,        // Facebook browser ID (from _fbp cookie)
 *   items: [{ productId: string, packId?: string, quantity: number, price?: number }]
 *   (price is only a hint to identify a landingData pack; the charged price comes from the DB)
 * }
 */

const OrderSchema = z.object({
  storeId: z.string().trim().min(1, "storeId requis"),
  customerName: z.string().trim().min(2, "customerName requis").max(100),
  customerPhone: z.string().trim().min(1, "customerPhone requis").max(30),
  customerCity: z.string().trim().optional().nullable(),
  quartier: z.string().trim().optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  eventId: z.string().trim().optional().nullable(),
  fbc: z.string().trim().optional().nullable(),
  fbp: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        packId: z.string().trim().optional().nullable(),
        quantity: z.number().int().positive().max(20).default(1),
        price: z.number().int().nonnegative().optional(),
      })
    )
    .min(1, "Au moins un article est requis")
    .max(10),
});

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Corps de requête JSON invalide." },
      { status: 400, headers: corsHeaders }
    );
  }

  const parsed = OrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Données invalides.", details: parsed.error.flatten().fieldErrors },
      { status: 422, headers: corsHeaders }
    );
  }

  const {
    storeId,
    customerName,
    customerPhone: rawPhone,
    customerCity,
    quartier,
    notes,
    eventId,
    fbc,
    fbp,
    items,
  } = parsed.data;

  const customerPhone = normalizeBeninPhone(rawPhone);
  if (!customerPhone) {
    return NextResponse.json(
      { error: "Numéro de téléphone invalide. Format attendu : 01 XX XX XX XX." },
      { status: 422, headers: corsHeaders }
    );
  }

  // Verify store exists and retrieve pixel / CAPI configuration
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true, pixelId: true, capiToken: true },
  });
  if (!store) {
    return NextResponse.json(
      { error: "Boutique introuvable." },
      { status: 404, headers: corsHeaders }
    );
  }

  // Verify all products belong to the store and are active
  const productIds = Array.from(new Set(items.map((i) => i.productId)));
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, storeId, isActive: true, deletedAt: null },
    include: { packs: true },
  });
  if (products.length !== productIds.length) {
    return NextResponse.json(
      { error: "Un ou plusieurs produits sont invalides ou inactifs." },
      { status: 400, headers: corsHeaders }
    );
  }

  const productMap = new Map(products.map((p) => [p.id, p]));

  // Anti-abuse: daily cap per phone, and idempotent replay of an identical recent order
  const now = Date.now();
  const recentOrders = await prisma.order.findMany({
    where: { storeId, customerPhone, createdAt: { gte: new Date(now - 24 * 60 * 60 * 1000) } },
    select: { id: true, createdAt: true, items: { select: { productId: true } } },
    orderBy: { createdAt: "desc" },
  });
  if (recentOrders.length >= MAX_ORDERS_PER_PHONE_PER_DAY) {
    return NextResponse.json(
      { error: "Trop de commandes pour ce numéro aujourd'hui. Contactez-nous sur WhatsApp." },
      { status: 429, headers: corsHeaders }
    );
  }
  const duplicate = recentOrders.find(
    (o) =>
      now - o.createdAt.getTime() < DUPLICATE_WINDOW_MS &&
      o.items.some((it) => productIds.includes(it.productId))
  );
  if (duplicate) {
    // Same customer re-submitting (double tap, retry): return the existing order, no new notification / CAPI Lead
    const existing = await prisma.order.findUnique({
      where: { id: duplicate.id },
      select: {
        id: true,
        status: true,
        totalAmount: true,
        customerName: true,
        customerCity: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            productId: true,
            packId: true,
            packName: true,
            quantity: true,
            unitsCount: true,
            unitPrice: true,
            totalPrice: true,
          },
        },
      },
    });
    return NextResponse.json(
      { success: true, order: existing, duplicate: true, eventId: `lead_${duplicate.id}` },
      { status: 200, headers: corsHeaders }
    );
  }

  // Prices and physical units are computed server-side only (client price is a pack hint, never trusted)
  const computedItems: PricedOrderItem[] = [];
  for (const item of items) {
    const priced = priceOrderItem(productMap.get(item.productId)!, item);
    if ("error" in priced) {
      return NextResponse.json({ error: priced.error }, { status: 400, headers: corsHeaders });
    }
    computedItems.push(priced);
  }

  const totalAmount = computedItems.reduce((sum, item) => sum + item.totalPrice, 0);

  const order = await prisma.order.create({
    data: {
      storeId,
      customerName,
      customerPhone,
      customerCity: customerCity ?? null,
      quartier: quartier ?? null,
      notes: notes ?? null,
      totalAmount,
      status: "NEW",
      fbc: fbc ?? null,
      fbp: fbp ?? null,
      items: {
        create: computedItems.map((item) => ({
          productId: item.productId,
          packId: item.packId,
          packName: item.packName,
          quantity: item.quantity,
          unitsCount: item.unitsCount,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
          price: item.unitPrice,
        })),
      },
    },
    select: {
      id: true,
      status: true,
      totalAmount: true,
      customerName: true,
      customerCity: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          productId: true,
          packId: true,
          packName: true,
          quantity: true,
          unitsCount: true,
          unitPrice: true,
          totalPrice: true,
        },
      },
    },
  });

  // Trigger in-app notification & Web Push
  createOrderNotification({
    id: order.id,
    storeId,
    customerName,
    totalAmount,
    customerCity: customerCity ?? null,
    items: computedItems.map((i) => ({
      packName: i.packName,
      quantity: i.quantity,
    })),
  }).catch((notifErr) => {
    console.error("[Orders] Notification dispatch failed:", notifErr);
  });

  // Meta CAPI : Déclenchement sécurisé du Lead côté serveur pour déduplication Pixel
  const leadEventId = eventId || `lead_${order.id}_${Date.now()}`;
  if (store.pixelId && store.capiToken) {
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
    const clientUserAgent = req.headers.get("user-agent") || null;
    const sourceUrl = req.headers.get("referer") || undefined;
    const firstProduct = products[0];

    sendMetaCapiLead({
      pixelId: store.pixelId,
      capiToken: store.capiToken,
      orderId: order.id,
      eventId: leadEventId,
      customerName,
      customerPhone,
      customerCity: customerCity ?? undefined,
      totalAmount,
      currency: "XOF",
      fbc: fbc ?? undefined,
      fbp: fbp ?? undefined,
      clientIp,
      clientUserAgent,
      sourceUrl,
      contentName: firstProduct?.name ?? "Commande OyaMarket",
      contentIds: productIds,
    }).catch((capiErr) => {
      console.error("[META CAPI Lead] Erreur non-bloquante:", capiErr);
    });
  }

  return NextResponse.json({ success: true, order, eventId: leadEventId }, { status: 201, headers: corsHeaders });
}
