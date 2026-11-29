import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { cloudinary, getVideoPosterUrl } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/actions/store-context";
import { unauthorizedResponse } from "@/lib/api-auth";
import { ALLOWED_FORMATS, UPLOAD_FOLDERS } from "@/lib/media-upload-config";

/**
 * Registers a media uploaded directly to Cloudinary. Metadata is read back from
 * Cloudinary (never trusted from the client), then stored in the store's library.
 */
const ConfirmSchema = z.object({
  publicId: z.string().min(1).max(300),
  resourceType: z.enum(["image", "video"]),
  name: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  let storeId: string;
  try {
    storeId = (await requireRole(["ADMIN", "STAFF"])).storeId;
  } catch {
    return unauthorizedResponse();
  }

  const parsed = ConfirmSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const { publicId, resourceType, name } = parsed.data;

  if (!UPLOAD_FOLDERS.some((f) => publicId.startsWith(`${f}/${storeId}/`))) {
    return NextResponse.json({ error: "Emplacement non autorisé" }, { status: 400 });
  }

  let resource: {
    secure_url: string;
    public_id: string;
    format: string;
    resource_type: string;
    bytes: number;
    width?: number;
    height?: number;
  };
  try {
    resource = await cloudinary.api.resource(publicId, { resource_type: resourceType });
  } catch {
    return NextResponse.json({ error: "Fichier introuvable sur Cloudinary" }, { status: 404 });
  }

  if (!ALLOWED_FORMATS[resourceType].includes(resource.format?.toLowerCase())) {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType }).catch(() => {});
    return NextResponse.json({ error: "Format de fichier non autorisé" }, { status: 415 });
  }

  const existing = await prisma.media.findFirst({ where: { storeId, publicId: resource.public_id } });
  const media =
    existing ??
    (await prisma.media.create({
      data: {
        storeId,
        name: (name || resource.public_id.split("/").pop() || "media").slice(0, 200),
        url: resource.secure_url,
        publicId: resource.public_id,
        format: resource.format,
        resourceType: resource.resource_type,
        bytes: resource.bytes ?? null,
        width: resource.width ?? null,
        height: resource.height ?? null,
      },
    }));

  const posterUrl = resourceType === "video" ? getVideoPosterUrl(resource.secure_url) : null;
  return NextResponse.json(
    { success: true, url: media.url, posterUrl, media: { ...media, posterUrl } },
    { status: 201 }
  );
}
