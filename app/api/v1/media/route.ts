import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionStoreId, unauthorizedResponse } from "@/lib/api-auth";

// Dashboard-only route: same-origin, authenticated. storeId comes from the session.
export async function GET(req: NextRequest) {
  const storeId = await getSessionStoreId();
  if (!storeId) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(req.url);
    const resourceType = searchParams.get("resourceType");
    const query = searchParams.get("query")?.trim() || "";

    const where: Prisma.MediaWhereInput = { storeId };

    if (resourceType && resourceType !== "ALL") {
      where.resourceType = resourceType;
    }

    if (query) {
      where.OR = [
        { name: { contains: query, mode: "insensitive" } },
        { url: { contains: query, mode: "insensitive" } },
        { format: { contains: query, mode: "insensitive" } },
      ];
    }

    const medias = await prisma.media.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return NextResponse.json({ success: true, medias, total: medias.length });
  } catch (error) {
    console.error("Erreur lors de la récupération des médias:", error);
    return NextResponse.json(
      { error: "Impossible de récupérer les médias." },
      { status: 500 }
    );
  }
}
