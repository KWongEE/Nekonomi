// Browser-only: shrinks a photo before upload. Used by the pantry page's scan
// button and by the phone page (Issue #17).
//
// Phone photos are 3–8 MB; this turns each into a JPEG of a few hundred KB,
// which keeps it under the Server Action body limit and cuts the Claude API's
// image token cost roughly in half.
import { MAX_UPLOAD_BYTES, RESIZE_LONG_EDGE_PX } from "./scan";

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Some browsers (e.g. Safari with HEIC) decode via <img> but not createImageBitmap.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Throws if the browser can't open the image or can't get it small enough. */
export async function resizePhoto(file: File): Promise<Blob> {
  const image = await decodeImage(file);
  const width = "naturalWidth" in image ? image.naturalWidth : image.width;
  const height = "naturalHeight" in image ? image.naturalHeight : image.height;
  const scale = Math.min(1, RESIZE_LONG_EDGE_PX / Math.max(width, height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ("close" in image) image.close();

  for (const quality of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return blob;
  }
  throw new Error("too large");
}
