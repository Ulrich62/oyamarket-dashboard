import { getProduct } from "@/lib/actions/products";
import { getCurrentMemberContext } from "@/lib/actions/store-context";
import { ProductForm } from "@/components/products/product-form";
import { DeleteProductButton } from "@/components/products/delete-product-button";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirectDeliveryToOrders } from "@/lib/role-guard";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await redirectDeliveryToOrders();
  let context;
  try {
    context = await getCurrentMemberContext();
  } catch {
    context = null;
  }

  if (context?.role === "DELIVERY") {
    redirect("/orders");
  }

  const { id } = await params;
  const product = await getProduct(id);

  if (!product) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Link
          href="/products"
          className="flex items-center gap-2 text-ink-3 hover:text-ink transition-colors text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Catalogue
        </Link>
        <span className="text-ink-4">/</span>
        <span className="text-sm text-ink">{product.name}</span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink tracking-tight">Modifier le produit</h1>
          <p className="text-sm text-ink-3 mt-0.5">
            Modifiez les informations du produit.
          </p>
        </div>
        <DeleteProductButton
          productId={product.id}
          productName={product.name}
          variant="button"
        />
      </div>

      <ProductForm product={product} />
    </div>
  );
}
