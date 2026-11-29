import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { cloudinary } from "@/lib/cloudinary";
import { requireRole } from "@/lib/actions/store-context";
import { unauthorizedResponse } from "@/lib/api-auth";
import { ALLOWED_FORMATS, UPLOAD_FOLDERS } from "@/lib/media-upload-config";

/**
 * Signs a direct browser → Cloudinary upload (bypasses Vercel's 4.5 MB body limit).
 * The signature pins folder + public_id + timestamp, so the client cannot write elsewhere.
 */
const SignSchema = z.object({
  folder: z.enum(UPLOAD_FOLDERS).default("oyamarket/media"),
  resourceType: z.enum(["image", "video"]),
  fileName: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  let storeId: string;
  try {
    storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;
  } catch {
    return unauthorizedResponse();
  }

  const parsed = SignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    return NextResponse.json({ error: "Cloudinary non configuré" }, { status: 500 });
  }

  const base = (parsed.data.fileName || "media")
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .slice(0, 60);
  const publicId = `${base}_${Date.now()}_${randomBytes(4).toString("hex")}`;
  const timestamp = Math.floor(Date.now() / 1000);
  // Each store uploads into its own sub-folder; /confirm only accepts assets from it
  const allowedFormats = ALLOWED_FORMATS[parsed.data.resourceType].join(",");
  const params = {
    folder: `${parsed.data.folder}/${storeId}`,
    public_id: publicId,
    timestamp,
    allowed_formats: allowedFormats,
  };
  const signature = cloudinary.utils.api_sign_request(params, CLOUDINARY_API_SECRET);

  return NextResponse.json({
    uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${parsed.data.resourceType}/upload`,
    apiKey: CLOUDINARY_API_KEY,
    signature,
    ...params,
  });
}
