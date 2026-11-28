/**
 * Server-side order pricing.
 *
 * The client never sets the price: its `price` field is only used as a hint to
 * identify which pack was selected when no `packId` is sent (packs stored in
 * `landingData` JSON have no id). The price actually charged always comes from
 * the database (ProductPack, landingData.packs or Product.price).
 */

export type RelationalPack = {
  id: string;
  name: string;
  quantity: number;
  price: number;
};

export type PricableProduct = {
  id: string;
  name: string;
  price: number;
  packs: RelationalPack[];
  landingData: unknown;
};

export type OrderItemInput = {
  productId: string;
  packId?: string | null;
  quantity: number;
  price?: number;
};

export type PricedOrderItem = {
  productId: string;
  packId: string | null;
  packName: string | null;
  quantity: number;
  unitsCount: number;
  unitPrice: number;
  totalPrice: number;
};

type PackCandidate = {
  id: string | null;
  name: string | null;
  quantity: number;
  price: number;
};

function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

/** Valid packs declared in `landingData.packs` (JSON, without id). */
export function getLandingPacks(landingData: unknown): PackCandidate[] {
  if (!landingData || typeof landingData !== "object") return [];
  const packs = (landingData as { packs?: unknown }).packs;
  if (!Array.isArray(packs)) return [];

  return packs.flatMap((raw): PackCandidate[] => {
    if (!raw || typeof raw !== "object") return [];
    const p = raw as { quantity?: unknown; price?: unknown; label?: unknown };
    if (!isPositiveInt(p.quantity) || !isPositiveInt(p.price)) return [];
    return [
      {
        id: null,
        name: typeof p.label === "string" && p.label.trim() ? p.label.trim() : null,
        quantity: p.quantity,
        price: p.price,
      },
    ];
  });
}

export function priceOrderItem(
  product: PricableProduct,
  item: OrderItemInput
): PricedOrderItem | { error: string } {
  let chosen: PackCandidate;

  if (item.packId) {
    const pack = product.packs.find((pk) => pk.id === item.packId);
    if (!pack) {
      return { error: `Pack invalide pour le produit ${product.id}.` };
    }
    chosen = pack;
  } else {
    const candidates: PackCandidate[] =
      product.packs.length > 0 ? product.packs : getLandingPacks(product.landingData);
    const matched =
      item.price !== undefined
        ? candidates.find((c) => c.price === item.price)
        : undefined;

    chosen = matched ?? { id: null, name: null, quantity: 1, price: product.price };
  }

  return {
    productId: product.id,
    packId: chosen.id,
    packName: chosen.name,
    quantity: item.quantity,
    unitsCount: chosen.quantity * item.quantity,
    unitPrice: chosen.price,
    totalPrice: chosen.price * item.quantity,
  };
}
