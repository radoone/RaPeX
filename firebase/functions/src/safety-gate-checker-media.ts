import { downloadPublicImage } from "./public-image.js";
import type { ProductInput } from "./safety-gate-checker.schemas.js";
import type { EncodedImage } from "./safety-gate-checker.types.js";

const IMAGE_TIMEOUT_MS = 10000;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB max

// Do not accept HTML error pages, unsupported formats or truncated containers
// merely because the remote URL or Content-Type claims to be an image.
export function mediaType(data: Buffer): string | undefined {
  if (data.length < 24 || data.length > MAX_IMAGE_BYTES) return;
  if (data.readUInt16BE() === 0xffd8 && data[2] === 255 &&
      data.readUInt16BE(data.length - 2) === 0xffd9) return "image/jpeg";
  if (data.length >= 45 && data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
      data.toString("ascii", 12, 16) === "IHDR" && data.readUInt32BE(16) && data.readUInt32BE(20) &&
      data.toString("ascii", data.length - 8, data.length - 4) === "IEND") return "image/png";
  if (data.toString("ascii", 0, 4) === "RIFF" && data.readUInt32LE(4) + 8 === data.length &&
      data.toString("ascii", 8, 15) === "WEBPVP8") return "image/webp";
  return undefined;
}

export function normalizeTimestamp(value: any): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (typeof value === "object") {
    const seconds =
      typeof value.seconds === "number"
        ? value.seconds
        : typeof value._seconds === "number"
          ? value._seconds
          : null;

    if (seconds != null) {
      return new Date(seconds * 1000).toISOString();
    }
  }
  return String(value);
}

export function normalizePictures(fields: any): string[] {
  return [
    ...(Array.isArray(fields?.pictures) ? fields.pictures : []),
    ...(fields?.product_image ? [fields.product_image] : []),
    ...(typeof fields?.product_other_images === "string"
      ? fields.product_other_images.split(",")
      : Array.isArray(fields?.product_other_images) ? fields.product_other_images : []),
  ]
    .map((picture: unknown) => typeof picture === "string" ? picture.trim() : "")
    .filter(Boolean);
}

export function getProductImageUrls(product: ProductInput, maxImages: number = Infinity): string[] {
  const candidates = [
    ...(Array.isArray(product.imageUrls) ? product.imageUrls : []),
    ...(product.imageUrl ? [product.imageUrl] : []),
  ];

  return [...new Set(candidates.map((image) => image.trim()).filter(Boolean))].slice(0, maxImages);
}

export async function prepareImageMedia(imageUrl: string): Promise<EncodedImage | null> {
  if (typeof imageUrl !== "string" || !imageUrl.trim()) {
    return null;
  }

  const trimmed = imageUrl.trim();

  try {
    const response = await downloadPublicImage(trimmed, IMAGE_TIMEOUT_MS);

    const bytes = Buffer.isBuffer(response.data) ? response.data : Buffer.from(response.data);
    const contentType = mediaType(bytes);
    if (!contentType) return null;
    return { url: `data:${contentType};base64,${bytes.toString("base64")}`, contentType };
  } catch {
    return null;
  }
}

export function isUnsupportedMimeError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.toLowerCase().includes("unsupported mime type");
}
