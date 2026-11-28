"use server";

import { requireRole, getCurrentMemberContext } from "@/lib/actions/store-context";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { OrderStatus } from "@prisma/client";
import { TO_PROCESS_STATUSES } from "@/lib/constants";
import { z } from "zod";

// ─── Helpers ────────────────────────────────────────────────────────────────

const DELIVERY_ALLOWED_STATUSES: OrderStatus[] = [
  "SHIPPED",
  "DELIVERED",
  "FAILED_DELIVERY",
  "UNREACHABLE",
];

// ─── Schemas ────────────────────────────────────────────────────────────────

const OrderSchema = z.object({
  customerName: z.string().min(1, "Le nom du client est requis"),
  customerPhone: z.string().min(1, "Le téléphone est requis"),
  quartier: z.string().optional().nullable(),
  status: z.nativeEnum(OrderStatus).default("NEW"),
  assignedToId: z.string().optional().nullable(),
  items: z.array(
    z.object({
      productId: z.string(),
      quantity: z.coerce.number().int().positive(),
      price: z.coerce.number().int().nonnegative(),
    })
  ).min(1, "La commande doit contenir au moins un produit"),
});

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

  const isToProcess =
    filters?.status === "TO_PROCESS" ||
    filters?.status === "relance" ||
    filters?.tab === "to_process" ||
    filters?.tab === "relance";

  const isAll = filters?.status === "ALL" || filters?.tab === "all";

  const where: any = {
    storeId,
    ...(effectiveAssignedToId && { assignedToId: effectiveAssignedToId }),
  };

  if (isToProcess) {
    where.status = { in: TO_PROCESS_STATUSES };
  } else if (!isAll && filters?.status && filters.status !== ("ALL" as any)) {
    where.status = filters.status as OrderStatus;
  }

  return prisma.order.findMany({
    where,
    include: {
      items: {
        include: { product: { select: { name: true, imageUrl: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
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
        include: { product: true, pack: true },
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
  
  const parsed = OrderSchema.safeParse({ ...data, status: "NEW" });
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }
  
  const totalAmount = data.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const order = await prisma.order.create({
    data: {
      storeId,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      quartier: data.quartier,
      totalAmount,
      status: "NEW",
      items: {
        create: data.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          price: item.price,
        })),
      },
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
  const context = await getCurrentMemberContext();
  const storeId = context.storeId;

  // Delivery agents may only move their own assigned orders through delivery statuses
  if (context.role === "DELIVERY") {
    if (!DELIVERY_ALLOWED_STATUSES.includes(status)) {
      return { error: "Ce statut est réservé à l'équipe de confirmation." };
    }
    const assigned = await prisma.order.findFirst({
      where: { id, storeId, assignedToId: context.userId },
      select: { id: true },
    });
    if (!assigned) {
      return { error: "Cette commande ne vous est pas assignée." };
    }
  }

  if (status === "PENDING_CONFIRMATION" && (!note || !note.trim())) {
    return {
      error:
        "Une note explicative est obligatoire pour mettre une commande en attente de confirmation.",
    };
  }

  const order = await prisma.order.update({
    where: { id, storeId },
    data: {
      status,
      ...(note && note.trim() ? { notes: note.trim() } : {}),
    },
  });

  // 🔥 Déclenchement automatique Meta CAPI Purchase si commande livrée
  if (status === "DELIVERED") {
    const { sendMetaCapiPurchase } = await import("./meta-capi");
    const capiResult = await sendMetaCapiPurchase(id);
    if ("error" in capiResult) {
      console.warn("[META CAPI] Non-bloquant:", capiResult.error);
    } else {
      console.log("[META CAPI] Purchase envoyé:", capiResult.eventId);
    }
  }

  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  return { success: true, order };
}

export async function updateOrder(
  id: string,
  data: Partial<{
    customerName: string;
    customerPhone: string;
    customerCity: string;
    quartier: string;
    notes: string | null;
    status: OrderStatus;
    assignedToId: string | null;
    items: { productId: string; quantity: number; price: number }[];
  }>
) {
  const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;

  if (data.status === "PENDING_CONFIRMATION" && (!data.notes || !data.notes.trim())) {
    const existing = await prisma.order.findUnique({
      where: { id, storeId },
      select: { notes: true },
    });
    if (!existing?.notes || !existing.notes.trim()) {
      return {
        error:
          "Une note explicative est obligatoire pour mettre une commande en attente de confirmation.",
      };
    }
  }

  // Si on met à jour les items, on les recrée entièrement
  if (data.items) {
    await prisma.orderItem.deleteMany({ where: { orderId: id } });
    const totalAmount = data.items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const order = await prisma.order.update({
      where: { id, storeId },
      data: {
        ...(data.customerName && { customerName: data.customerName }),
        ...(data.customerPhone && { customerPhone: data.customerPhone }),
        ...(data.customerCity !== undefined && { customerCity: data.customerCity }),
        ...(data.quartier !== undefined && { quartier: data.quartier }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.status && { status: data.status }),
        ...(data.assignedToId !== undefined && { assignedToId: data.assignedToId }),
        totalAmount,
        items: {
          create: data.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            price: item.price,
          })),
        },
      },
      include: { items: { include: { product: true } } },
    });
    revalidatePath("/orders");
    revalidatePath(`/orders/${id}`);
    return { success: true, order };
  }

  const order = await prisma.order.update({
    where: { id, storeId },
    data: {
      ...(data.customerName && { customerName: data.customerName }),
      ...(data.customerPhone && { customerPhone: data.customerPhone }),
      ...(data.customerCity !== undefined && { customerCity: data.customerCity }),
      ...(data.quartier !== undefined && { quartier: data.quartier }),
      ...(data.notes !== undefined && { notes: data.notes }),
      ...(data.status && { status: data.status }),
      ...(data.assignedToId !== undefined && { assignedToId: data.assignedToId }),
    },
  });

  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  return { success: true, order };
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

  const order = await prisma.order.update({
    where: { id: orderId, storeId: context.storeId },
    data: { assignedToId: deliveryAgentId },
  });

  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);

  return { success: true, order };
}

export async function deleteOrder(id: string) {
  const context = await getCurrentMemberContext();
  if (context.role === "DELIVERY") {
    throw new Error("Action non autorisée pour les livreurs");
  }
  const storeId = context.storeId;
  await prisma.orderItem.deleteMany({ where: { orderId: id } });
  await prisma.order.delete({ where: { id, storeId } });
  revalidatePath("/orders");
  return { success: true };
}
