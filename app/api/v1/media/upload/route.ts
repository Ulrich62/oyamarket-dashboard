import { NextRequest, NextResponse } from "next/server";
import { uploadBufferToCloudinary, getVideoPosterUrl } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";
import { getSessionStoreId, unauthorizedResponse } from "@/lib/api-auth";

// Dashboard-only route: same-origin, authenticated. storeId comes from the session.
const ALLOWED_FOLDER = /^oyamarket(\/[A-Za-z0-9_-]+)*$/;

export async function POST(req: NextRequest) {
  const storeId = await getSessionStoreId();
  if (!storeId) return unauthorizedResponse();

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const requestedFolder = formData.get("folder");
    const folder =
      typeof requestedFolder === "string" && ALLOWED_FOLDER.test(requestedFolder)
        ? requestedFolder
        : "oyamarket/media";

    if (!file) {
      return NextResponse.json(
        { error: "Aucun fichier fourni." },
        { status: 400 }
      );
    }

    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      return NextResponse.json(
        { error: "Seules les images et vidéos sont acceptées." },
        { status: 415 }
      );
    }

    // Convert file to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Determine resource type
    const isVideo = file.type.startsWith("video/");
    const resourceType = isVideo ? "video" : "image";

    // Clean public_id from file name (without extension)
    const baseName = file.name.replace(/\.[^/.]+$/, "").replace(/[^a-zA-Z0-9-_]/g, "_");
    const uniquePublicId = `${baseName}_${Date.now()}`;

    // Upload to Cloudinary in dedicated oyamarket folder/bucket
    const uploadResult = await uploadBufferToCloudinary(buffer, {
      folder,
      publicId: uniquePublicId,
      resourceType,
    });

    // Save record to database
    const media = await prisma.media.create({
      data: {
        storeId,
        name: file.name,
        url: uploadResult.secure_url,
        publicId: uploadResult.public_id,
        format: uploadResult.format,
        resourceType: uploadResult.resource_type,
        bytes: uploadResult.bytes || file.size,
        width: uploadResult.width ?? null,
        height: uploadResult.height ?? null,
      },
    });

    const posterUrl = uploadResult.poster_url || (isVideo ? getVideoPosterUrl(uploadResult.secure_url) : null);

    return NextResponse.json(
      {
        success: true,
        url: media.url,
        posterUrl,
        media: {
          ...media,
          posterUrl,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erreur lors de l'upload Cloudinary:", error);
    return NextResponse.json(
      { error: (error instanceof Error && error.message) || "Échec de l'upload vers Cloudinary." },
      { status: 500 }
    );
  }
}
