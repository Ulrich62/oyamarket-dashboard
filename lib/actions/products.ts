"use server";

import { requireRole } from "@/lib/actions/store-context";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";

// ─── Helpers ────────────────────────────────────────────────────────────────

function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// ─── Schemas de validation ────────────────────────────────────────────────────

const ProductSchema = z.object({
  name: z.string().min(1, "Le nom est requis").max(200),
  slug: z.string().max(200).optional().nullable(),
  category: z.string().max(100).optional().nullable(),
  price: z.coerce.number().int().positive("Le prix doit être positif"),
  compareAtPrice: z.coerce.number().int().nonnegative().optional().nullable(),
  costPrice: z.coerce.number().int().nonnegative().optional().nullable(),
  // Can be negative after confirmed orders beyond stock (oversell signal)
  stock: z.coerce.number().int().min(-1_000_000).max(1_000_000).default(100),
  isActive: z.coerce.boolean().default(true),
  imageUrl: z
    .string()
    .max(2000)
    .refine((v) => v === "" || /^https:\/\//.test(v) || v.startsWith("/"), "URL d'image invalide (https requis)")
    .optional()
    .nullable(),
  isFeatured: z.coerce.boolean().default(false),
  featuredOrder: z.coerce.number().int().default(0),
  landingData: z.any().optional().nullable(),
});

const PackSchema = z.object({
  id: z.string().optional().nullable(),
  name: z.string().max(200).optional().nullable(),
  subtitle: z.string().max(300).optional().nullable(),
  badge: z.string().max(100).optional().nullable(),
  quantity: z.coerce.number().int().min(1).max(1000),
  price: z.coerce.number().int().positive(),
  compareAtPrice: z.coerce.number().int().nonnegative().optional().nullable(),
  isPopular: z.coerce.boolean().optional(),
});
type PackInput = z.infer<typeof PackSchema>;

/**
 * Packs from the form. `undefined` = field absent (leave packs untouched),
 * `{ error }` = present but invalid (never wipe packs on a bad payload).
 */
function parsePacks(formData: FormData): PackInput[] | undefined | { error: string } {
  const rawPacks = formData.get("packs");
  if (typeof rawPacks !== "string") return undefined;
  if (!rawPacks.trim()) return [];
  let json: unknown;
  try {
    json = JSON.parse(rawPacks);
  } catch {
    return { error: "Packs invalides." };
  }
  const parsed = z.array(PackSchema).max(20).safeParse(json);
  if (!parsed.success) return { error: "Packs invalides (quantité et prix positifs requis)." };
  return parsed.data;
}

function packData(pack: PackInput, idx: number, productName: string) {
  return {
    name: pack.name || `${pack.quantity}x ${productName}`,
    subtitle: pack.subtitle || null,
    badge: pack.badge || null,
    quantity: pack.quantity,
    price: pack.price,
    compareAtPrice: pack.compareAtPrice ?? null,
    isPopular: Boolean(pack.isPopular),
    position: idx,
  };
}

/** Upserts packs by id so existing pack ids (used by storefronts and orders) stay stable. */
async function syncPacks(
  tx: Prisma.TransactionClient,
  productId: string,
  productName: string,
  packs: PackInput[]
) {
  const existing = await tx.productPack.findMany({ where: { productId }, select: { id: true } });
  const existingIds = new Set(existing.map((p) => p.id));
  const keptIds = new Set<string>();

  for (const [idx, pack] of packs.entries()) {
    const data = packData(pack, idx, productName);
    if (pack.id && existingIds.has(pack.id)) {
      keptIds.add(pack.id);
      await tx.productPack.update({ where: { id: pack.id }, data });
    } else {
      await tx.productPack.create({ data: { ...data, productId } });
    }
  }

  const removed = [...existingIds].filter((id) => !keptIds.has(id));
  if (removed.length > 0) {
    await tx.productPack.deleteMany({ where: { productId, id: { in: removed } } });
  }
}

function landingJson(value: unknown) {
  return value === null || value === undefined ? Prisma.DbNull : (value as Prisma.InputJsonValue);
}

// ─── Server Actions — Products ────────────────────────────────────────────────

export async function getProducts() {
  const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;
  return prisma.product.findMany({
    where: { storeId, deletedAt: null },
    include: {
      packs: { orderBy: { position: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getProduct(id: string) {
  const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;
  return prisma.product.findFirst({
    where: { id, storeId, deletedAt: null },
    include: {
      packs: { orderBy: { position: "asc" } },
    },
  });
}

export async function createProduct(formData: FormData) {
  try {
    const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;

    let landingDataParsed = null;
    const rawLanding = formData.get("landingData");
    if (typeof rawLanding === "string" && rawLanding.trim()) {
      try {
        landingDataParsed = JSON.parse(rawLanding);
      } catch {
        // Ignorer erreur de parse JSON
      }
    }

    const packsParsed = parsePacks(formData);
    if (packsParsed && "error" in packsParsed) return { error: packsParsed.error };

    const rawName = String(formData.get("name") || "").trim();
    const rawSlugInput = formData.get("slug") ? String(formData.get("slug")).trim() : "";
    const rawSlug = rawSlugInput ? generateSlug(rawSlugInput) : generateSlug(rawName);

    const rawPrice = formData.get("price");
    const rawCompare = formData.get("compareAtPrice");
    const rawCost = formData.get("costPrice");
    const rawStock = formData.get("stock");

    const raw = {
      name: rawName,
      slug: rawSlug,
      category: formData.get("category") ? String(formData.get("category")).trim() : null,
      price: rawPrice !== null && rawPrice !== "" && !isNaN(Number(rawPrice)) ? Number(rawPrice) : null,
      compareAtPrice: rawCompare !== null && rawCompare !== "" && !isNaN(Number(rawCompare)) ? Number(rawCompare) : null,
      costPrice: rawCost !== null && rawCost !== "" && !isNaN(Number(rawCost)) ? Number(rawCost) : null,
      stock: rawStock !== null && rawStock !== "" && !isNaN(Number(rawStock)) ? Number(rawStock) : 100,
      isActive: formData.get("isActive") !== "false",
      imageUrl: formData.get("imageUrl") ? String(formData.get("imageUrl")).trim() : null,
      isFeatured: formData.get("isFeatured") === "true",
      featuredOrder: formData.get("featuredOrder") ? Number(formData.get("featuredOrder")) : 0,
      landingData: landingDataParsed,
    };

    const parsed = ProductSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.flatten().fieldErrors };
    }

    const data = parsed.data;
    const finalSlug = data.slug || generateSlug(data.name);

    const existing = await prisma.product.findFirst({
      where: {
        storeId,
        slug: finalSlug,
      },
    });

    if (existing) {
      return { error: { slug: ["Cet identifiant URL (slug) est déjà utilisé par un autre produit (éventuellement archivé)."] } };
    }

    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          storeId,
          name: data.name,
          slug: finalSlug,
          category: data.category ?? null,
          price: data.price,
          compareAtPrice: data.compareAtPrice ?? null,
          costPrice: data.costPrice ?? null,
          stock: data.stock,
          isActive: data.isActive,
          imageUrl: data.imageUrl || null,
          isFeatured: data.isFeatured,
          featuredOrder: data.featuredOrder,
          landingData: landingJson(data.landingData),
        },
      });

      if (packsParsed && packsParsed.length > 0) {
        await tx.productPack.createMany({
          data: packsParsed.map((pack, idx) => ({ ...packData(pack, idx, p.name), productId: p.id })),
        });
      }

      return p;
    });

    revalidatePath("/products");
    return { success: true, product };
  } catch (error) {
    console.error("Error in createProduct:", error);
    return { error: "Erreur interne lors de la création du produit" };
  }
}

export async function updateProduct(id: string, formData: FormData) {
  try {
    const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;

    let landingDataParsed = null;
    const rawLanding = formData.get("landingData");
    if (typeof rawLanding === "string" && rawLanding.trim()) {
      try {
        landingDataParsed = JSON.parse(rawLanding);
      } catch {
        // Ignorer erreur de parse JSON
      }
    }

    const packsParsed = parsePacks(formData);
    if (packsParsed && "error" in packsParsed) return { error: packsParsed.error };

    const rawName = String(formData.get("name") || "").trim();
    const rawSlugInput = formData.get("slug") ? String(formData.get("slug")).trim() : "";
    const rawSlug = rawSlugInput ? generateSlug(rawSlugInput) : generateSlug(rawName);

    const rawPrice = formData.get("price");
    const rawCompare = formData.get("compareAtPrice");
    const rawCost = formData.get("costPrice");
    const rawStock = formData.get("stock");

    const raw = {
      name: rawName,
      slug: rawSlug,
      category: formData.get("category") ? String(formData.get("category")).trim() : null,
      price: rawPrice !== null && rawPrice !== "" && !isNaN(Number(rawPrice)) ? Number(rawPrice) : null,
      compareAtPrice: rawCompare !== null && rawCompare !== "" && !isNaN(Number(rawCompare)) ? Number(rawCompare) : null,
      costPrice: rawCost !== null && rawCost !== "" && !isNaN(Number(rawCost)) ? Number(rawCost) : null,
      stock: rawStock !== null && rawStock !== "" && !isNaN(Number(rawStock)) ? Number(rawStock) : 100,
      isActive: formData.get("isActive") !== "false",
      imageUrl: formData.get("imageUrl") ? String(formData.get("imageUrl")).trim() : null,
      isFeatured: formData.get("isFeatured") === "true",
      featuredOrder: formData.get("featuredOrder") ? Number(formData.get("featuredOrder")) : 0,
      landingData: landingDataParsed,
    };

    const parsed = ProductSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: parsed.error.flatten().fieldErrors };
    }

    const data = parsed.data;
    const finalSlug = data.slug || generateSlug(data.name);
    const stockInitial = formData.get("stockInitial");
    const stockSubmitted = rawStock !== null && rawStock !== "";
    const stockChanged = stockSubmitted && (stockInitial === null || Number(stockInitial) !== data.stock);

    // Vérifier l'unicité du slug pour un autre produit
    const existing = await prisma.product.findFirst({
      where: {
        storeId,
        slug: finalSlug,
        id: { not: id },
      },
    });

    if (existing) {
      return { error: { slug: ["Cet identifiant URL (slug) est déjà utilisé par un autre produit de votre boutique (éventuellement archivé)."] } };
    }

    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.update({
        where: { id, storeId },
        data: {
          name: data.name,
          slug: finalSlug,
          category: data.category ?? null,
          price: data.price,
          compareAtPrice: data.compareAtPrice ?? null,
          costPrice: data.costPrice ?? null,
          ...(stockChanged ? { stock: data.stock } : {}),
          isActive: data.isActive,
          imageUrl: data.imageUrl || null,
          isFeatured: data.isFeatured,
          featuredOrder: data.featuredOrder,
          ...(data.landingData !== undefined && data.landingData !== null
            ? { landingData: landingJson(data.landingData) }
            : {}),
        },
      });

      if (packsParsed !== undefined) {
        await syncPacks(tx, id, p.name, packsParsed);
      }

      return p;
    });

    revalidatePath("/products");
    revalidatePath(`/products/${id}`);
    return { success: true, product };
  } catch (error) {
    console.error("Error in updateProduct:", error);
    return { error: "Erreur interne lors de la mise à jour du produit" };
  }
}

export async function toggleProductFeatured(id: string) {
  const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;
  const product = await prisma.product.findFirst({
    where: { id, storeId, deletedAt: null },
    select: { id: true, isFeatured: true },
  });
  if (!product) return { error: "Produit introuvable" };

  const updated = await prisma.product.update({
    where: { id },
    data: { isFeatured: !product.isFeatured },
  });

  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  return { success: true, isFeatured: updated.isFeatured };
}

export async function deleteProduct(id: string) {
  const storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;

  try {
    // Vérifier si le produit a déjà des commandes enregistrées
    const product = await prisma.product.findFirst({ where: { id, storeId }, select: { id: true } });
    if (!product) return { error: "Produit introuvable" };

    const orderItemsCount = await prisma.orderItem.count({
      where: { productId: id },
    });

    if (orderItemsCount > 0) {
      // Si le produit a des commandes historiques : Soft-delete (archivage)
      // Cela masque immédiatement le produit du catalogue et de la boutique,
      // tout en préservant intactes les lignes de commandes passées et leurs unités.
      await prisma.product.update({
        where: { id, storeId },
        data: {
          deletedAt: new Date(),
          isActive: false,
          isFeatured: false,
          // Free the slug so a new product can reuse it
          slug: `archived-${id}`,
        },
      });
    } else {
      // Si le produit n'a aucune commande associée : suppression physique sûre
      await prisma.$transaction(async (tx) => {
        await tx.productPack.deleteMany({
          where: { productId: id },
        });
        await tx.product.delete({
          where: { id, storeId },
        });
      });
    }

    revalidatePath("/products");
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("[deleteProduct] Error:", error);
    return { error: "Échec de la suppression du produit" };
  }
}
