import "server-only";
import { redirect } from "next/navigation";
import { getCurrentMemberContext } from "@/lib/actions/store-context";

/** Pages reserved to the confirmation team: delivery agents are sent to their orders. */
export async function redirectDeliveryToOrders() {
  const context = await getCurrentMemberContext().catch(() => null);
  if (context?.role === "DELIVERY") redirect("/orders");
}
