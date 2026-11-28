import { getMedias } from "@/lib/actions/media";
import { getCurrentMemberContext } from "@/lib/actions/store-context";
import { redirect } from "next/navigation";
import { MediaGallery } from "@/components/media/media-gallery";
import { redirectDeliveryToOrders } from "@/lib/role-guard";

export const dynamic = "force-dynamic";

export default async function MediaPage() {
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

  const medias = await getMedias();

  return <MediaGallery initialMedias={medias} />;
}
