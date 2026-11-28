"use server";

import { getCurrentMemberContext, requireAdminStoreId } from "@/lib/actions/store-context";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const SettingsSchema = z.object({
  name: z.string().trim().min(1).max(100),
  currency: z.enum(["XOF", "USD", "EUR"]).default("XOF"),
  pixelId: z
    .string()
    .trim()
    .regex(/^(\d{8,20})?$/, "Pixel ID invalide (chiffres uniquement)")
    .optional()
    .nullable(),
  capiToken: z.string().trim().max(500).optional().nullable(),
});

export async function getStoreSettings() {
  const { storeId, role } = await getCurrentMemberContext();
  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return null;
  // The Meta CAPI token is a secret: only admins (who can edit it) receive it
  return role === "ADMIN" ? store : { ...store, capiToken: null };
}

export async function updateStoreSettings(data: {
  name: string;
  currency: string;
  pixelId?: string;
  capiToken?: string;
}) {
  const { storeId } = await requireAdminStoreId();

  const parsed = SettingsSchema.safeParse(data);
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const store = await prisma.store.update({
    where: { id: storeId },
    data: {
      name: parsed.data.name,
      currency: parsed.data.currency,
      pixelId: parsed.data.pixelId || null,
      capiToken: parsed.data.capiToken || null,
    },
  });

  revalidatePath("/settings");
  return { success: true, store };
}
