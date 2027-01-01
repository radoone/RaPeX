import { downloadPublicImage } from "./public-image.js";
import { AI_CONFIG } from "./safety-gate-config.js";
import type { ProductInput } from "./safety-gate-checker.schemas.js";
import type { EncodedImage } from "./safety-gate-checker.types.js";

const IMAGE_TIMEOUT_MS = 10000;
const MAX_PRODUCT_IMAGES = AI_CONFIG.maxProductImages;
const MAX_ALERT_IMAGES = AI_CONFIG.maxAlertImages;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB max

function guessContentType(url: string): string | undefined {
  const lower = url.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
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
      : []),
  ]
    .map((picture: any) => (typeof picture === "string" ? picture.trim() : picture))
    .filter(Boolean);
}

export function getProductImageUrls(product: ProductInput, maxImages: number = MAX_PRODUCT_IMAGES): string[] {
  const candidates = [
    ...(Array.isArray(product.imageUrls) ? product.imageUrls : []),
    ...(product.imageUrl ? [product.imageUrl] : []),
  ];

  return [...new Set(candidates.map((image) => image.trim()).filter(Boolean))].slice(0, maxImages);
}

export function limitImageUrls(urls: string[], maxImages: number = MAX_ALERT_IMAGES): string[] {
  return [...new Set(urls.map((image) => image.trim()).filter(Boolean))].slice(0, maxImages);
}

export async function prepareImageMedia(imageUrl: string): Promise<EncodedImage | null> {
  if (typeof imageUrl !== "string" || !imageUrl.trim()) {
    return null;
  }

  const trimmed = imageUrl.trim();

  try {
    const response = await downloadPublicImage(trimmed, IMAGE_TIMEOUT_MS);

    if (response.data && response.data.byteLength > MAX_IMAGE_BYTES) {
      console.warn(`Skipping image exceeding 5MB: ${trimmed}`);
      return null;
    }

    const base64 = (Buffer.isBuffer(response.data) ? response.data : Buffer.from(response.data, "binary")).toString("base64");
    let contentType =
      normalizeHeaderValue(response.headers["content-type"]) ||
      guessContentType(trimmed) ||
      "application/octet-stream";

    if (contentType.startsWith("image/")) {
      contentType = contentType.split(";")[0].trim();
    }

    return {
      url: `data:${contentType};base64,${base64}`,
      contentType,
    };
  } catch (error) {
    console.warn(
      `Failed to load image from ${trimmed}:`,
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

function normalizeHeaderValue(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.find((item): item is string => typeof item === "string");
  }

  return undefined;
}

export function isUnsupportedMimeError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.toLowerCase().includes("unsupported mime type");
}
