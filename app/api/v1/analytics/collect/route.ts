import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { publicCorsHeaders } from "@/lib/cors";

function getCorsHeaders(req: NextRequest) {
  return publicCorsHeaders(req, "POST, OPTIONS");
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 200, headers: getCorsHeaders(req) });
}

const MAX_BODY_BYTES = 64 * 1024;
const MAX_PAYLOAD_CHARS = 2000;

const EventItemSchema = z.object({
  type: z.string().trim().min(1).max(50),
  payload: z
    .unknown()
    .optional()
    .refine((v) => v === undefined || JSON.stringify(v).length <= MAX_PAYLOAD_CHARS, "payload trop volumineux"),
  ts: z.number().optional(),
});

const s = (max: number) => z.string().max(max).optional().nullable();

const CollectBatchSchema = z.object({
  storeId: z.string().trim().min(1).max(100),
  visitorId: z.string().trim().min(1).max(100),
  sessionId: z.string().trim().min(1).max(100),
  device: s(50),
  browser: s(100),
  networkType: s(50),
  screenSize: s(50),
  fbclid: s(500),
  utmSource: s(200),
  utmCampaign: s(200),
  utmContent: s(200),
  path: s(500),
  slug: s(200),
  maxScrollDepth: z.number().int().nonnegative().max(100).optional().nullable(),
  durationSeconds: z.number().int().nonnegative().max(24 * 3600).optional().nullable(),
  activeSection: s(100),
  selectedPack: s(200),
  formStarted: z.boolean().optional().nullable(),
  lastFieldTouched: s(100),
  hasOrdered: z.boolean().optional().nullable(),
  hasWhatsApp: z.boolean().optional().nullable(),
  hasRageClick: z.boolean().optional().nullable(),
  orderId: s(100),
  events: z.array(EventItemSchema).max(50).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);

  let rawText = "";
  try {
    rawText = await req.text();
    if (!rawText) {
      return NextResponse.json({ success: true, empty: true }, { headers: corsHeaders });
    }
    if (rawText.length > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Payload trop volumineux" }, { status: 413, headers: corsHeaders });
    }
  } catch {
    return NextResponse.json({ error: "Corps de requête illisible" }, { status: 400, headers: corsHeaders });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400, headers: corsHeaders });
  }

  const parsed = CollectBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload invalide" },
      { status: 422, headers: corsHeaders }
    );
  }

  const data = parsed.data;

  try {
    const storeExists = await prisma.store.findUnique({ where: { id: data.storeId }, select: { id: true } });
    if (!storeExists) {
      return NextResponse.json({ error: "Boutique introuvable" }, { status: 404, headers: corsHeaders });
    }

    // 1. Upsert la session utilisateur (scopée boutique + visiteur : un tiers ne peut pas écraser une session)
    const existingSession = await prisma.userSession.findFirst({
      where: { id: data.sessionId, storeId: data.storeId, visitorId: data.visitorId },
      select: {
        id: true,
        maxScrollDepth: true,
        durationSeconds: true,
        formStarted: true,
        hasOrdered: true,
        hasWhatsApp: true,
        hasRageClick: true,
      },
    });

    if (existingSession) {
      await prisma.userSession.update({
        where: { id: data.sessionId },
        data: {
          maxScrollDepth: Math.max(existingSession.maxScrollDepth, data.maxScrollDepth ?? 0),
          durationSeconds: Math.max(existingSession.durationSeconds, data.durationSeconds ?? 0),
          activeSection: data.activeSection ?? undefined,
          selectedPack: data.selectedPack ?? undefined,
          formStarted: existingSession.formStarted || (data.formStarted ?? false),
          lastFieldTouched: data.lastFieldTouched ?? undefined,
          hasOrdered: existingSession.hasOrdered || (data.hasOrdered ?? false),
          hasWhatsApp: existingSession.hasWhatsApp || (data.hasWhatsApp ?? false),
          hasRageClick: existingSession.hasRageClick || (data.hasRageClick ?? false),
          orderId: data.orderId ?? undefined,
          networkType: data.networkType ?? undefined,
        },
      });
    } else {
      const taken = await prisma.userSession.findUnique({ where: { id: data.sessionId }, select: { id: true } });
      if (taken) {
        return NextResponse.json({ error: "Session invalide" }, { status: 409, headers: corsHeaders });
      }
      await prisma.userSession.create({
        data: {
          id: data.sessionId,
          storeId: data.storeId,
          visitorId: data.visitorId,
          device: data.device ?? "mobile",
          browser: data.browser ?? null,
          networkType: data.networkType ?? null,
          screenSize: data.screenSize ?? null,
          fbclid: data.fbclid ?? null,
          utmSource: data.utmSource ?? null,
          utmCampaign: data.utmCampaign ?? null,
          utmContent: data.utmContent ?? null,
          path: data.path ?? "/",
          slug: data.slug ?? null,
          maxScrollDepth: data.maxScrollDepth ?? 0,
          durationSeconds: data.durationSeconds ?? 0,
          activeSection: data.activeSection ?? null,
          selectedPack: data.selectedPack ?? null,
          formStarted: data.formStarted ?? false,
          lastFieldTouched: data.lastFieldTouched ?? null,
          hasOrdered: data.hasOrdered ?? false,
          hasWhatsApp: data.hasWhatsApp ?? false,
          hasRageClick: data.hasRageClick ?? false,
          orderId: data.orderId ?? null,
        },
      });
    }

    // 2. Insérer les événements détaillés du batch (s'il y en a)
    if (data.events && data.events.length > 0) {
      await prisma.sessionEvent.createMany({
        data: data.events.map((ev) => ({
          sessionId: data.sessionId,
          eventType: ev.type,
          payload: ev.payload ? (ev.payload as Prisma.InputJsonValue) : Prisma.DbNull,
          timestamp: ev.ts ? new Date(ev.ts) : new Date(),
        })),
      });
    }

    return NextResponse.json({ success: true }, { status: 200, headers: corsHeaders });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // Two beacons of a new session raced: the other one created it
      return NextResponse.json({ success: true, raced: true }, { status: 200, headers: corsHeaders });
    }
    console.error("[Analytics Collect API] Error:", err);
    return NextResponse.json(
      { error: "Erreur serveur lors de la collecte" },
      { status: 500, headers: corsHeaders }
    );
  }
}
