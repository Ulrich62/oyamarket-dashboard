"use client";

/**
 * Browser → Cloudinary direct upload (signed by our API), then registered in the media library.
 * Avoids sending files through Vercel Functions (4.5 MB request body limit).
 */
export type DirectUploadResult = {
  url: string;
  posterUrl: string | null;
  media: Record<string, unknown> & { url: string; resourceType: string };
};

async function readJson(res: Response): Promise<Record<string, unknown>> {
  return res.json().catch(() => ({}));
}

export async function directUpload(
  file: File,
  folder: "oyamarket/media" | "oyamarket/products" = "oyamarket/media",
  onProgress?: (percent: number) => void
): Promise<DirectUploadResult> {
  const resourceType = file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "image" : null;
  if (!resourceType) throw new Error("Seules les images et vidéos sont acceptées.");

  const signRes = await fetch("/api/v1/media/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder, resourceType, fileName: file.name }),
  });
  const sign = await readJson(signRes);
  if (!signRes.ok) throw new Error(String(sign.error || "Signature d'upload refusée"));

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", String(sign.apiKey));
  form.append("timestamp", String(sign.timestamp));
  form.append("signature", String(sign.signature));
  form.append("folder", String(sign.folder));
  form.append("public_id", String(sign.public_id));
  form.append("allowed_formats", String(sign.allowed_formats));

  const uploaded = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", String(sign.uploadUrl));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 90));
    };
    xhr.onload = () => {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON error page */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else {
        const err = body.error as { message?: string } | undefined;
        reject(new Error(err?.message || "Échec de l'upload vers Cloudinary"));
      }
    };
    xhr.onerror = () => reject(new Error("Connexion à Cloudinary impossible"));
    xhr.send(form);
  });

  const confirmRes = await fetch("/api/v1/media/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publicId: uploaded.public_id, resourceType, name: file.name }),
  });
  const confirmed = await readJson(confirmRes);
  if (!confirmRes.ok) throw new Error(String(confirmed.error || "Enregistrement du média échoué"));
  onProgress?.(100);
  return confirmed as unknown as DirectUploadResult;
}
