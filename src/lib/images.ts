/**
 * Client-side image compression before storing/uploading, so photos taken on
 * a phone (often 3–10 MB) don't waste storage or upload time.
 */

const MAX_DIMENSION = 1400;
const JPEG_QUALITY = 0.82;

/** Rotate an image clockwise by 90° (used by the card scanner to read
 *  series names printed vertically along the card edge). */
export async function rotateImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.height;
  canvas.height = bitmap.width;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
  );
  return blob ?? file;
}

export async function compressImage(
  file: File | Blob,
  maxDimension: number = MAX_DIMENSION,
): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      maxDimension / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    // Only keep the compressed version if it is actually smaller.
    if (blob && blob.size < file.size) return blob;
    return file;
  } catch {
    // HEIC or another format the browser can't decode — keep the original.
    return file;
  }
}
