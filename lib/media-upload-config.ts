/** Shared by the sign/confirm routes: where dashboard uploads may land. */
export const UPLOAD_FOLDERS = ["oyamarket/media", "oyamarket/products"] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

export const ALLOWED_FORMATS: Record<"image" | "video", string[]> = {
  image: ["jpg", "jpeg", "png", "webp", "gif", "avif", "heic"],
  video: ["mp4", "mov", "webm", "m4v"],
};
