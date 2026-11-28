import { NextResponse } from "next/server";
import { requireStoreId } from "@/lib/actions/store-context";

/**
 * Resolves the active store of the logged-in dashboard user for API route handlers.
 * The middleware excludes /api, so every private route must call this itself.
 * The storeId always comes from the session (+ verified store_id cookie), never from the request body/query.
 */
export async function getSessionStoreId(): Promise<string | null> {
  try {
    return await requireStoreId();
  } catch {
    return null;
  }
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
}
