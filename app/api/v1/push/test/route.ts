import { NextResponse } from "next/server";
import { sendPushToStore } from "@/lib/push";
import { getSessionStoreId, unauthorizedResponse } from "@/lib/api-auth";

// Dashboard-only route: same-origin, authenticated. storeId comes from the session
// (any storeId in the body is ignored).
export async function POST() {
  const storeId = await getSessionStoreId();
  if (!storeId) return unauthorizedResponse();

  try {
    const result = await sendPushToStore(storeId, {
      title: "🔔 Test Notification Push • OyaMarket",
      body: "Félicitations ! Vos notifications Push sont parfaitement configurées et opérationnelles.",
      data: {
        url: "/orders",
        type: "TEST",
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: `Notification envoyée (${result.successCount} reçu(s), ${result.failureCount} échec(s))`,
        result,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Push Test] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors du test de notification push" },
      { status: 500 }
    );
  }
}
