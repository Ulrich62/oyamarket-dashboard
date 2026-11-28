import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { getSessionStoreId, unauthorizedResponse } from "@/lib/api-auth";
import { requireRole } from "@/lib/actions/store-context";

// Only real browser push services may be registered (blocks SSRF via webpush.sendNotification)
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9.-]+\.notify\.windows\.com$/,
  /^web\.push\.apple\.com$/,
];

function isPushServiceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

// Dashboard-only route: same-origin, authenticated. storeId comes from the session.

const SubscribeSchema = z.object({
  storeId: z.string().optional(), // ignored, kept for backward compatibility with the client
  subscription: z.object({
    endpoint: z.string().max(1000).refine(isPushServiceUrl, "Service push non reconnu"),
    keys: z.object({
      p256dh: z.string().min(1, "Clé p256dh requise").max(200),
      auth: z.string().min(1, "Clé auth requise").max(100),
    }),
  }),
  userAgent: z.string().max(500).optional(),
});

export async function POST(req: NextRequest) {
  // New-order pushes contain customer data: confirmation team only
  let storeId: string;
  try {
    storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;
  } catch {
    return unauthorizedResponse();
  }

  try {
    const body = await req.json();
    const parsed = SubscribeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides" },
        { status: 422 }
      );
    }

    const { subscription, userAgent } = parsed.data;

    const saved = await prisma.pushSubscription.upsert({
      where: { endpoint: subscription.endpoint },
      update: {
        storeId,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent ?? null,
      },
      create: {
        storeId,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent ?? null,
      },
    });

    return NextResponse.json(
      { success: true, message: "Abonnement push enregistré", id: saved.id },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Push Subscribe] Error:", error);
    return NextResponse.json(
      { error: "Échec de l'enregistrement de l'abonnement push" },
      { status: 500 }
    );
  }
}

const UnsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

export async function DELETE(req: NextRequest) {
  const storeId = await getSessionStoreId();
  if (!storeId) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = UnsubscribeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Endpoint requis" }, { status: 422 });
    }

    await prisma.pushSubscription.deleteMany({
      where: { endpoint: parsed.data.endpoint, storeId },
    });

    return NextResponse.json(
      { success: true, message: "Abonnement push supprimé" },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Push Unsubscribe] Error:", error);
    return NextResponse.json(
      { error: "Échec de la suppression de l'abonnement push" },
      { status: 500 }
    );
  }
}
