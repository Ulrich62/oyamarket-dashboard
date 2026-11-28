import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { getSessionStoreId, unauthorizedResponse } from "@/lib/api-auth";

// Dashboard-only route: same-origin, authenticated. storeId comes from the session.

export async function GET(req: NextRequest) {
  const storeId = await getSessionStoreId();
  if (!storeId) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(parseInt(searchParams.get("limit") || "20", 10), 50);

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { storeId },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      prisma.notification.count({
        where: { storeId, isRead: false },
      }),
    ]);

    return NextResponse.json(
      { notifications, unreadCount },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Notifications GET] Error:", error);
    return NextResponse.json(
      { error: "Échec de récupération des notifications" },
      { status: 500 }
    );
  }
}

const PatchSchema = z.object({
  id: z.string().optional(),
  storeId: z.string().optional(), // ignored: the session store is used
  markAll: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  const storeId = await getSessionStoreId();
  if (!storeId) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = PatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Corps de requête invalide" },
        { status: 422 }
      );
    }

    const { id, markAll } = parsed.data;

    if (markAll) {
      await prisma.notification.updateMany({
        where: { storeId, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json(
        { success: true, message: "Toutes les notifications ont été marquées comme lues" },
        { status: 200 }
      );
    }

    if (id) {
      const updated = await prisma.notification.updateMany({
        where: { id, storeId },
        data: { isRead: true },
      });
      if (updated.count === 0) {
        return NextResponse.json({ error: "Notification introuvable" }, { status: 404 });
      }
      return NextResponse.json(
        { success: true },
        { status: 200 }
      );
    }

    return NextResponse.json(
      { error: "Soit id soit markAll requis" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[Notifications PATCH] Error:", error);
    return NextResponse.json(
      { error: "Échec de la mise à jour des notifications" },
      { status: 500 }
    );
  }
}
