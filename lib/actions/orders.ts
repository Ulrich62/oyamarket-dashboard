"use server";

import { requireRole, getCurrentMemberContext } from "@/lib/actions/store-context";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { OrderStatus, Prisma } from "@prisma/client";
import { TO_PROCESS_STATUSES } from "@/lib/constants";
import { priceOrderItem, type PricedOrderItem } from "@/lib/order-pricing";
import { normalizeBeninPhone } from "@/lib/phone";
import { sendMetaCapiPurchase } from "@/lib/meta-capi";
import {
  canTransition,
  stockDelta,
  isEditableStatus,
  LOCKED_STATUSES,
} from "@/lib/order-status";
import { z } from "zod";

// ─── Helpers ────────────────────────────────────────────────────────────────

const DELIVERY_ALLOWED_STATUSES: OrderStatus[] = [
  "SHIPPED",
  "DELIVERED",
  "FAILED_DELIVERY",
  "UNREACHABLE",
];

type Tx = Prisma.TransactionClient;

/** Units per product held by an order (packs count their physical units). */
type StockLine = { productId: string; unitsCount: number; quantity: number; packId: string | null };

function unitsByProduct(items: StockLine[]) {
  const map = new Map<string, number>();
  // Legacy lines (before packs) kept the default unitsCount=1 whatever the quantity
  for (const it of items) {
    const units = it.packId ? it.unitsCount : Math.max(it.unitsCount, it.quantity);
    map.set(it.productId, (map.get(it.productId) ?? 0) + units);
  }
  return map;
}

/** Applies a stock movement (-1 = take units out, +1 = put them back). */
async function applyStock(
  tx: Tx,
  storeId: string,
  items: StockLine[],
  direction: -1 | 1
) {
  for (const [productId, units] of unitsByProduct(items)) {
    await tx.product.updateMany({
      where: { id: productId, storeId },
      data: { stock: direction === -1 ? { decrement: units } : { increment: units } },
    });
  }
}

/**
 * Prices manual order lines from the DB (packs, units). The confirmation team may
 * override the unit price (negotiated price, phone order); it must stay positive.
 */
async function priceManualItems(
  tx: Tx | typeof prisma,
  storeId: string,
  items: { productId: string; quantity: number; price?: number }[]
): Promise<PricedOrderItem[] | { error: string }> {
  const productIds = Array.from(new Set(items.map((i) => i.productId)));
  const products = await tx.product.findMany({
    where: { id: { in: productIds }, storeId, deletedAt: null },
    include: { packs: true },
  });
  if (products.length !== productIds.length) {
    return { error: "Un ou plusieurs produits sont invalides." };
  }
  const map = new Map(products.map((p) => [p.id, p]));
  const priced: PricedOrderItem[] = [];
  for (const item of items) {
    const r = priceOrderItem(map.get(item.productId)!, item);
    if ("error" in r) return r;
    if (item.price !== undefined && item.price > 0 && item.price !== r.unitPrice) {
      priced.push({ ...r, unitPrice: item.price, totalPrice: item.price * item.quantity });
    } else {
      priced.push(r);
    }
  }
  return priced;
}

function itemCreateData(items: PricedOrderItem[]) {
  return items.map((item) => ({
    productId: item.productId,
    packId: item.packId,
    packName: item.packName,
    quantity: item.quantity,
    unitsCount: item.unitsCount,
    unitPrice: item.unitPrice,
    totalPrice: item.totalPrice,
    price: item.unitPrice,
  }));
}

// ─── Schemas ────────────────────────────────────────────────────────────────

const ItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.coerce.number().int().positive().max(100),
  price: z.coerce.number().int().nonnegative().optional(),
});

const OrderSchema = z.object({
  customerName: z.string().trim().min(1, "Le nom du client est requis").max(100),
  customerPhone: z.string().trim().min(1, "Le téléphone est requis").max(30),
  quartier: z.string().trim().max(200).optional().nullable(),
  items: z.array(ItemSchema).min(1, "La commande doit contenir au moins un produit").max(20),
});

const UpdateOrderSchema = z.object({
  customerName: z.string().trim().min(1).max(100).optional(),
  customerPhone: z.string().trim().min(1).max(30).optional(),
  customerCity: z.string().trim().max(100).optional().nullable(),
  quartier: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  assignedToId: z.string().optional().nullable(),
  items: z.array(ItemSchema).min(1).max(20).optional(),
});

const STATUS_FILTERS = new Set<string>([...Object.values(OrderStatus), "TO_PROCESS", "relance", "ALL"]);

// ─── Server Actions — Orders ─────────────────────────────────────────────────

export async function getOrders(filters?: {
  status?: OrderStatus | "TO_PROCESS" | "relance" | "ALL";
  assignedToId?: string;
  tab?: string;
}) {
  const context = await getCurrentMemberContext();
  const storeId = context.storeId;

  // Si le rôle est DELIVERY, filtrer automatiquement sur ses propres commandes assignées
  const isDeliveryRole = context.role === "DELIVERY";
  const effectiveAssignedToId = isDeliveryRole
    ? context.userId
    : filters?.assignedToId;

  const status = filters?.status && STATUS_FILTERS.has(filters.status) ? filters.status : undefined;

  const isToProcess =
    status === "TO_PROCESS" ||
    status === "relance" ||
    filters?.tab === "to_process" ||
    filters?.tab === "relance";

  const isAll = status === "ALL" || filters?.tab === "all";

  const where: Prisma.OrderWhereInput = {
    storeId,
    ...(effectiveAssignedToId && { assignedToId: effectiveAssignedToId }),
  };

  if (isToProcess) {
    where.status = { in: TO_PROCESS_STATUSES };
  } else if (!isAll && status) {
    where.status = status as OrderStatus;
  }

  return prisma.order.findMany({
    where,
    include: {
      items: {
        include: { product: { select: { name: true, imageUrl: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
}

export async function getOrder(id: string) {
  const context = await getCurrentMemberContext();
  const storeId = context.storeId;

  return prisma.order.findFirst({
    where: {
      id,
      storeId,
      // Un livreur ne peut consulter que la commande qui lui est assignée
      ...(context.role === "DELIVERY" ? { assignedToId: context.userId } : {}),
    },
    include: {
      items: {
        include: {
          product: {
            select: { id: true, name: true, imageUrl: true, price: true, slug: true },
          },
          pack: true,
        },
      },
    },
  });
}

export async function createOrder(data: {
  customerName: string;
  customerPhone: string;
  quartier?: string;
  items: { productId: string; quantity: number; price: number }[];
}) {
  const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;

  const parsed = OrderSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const customerPhone = normalizeBeninPhone(parsed.data.customerPhone);
  if (!customerPhone) return { error: "Numéro de téléphone invalide (format 01 XX XX XX XX)." };

  const priced = await priceManualItems(prisma, storeId, parsed.data.items);
  if ("error" in priced) return { error: priced.error };

  const order = await prisma.order.create({
    data: {
      storeId,
      customerName: parsed.data.customerName,
      customerPhone,
      quartier: parsed.data.quartier ?? null,
      totalAmount: priced.reduce((sum, i) => sum + i.totalPrice, 0),
      status: "NEW",
      items: { create: itemCreateData(priced) },
    },
    include: { items: true },
  });

  revalidatePath("/orders");
  return { success: true, order };
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus,
  note?: string
) {
  if (!Object.values(OrderStatus).includes(status)) return { error: "Statut invalide." };

  const context = await getCurrentMemberContext();
  const storeId = context.storeId;

  if (context.role === "DELIVERY" && !DELIVERY_ALLOWED_STATUSES.includes(status)) {
    return { error: "Ce statut est réservé à l'équipe de confirmation." };
  }

  if (status === "PENDING_CONFIRMATION" && (!note || !note.trim())) {
    return {
      error:
        "Une note explicative est obligatoire pour mettre une commande en attente de confirmation.",
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.order.findFirst({
      where: {
        id,
        storeId,
        // Delivery agents may only move their own assigned orders
        ...(context.role === "DELIVERY" ? { assignedToId: context.userId } : {}),
      },
      select: { status: true, items: { select: { productId: true, unitsCount: true, quantity: true, packId: true } } },
    });
    if (!current) {
      return {
        error:
          context.role === "DELIVERY"
            ? "Cette commande ne vous est pas assignée."
            : "Commande introuvable.",
      } as const;
    }
    if (current.status === status) return { unchanged: true, from: current.status } as const;

    if (!canTransition(current.status, status, context.role)) {
      return { error: "Seul un administrateur peut modifier une commande livrée ou annulée." } as const;
    }

    // Conditional update: a concurrent change makes this a no-op instead of a double side effect
    const updated = await tx.order.updateMany({
      where: { id, storeId, status: current.status },
      data: { status, ...(note && note.trim() ? { notes: note.trim().slice(0, 2000) } : {}) },
    });
    if (updated.count !== 1) {
      return { error: "La commande a été modifiée entre-temps. Rechargez la page." } as const;
    }

    const delta = stockDelta(current.status, status);
    if (delta !== 0) await applyStock(tx, storeId, current.items, delta);

    return { from: current.status } as const;
  });

  if ("error" in result) return { error: result.error };

  // 🔥 Meta CAPI Purchase uniquement sur une vraie transition vers DELIVERED, après la réponse
  if (status === "DELIVERED" && result.from !== "DELIVERED") {
    after(async () => {
      const capiResult = await sendMetaCapiPurchase(id, storeId);
      if ("error" in capiResult) console.warn("[META CAPI] Non-bloquant:", capiResult.error);
      else console.log("[META CAPI] Purchase envoyé:", capiResult.eventId);
    });
  }

  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  return { success: true };
}

export async function updateOrder(
  id: string,
  data: Partial<{
    customerName: string;
    customerPhone: string;
    customerCity: string;
    quartier: string;
    notes: string | null;
    assignedToId: string | null;
    items: { productId: string; quantity: number; price: number }[];
  }>
) {
  const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;

  // Status changes must go through updateOrderStatus (transitions, stock, Purchase)
  const parsed = UpdateOrderSchema.safeParse(data);
  if (!parsed.success) return { error: "Données invalides." };
  const d = parsed.data;

  let customerPhone: string | undefined;
  if (d.customerPhone !== undefined) {
    const normalized = normalizeBeninPhone(d.customerPhone);
    if (!normalized) return { error: "Numéro de téléphone invalide (format 01 XX XX XX XX)." };
    customerPhone = normalized;
  }

  if (d.assignedToId) {
    const member = await prisma.storeMember.findFirst({
      where: { userId: d.assignedToId, storeId },
      select: { id: true },
    });
    if (!member) return { error: "Membre introuvable dans cette boutique." };
  }

  const fields: Prisma.OrderUpdateManyMutationInput & { assignedToId?: string | null } = {
    ...(d.customerName && { customerName: d.customerName }),
    ...(customerPhone && { customerPhone }),
    ...(d.customerCity !== undefined && { customerCity: d.customerCity }),
    ...(d.quartier !== undefined && { quartier: d.quartier }),
    ...(d.notes !== undefined && { notes: d.notes }),
    ...(d.assignedToId !== undefined && { assignedToId: d.assignedToId }),
  };

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findFirst({ where: { id, storeId }, select: { status: true } });
    if (!existing) return { error: "Commande introuvable." };

    if (d.items) {
      if (!isEditableStatus(existing.status)) {
        return { error: "Les articles ne sont modifiables qu'avant confirmation." };
      }
      const priced = await priceManualItems(tx, storeId, d.items);
      if ("error" in priced) return priced;
      // Lock the order in an editable status (a concurrent confirmation makes this fail)
      const locked = await tx.order.updateMany({
        where: { id, storeId, status: existing.status },
        data: { updatedAt: new Date() },
      });
      if (locked.count !== 1) return { error: "La commande a été modifiée entre-temps. Rechargez la page." };
      await tx.orderItem.deleteMany({ where: { orderId: id, order: { storeId } } });
      await tx.order.update({
        where: { id },
        data: {
          ...fields,
          totalAmount: priced.reduce((sum, i) => sum + i.totalPrice, 0),
          items: { create: itemCreateData(priced) },
        },
      });
    } else {
      await tx.order.updateMany({ where: { id, storeId }, data: fields });
    }
    return { ok: true };
  });

  if ("error" in result) return { error: result.error };

  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  return { success: true };
}

export async function assignOrderDelivery(
  orderId: string,
  deliveryAgentId: string | null
) {
  const context = await getCurrentMemberContext();
  if (context.role === "DELIVERY") {
    return { error: "Action non autorisée" };
  }

  if (deliveryAgentId) {
    const agent = await prisma.storeMember.findFirst({
      where: {
        userId: deliveryAgentId,
        storeId: context.storeId,
      },
    });
    if (!agent) {
      return { error: "Livreur introuvable dans cette boutique." };
    }
  }

  const updated = await prisma.order.updateMany({
    where: { id: orderId, storeId: context.storeId },
    data: { assignedToId: deliveryAgentId },
  });
  if (updated.count !== 1) return { error: "Commande introuvable." };

  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);

  return { success: true };
}

export async function deleteOrder(id: string) {
  const { storeId, role } = await requireRole(["ADMIN", "STAFF"]);

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id, storeId },
      select: { status: true, items: { select: { productId: true, unitsCount: true, quantity: true, packId: true } } },
    });
    if (!order) return { error: "Commande introuvable." };
    if (LOCKED_STATUSES.includes(order.status) && role !== "ADMIN") {
      return { error: "Seul un administrateur peut supprimer une commande livrée ou annulée." };
    }
    // Units still held by the order go back to stock
    if (stockDelta(order.status, "CANCELED") === 1) await applyStock(tx, storeId, order.items, 1);
    await tx.order.delete({ where: { id } }); // items cascade
    return { ok: true };
  });

  if ("error" in result) return { error: result.error };
  revalidatePath("/orders");
  return { success: true };
}
