import { createHash } from "node:crypto";
import { getProductImageUrls, normalizePictures } from "./safety-gate-checker-media.js";
import type { ProductInput } from "./safety-gate-checker.schemas.js";
import type { EncodedImage, NormalizedAlert } from "./safety-gate-checker.types.js";
import { AI_CONFIG } from "./safety-gate-config.js";

type Load = (url: string) => Promise<EncodedImage | null>;
type Photo = { url: string; digest: string; bytes: number };
type Reference = Photo & { ids: string[] };
export const PHOTO_POLICY = "paired-photos-v1";
export const digest = (s: string) => createHash("sha256").update(s).digest("hex");

// Keep only hashes, associations and URLs between batches. A cold re-fetch must
// have the same bytes as the manifest or the comparison cannot be committed.
export async function planPhotos(product: ProductInput, alerts: NormalizedAlert[], load: Load) {
  const productUrls = getProductImageUrls(product);
  const owners = new Map<string, Set<string>>();
  for (const alert of alerts) for (const url of normalizePictures(alert.fields)) {
    if (!owners.has(url)) owners.set(url, new Set());
    owners.get(url)!.add(alert.id);
  }
  const known = new Map<string, Photo | null>();
  async function inspect(url: string) {
    if (known.has(url)) return known.get(url);
    const media = await load(url).catch(() => null);
    const photo = media ? { url, digest: digest(media.url), bytes: Buffer.byteLength(media.url) } : null;
    known.set(url, photo);
    return photo;
  }
  const products = new Map<string, Photo>();
  const references = new Map<string, Reference>();
  let productFailures = 0, alertFailures = 0;
  for (const url of productUrls) {
    const photo = await inspect(url);
    if (!photo) productFailures++;
    else if (!products.has(photo.digest)) products.set(photo.digest, photo);
  }
  if (products.size) for (const [url, ids] of owners) {
    const photo = await inspect(url);
    if (!photo) { alertFailures++; continue; }
    const prior = references.get(photo.digest);
    references.set(photo.digest, { ...(prior ?? photo), ids: [...new Set([...(prior?.ids ?? []), ...ids])] });
  }
  const stats = {
    productImagesProvided: productUrls.length, productImagesLoaded: products.size,
    alertImagesProvided: owners.size, alertImagesLoaded: references.size,
    productFailures, alertFailures,
    noProductImageReason: products.size ? null : productUrls.length ? "unusable" : "missing",
  };
  return { products: [...products.values()], references: [...references.values()], stats };
}

// Two 7 MiB base64 budgets leave headroom for the rendered prompt and schema.
// The source fetcher separately enforces a 5 MiB limit on binary files.
function groups<T extends Photo>(photos: T[], max: number) {
  const result: T[][] = [];
  let bytes = 0;
  for (const photo of photos) {
    if (photo.bytes > 7 * 1024 ** 2) throw new Error("Image exceeds comparison budget");
    if (!result.length || result[result.length - 1].length >= max || bytes + photo.bytes > 7 * 1024 ** 2) {
      result.push([]);
      bytes = 0;
    }
    result[result.length - 1].push(photo);
    bytes += photo.bytes;
  }
  return result;
}

export type PhotoPlan = Awaited<ReturnType<typeof planPhotos>>;
export function* photoBatches(plan: PhotoPlan, alerts: NormalizedAlert[]) {
  const sources = groups(plan.references, AI_CONFIG.maxAlertImages);
  const products = groups(plan.products, AI_CONFIG.maxProductImages);
  const visual = new Set(plan.references.flatMap(p => p.ids));
  const text = alerts.filter(a => !visual.has(a.id));
  const total = products.length * sources.length + Number(text.length > 0);
  let index = 0;
  if (text.length) yield { products: [] as Photo[], sources: [] as Reference[], alerts: text, index: ++index, total };
  // Each product view sees each distinct source view exactly once.
  for (const group of products) for (const refs of sources) {
    const ids = new Set(refs.flatMap(p => p.ids));
    yield { products: group, sources: refs, alerts: alerts.filter(a => ids.has(a.id)), index: ++index, total };
  }
}
export type PhotoBatch = ReturnType<typeof photoBatches> extends Generator<infer T> ? T : never;

export async function loadBatch(batch: PhotoBatch, load: Load) {
  const loaded = new Map<string, EncodedImage>();
  for (const photo of [...batch.products, ...batch.sources]) {
    if (loaded.has(photo.digest)) continue;
    const media = await load(photo.url);
    if (!media || digest(media.url) !== photo.digest) throw new Error("Image changed during comparison");
    loaded.set(photo.digest, media);
  }
  return {
    productImages: batch.products.map(p => loaded.get(p.digest)!),
    alertImages: batch.sources.flatMap(p => p.ids.map(alertId => ({ alertId, media: loaded.get(p.digest)! }))),
  };
}
