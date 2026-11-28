import { defineFirestoreRetriever } from "@genkit-ai/firebase";
import { vertexAI } from "@genkit-ai/google-genai";
import { FieldPath, getFirestore, Timestamp } from "firebase-admin/firestore";
import { productGtins } from "./product-barcodes.js";
import { prioritizeMonitoringImages } from "./monitoring-images.js";
import { sameProductVersion } from "./product-lifecycle.js";
import type { DocumentData, RetrieverAction } from "genkit/retriever";
import { functionsAi } from "./firebase-admin.js";
import { FIRESTORE_COLLECTIONS, MATCHING_THRESHOLDS } from "./safety-gate-config.js";
import type { ProductInput } from "./safety-gate-checker.schemas.js";
import {
  getProductImageUrls,
  normalizePictures,
  normalizeTimestamp,
  prepareImageMedia,
} from "./safety-gate-checker-media.js";
import type { NormalizedAlert } from "./safety-gate-checker.types.js";
import { buildEmbeddingText, embedImage, embedText } from "./safety-gate-embeddings.js";
import { selectRagCandidates } from "./candidate-selection.js";
import {
  isVectorSnapshotEnabled,
  searchSafetyGateSnapshot,
} from "./safety-gate-vector-snapshot.js";

export const ALERT_LOOKBACK_DAYS = 365;

// Product-to-source recall is a bounded global shortlist; all selected candidates are evaluated.
const RAG_TEXT_LIMIT = 12;
const RAG_IMAGE_LIMIT = 6;
const VECTOR_TEXT_FIELD = "vector_text";
const VECTOR_IMAGE_FIELD = "vector_image";
const TEXT_VECTOR_DIMENSIONS = 1536;
const IMAGE_VECTOR_DIMENSIONS = 1408;

let textRetriever: RetrieverAction | null = null;
let imageRetriever: RetrieverAction | null = null;

function asVectorArray(value: unknown): number[] | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const maybeVector = value as { toArray?: () => number[]; _values?: number[] };
  if (typeof maybeVector.toArray === "function") {
    return maybeVector.toArray();
  }

  if (Array.isArray(maybeVector._values)) {
    return maybeVector._values;
  }

  return undefined;
}

async function getCachedMerchantProductVectors(product: ProductInput): Promise<{
  textVector?: number[];
  imageVector?: number[];
} | null> {
  const shop = product.shop?.trim();
  const productId = product.productId?.trim();
  if (!shop || !productId) {
    return null;
  }

  const snapshot = await getFirestore()
    .collection(FIRESTORE_COLLECTIONS.merchants)
    .doc(encodeURIComponent(shop))
    .collection(FIRESTORE_COLLECTIONS.subProducts)
    .doc(encodeURIComponent(productId))
    .get();

  if (!snapshot.exists) {
    return null;
  }

  const data = snapshot.data() as Record<string, unknown>;
  if (data.deletedAt || data.embeddingVersion !== 2) return null;
  const cachedSourceUpdatedAt =
    typeof data.sourceUpdatedAt === "string" ? data.sourceUpdatedAt.trim() : undefined;
  const requestedSourceUpdatedAt = product.sourceUpdatedAt?.trim();

  if (requestedSourceUpdatedAt && !sameProductVersion(cachedSourceUpdatedAt, requestedSourceUpdatedAt)) {
    return null;
  }

  return {
    textVector: asVectorArray(data.vector_text),
    imageVector: asVectorArray(data.vector_image),
  };
}

async function retrieveAlertsFromCachedVectors(product: ProductInput, suppliedVectors?: {
  textVector?: number[]; imageVector?: number[];
}): Promise<NormalizedAlert[] | null> {
  const cachedVectors = suppliedVectors ?? await getCachedMerchantProductVectors(product);
  if (!cachedVectors?.textVector?.length && !cachedVectors?.imageVector?.length) {
    return null;
  }

  const db = getFirestore();
  const candidates: NormalizedAlert[] = [];
  const seen = new Set<string>();

  if (cachedVectors.textVector?.length) {
    const snapHits = typeof searchSafetyGateSnapshot === "function"
      ? await searchSafetyGateSnapshot("text", cachedVectors.textVector!, RAG_TEXT_LIMIT, MATCHING_THRESHOLDS.textDistance)
      : null;
    const textRows = snapHits !== null
      ? snapHits.map((hit) => ({ id: hit.id, data: hit.data, distance: hit.distance }))
      : (await db.collection(FIRESTORE_COLLECTIONS.alerts).findNearest({
          vectorField: VECTOR_TEXT_FIELD,
          queryVector: cachedVectors.textVector!,
          limit: RAG_TEXT_LIMIT,
          distanceMeasure: "COSINE",
          distanceResultField: "distance",
        }).get()).docs.map((document) => ({
          id: document.id,
          data: document.data() as Record<string, unknown>,
          distance: document.get("distance"),
        }));
    for (const row of textRows) {
      const normalized = normalizeRetrieverDocument({
        content: [],
        metadata: {
          id: row.id,
          ...row.data,
          distance: row.distance,
        },
      } as DocumentData, "text");
      if (!normalized || seen.has(normalized.id) || (normalized.distance != null && normalized.distance > MATCHING_THRESHOLDS.textDistance)) {
        continue;
      }
      seen.add(normalized.id);
      candidates.push(normalized);
    }
  }

  if (cachedVectors.imageVector?.length) {
    const snapHits = typeof searchSafetyGateSnapshot === "function"
      ? await searchSafetyGateSnapshot("image", cachedVectors.imageVector!, RAG_IMAGE_LIMIT, MATCHING_THRESHOLDS.imageDistance)
      : null;
    const imageRows = snapHits !== null
      ? snapHits.map((hit) => ({ id: hit.id, data: hit.data, distance: hit.distance }))
      : (await db.collection(FIRESTORE_COLLECTIONS.alertImages).findNearest({
          vectorField: VECTOR_IMAGE_FIELD,
          queryVector: cachedVectors.imageVector!,
          limit: RAG_IMAGE_LIMIT,
          distanceMeasure: "COSINE",
          distanceResultField: "distance",
        }).get()).docs.map((document) => ({
          id: document.id,
          data: document.data() as Record<string, unknown>,
          distance: document.get("distance"),
        }));
    for (const row of imageRows) {
      const normalized = normalizeRetrieverDocument({
        content: [],
        metadata: {
          id: row.id,
          ...row.data,
          distance: row.distance,
        },
      } as DocumentData, "image");
      if (!normalized || (normalized.distance != null && normalized.distance > MATCHING_THRESHOLDS.imageDistance)) {
        continue;
      }
      seen.add(normalized.id);
      mergeImageRecall(candidates, normalized);
    }
  }

  candidates.sort((left, right) => {
    const leftDistance =
      typeof left.distance === "number" ? left.distance : Number.POSITIVE_INFINITY;
    const rightDistance =
      typeof right.distance === "number" ? right.distance : Number.POSITIVE_INFINITY;
    return leftDistance - rightDistance;
  });

  return candidates;
}

function toVertexInlineMedia(encodedImage: { url: string; contentType?: string }) {
  const contentType = encodedImage.contentType ?? "application/octet-stream";

  if (!encodedImage.url.startsWith("data:")) {
    return {
      ...encodedImage,
      contentType,
    };
  }

  const [, base64 = ""] = encodedImage.url.split(",", 2);
  return {
    ...encodedImage,
    url: base64,
    contentType,
  };
}

/** A text hit must not discard the stronger image hit for the same source. */
function mergeImageRecall(candidates: NormalizedAlert[], image: NormalizedAlert): void {
  const index = candidates.findIndex(candidate => candidate.id === image.id);
  if (index < 0) { candidates.push(image); return; }
  const existing = candidates[index];
  const distance = Math.min(existing.distance ?? Infinity, image.distance ?? Infinity);
  const imageUrls = (image.distance ?? Infinity) < (existing.distance ?? Infinity)
    ? [...(image.matchedImageUrls || []), ...(existing.matchedImageUrls || [])]
    : [...(existing.matchedImageUrls || []), ...(image.matchedImageUrls || [])];
  candidates[index] = { ...existing, ...(Number.isFinite(distance) ? { distance } : {}),
    imageDistance: Math.min(existing.imageDistance ?? Infinity, image.imageDistance ?? image.distance ?? Infinity),
    matchedImageUrls: [...new Set(imageUrls)] };
}

function prioritizeRetrievedImages(alert: NormalizedAlert): NormalizedAlert {
  const currentPictures = normalizePictures(alert.fields);
  return prioritizeMonitoringImages(alert, (alert.matchedImageUrls || []).filter(url => currentPictures.includes(url)));
}

function ensureTextRetriever(): RetrieverAction | null {
  if (textRetriever) {
    return textRetriever;
  }

  try {
    textRetriever = defineFirestoreRetriever(functionsAi, {
      name: "rapex-text-retriever",
      firestore: getFirestore(),
      collection: FIRESTORE_COLLECTIONS.alerts,
      embedder: vertexAI.embedder("gemini-embedding-001", {
        outputDimensionality: TEXT_VECTOR_DIMENSIONS,
      }),
      vectorField: VECTOR_TEXT_FIELD,
      contentField: "fields.product_description",
      distanceResultField: "distance",
    });
  } catch (error) {
    console.warn("Unable to initialize text retriever; falling back to DB scan", error);
    textRetriever = null;
  }

  return textRetriever;
}

function ensureImageRetriever(): RetrieverAction | null {
  if (imageRetriever) {
    return imageRetriever;
  }

  try {
    imageRetriever = defineFirestoreRetriever(functionsAi, {
      name: "rapex-alert-images-retriever",
      firestore: getFirestore(),
      collection: FIRESTORE_COLLECTIONS.alertImages,
      embedder: vertexAI.embedder("multimodalembedding@001", {
        outputDimensionality: IMAGE_VECTOR_DIMENSIONS,
      }),
      vectorField: VECTOR_IMAGE_FIELD,
      contentField: "fields.product_description",
      distanceResultField: "distance",
    });
  } catch (error) {
    console.warn("Unable to initialize image retriever; image similarity will be skipped", error);
    imageRetriever = null;
  }

  return imageRetriever;
}

function normalizeRetrieverDocument(doc: DocumentData, channel?: "text" | "image"): NormalizedAlert | null {
  const metadata: any = (doc as any)?.metadata || {};
  const metaSection: any = metadata.meta || metadata;
  const fieldsSection: any = metadata.fields || {};

  const recordId = String(
    metadata.alertId ?? metaSection.recordid ?? metadata.recordid ?? metadata.id ?? metaSection.id ?? "",
  );
  const alertId = recordId || String(metadata.id || "");

  if (!alertId) {
    return null;
  }

  return {
    id: alertId,
    meta: {
      recordid: recordId || alertId,
      alert_date: normalizeTimestamp(metaSection.alert_date || metadata.alert_date),
      ingested_at: normalizeTimestamp(metaSection.ingested_at || metadata.ingested_at),
      record_timestamp: normalizeTimestamp(metaSection.record_timestamp || metadata.record_timestamp) || undefined,
    },
    fields: {
      ...fieldsSection,
      product_category: String(fieldsSection.product_category || fieldsSection.category || ""),
      product_description: String(fieldsSection.product_description || fieldsSection.description || fieldsSection.name || ""),
      risk_level: String(fieldsSection.risk_level || fieldsSection.level || ""),
      alert_level: String(fieldsSection.alert_level || fieldsSection.level || ""),
      alert_type: String(fieldsSection.alert_type || fieldsSection.riskType || ""),
      risk_legal_provision: String(fieldsSection.risk_legal_provision || fieldsSection.danger || ""),
      notifying_country: String(fieldsSection.notifying_country || fieldsSection.notifyingCountry || ""),
      product_brand: fieldsSection.product_brand != null ? String(fieldsSection.product_brand) : undefined,
      product_model: fieldsSection.product_model != null ? String(fieldsSection.product_model) : undefined,
      pictures: normalizePictures(fieldsSection),
    },
    distance: metadata.distance,
    ...(channel === "text" ? { textDistance: metadata.distance } : {}),
    ...(channel === "image" ? { imageDistance: metadata.distance } : {}),
    ...(typeof metadata.imageUrl === "string" ? { matchedImageUrls: [metadata.imageUrl] } : {}),
    source: "retriever",
  };
}

async function hydrateAlertsIfMissing(candidates: NormalizedAlert[]): Promise<NormalizedAlert[]> {
  const missingAlertIds = candidates
    .filter((c) => !c.fields.category && !c.fields.product_category && !c.fields.description && !c.fields.product_description)
    .map((c) => c.id);

  if (missingAlertIds.length === 0) {
    return candidates.map(prioritizeRetrievedImages);
  }

  const db = getFirestore();
  const alertDocs = await Promise.all(
    missingAlertIds.map((id) => db.collection(FIRESTORE_COLLECTIONS.alerts).doc(id).get()),
  );

  const alertMap = new Map<string, Record<string, unknown>>();
  for (const doc of alertDocs) {
    if (doc.exists) {
      alertMap.set(doc.id, doc.data() as Record<string, unknown>);
    }
  }

  return candidates.map((candidate) => {
    if (candidate.fields.category || candidate.fields.product_category || candidate.fields.description || candidate.fields.product_description) {
      return candidate;
    }
    const data = alertMap.get(candidate.id);
    if (!data) {
      return candidate;
    }
    const fields = (data.fields || {}) as Record<string, unknown>;
    const meta = (data.meta || {}) as Record<string, unknown>;
    return {
      ...candidate,
      meta: {
        ...candidate.meta,
        alert_date: normalizeTimestamp(meta.alert_date || candidate.meta.alert_date),
        ingested_at: normalizeTimestamp(meta.ingested_at || candidate.meta.ingested_at),
        record_timestamp: normalizeTimestamp(meta.record_timestamp || candidate.meta.record_timestamp) || undefined,
      },
      fields: {
        ...fields,
        caseNumber: String(fields.caseNumber || fields.alert_number || ""),
        alert_number: String(fields.caseNumber || fields.alert_number || ""),
        brand: fields.brand != null ? String(fields.brand) : (fields.product_brand != null ? String(fields.product_brand) : undefined),
        product_brand: fields.brand != null ? String(fields.brand) : (fields.product_brand != null ? String(fields.product_brand) : undefined),
        name: String(fields.name || fields.product_name || ""),
        product_name: String(fields.name || fields.product_name || ""),
        type_numberOfModel: fields.type_numberOfModel != null ? String(fields.type_numberOfModel) : (fields.product_model != null ? String(fields.product_model) : undefined),
        product_model: fields.type_numberOfModel != null ? String(fields.type_numberOfModel) : (fields.product_model != null ? String(fields.product_model) : undefined),
        category: String(fields.category || fields.product_category || ""),
        product_category: String(fields.category || fields.product_category || ""),
        danger: String(fields.danger || fields.alert_description || ""),
        alert_description: String(fields.danger || fields.alert_description || ""),
        measures: String(fields.measures || fields.technical_defect || ""),
        technical_defect: String(fields.measures || fields.technical_defect || ""),
        description: String(fields.description || fields.product_description || ""),
        product_description: String(fields.description || fields.product_description || ""),
        level: String(fields.level || fields.risk_level || fields.alert_level || ""),
        risk_level: String(fields.level || fields.risk_level || fields.alert_level || ""),
        alert_level: String(fields.level || fields.alert_level || fields.risk_level || ""),
        riskType: String(fields.riskType || fields.alert_type || ""),
        alert_type: String(fields.riskType || fields.alert_type || ""),
        risk_legal_provision: String(fields.risk_legal_provision || fields.danger || ""),
        notifyingCountry: String(fields.notifyingCountry || fields.alert_country || fields.notifying_country || ""),
        notifying_country: String(fields.notifyingCountry || fields.alert_country || fields.notifying_country || ""),
        countryOfOrigin: String(fields.countryOfOrigin || fields.product_country || fields.country_of_origin || ""),
        pictures: normalizePictures(fields),
      },
    };
  }).map(prioritizeRetrievedImages);
}

export async function retrieveAlertsWithRag(product: ProductInput, suppliedVectors?: {
  textVector?: number[]; imageVector?: number[];
}): Promise<NormalizedAlert[]> {
  const exactCandidates = await retrieveAlertsByGtins(product);
  const cachedCandidates = await retrieveAlertsFromCachedVectors(product, suppliedVectors);
  // An empty successful KNN result is final; only missing vectors need embedding.
  if (cachedCandidates !== null) {
    const hydrated = await hydrateAlertsIfMissing([...new Map([...exactCandidates, ...cachedCandidates].map((alert) => [alert.id, alert])).values()]);
    return selectRagCandidates(hydrated, new Set(exactCandidates.map(alert => alert.id)));
  }

  const candidates: NormalizedAlert[] = [...exactCandidates];
  const seen = new Set<string>(candidates.map((alert) => alert.id));

  const canUseSnapshot =
    typeof searchSafetyGateSnapshot === "function" &&
    typeof embedText === "function" &&
    typeof isVectorSnapshotEnabled === "function" &&
    isVectorSnapshotEnabled();

  let usedTextVectorPath = false;
  if (canUseSnapshot) {
    const textQuery = buildEmbeddingText({
      brand: product.brand,
      model: product.model,
      category: product.category,
      title: product.name,
      description: product.description,
    });
    const textVector = await embedText(textQuery);
    if (textVector?.length) {
      const snapHits = await searchSafetyGateSnapshot(
        "text",
        textVector,
        RAG_TEXT_LIMIT,
        MATCHING_THRESHOLDS.textDistance,
      );
      const textRows = snapHits !== null
        ? snapHits.map((hit) => ({ id: hit.id, data: hit.data, distance: hit.distance }))
        : typeof getFirestore === "function"
          ? (await getFirestore().collection(FIRESTORE_COLLECTIONS.alerts).findNearest({
              vectorField: VECTOR_TEXT_FIELD,
              queryVector: textVector,
              limit: RAG_TEXT_LIMIT,
              distanceMeasure: "COSINE",
              distanceResultField: "distance",
            }).get()).docs.map((document) => ({
              id: document.id,
              data: document.data() as Record<string, unknown>,
              distance: document.get("distance"),
            }))
          : null;
      if (textRows !== null) {
        usedTextVectorPath = true;
        for (const row of textRows) {
          const normalized = normalizeRetrieverDocument({
            content: [],
            metadata: {
              id: row.id,
              ...row.data,
              distance: row.distance,
            },
          } as DocumentData, "text");
          if (!normalized || seen.has(normalized.id) || (normalized.distance != null && normalized.distance > MATCHING_THRESHOLDS.textDistance)) {
            continue;
          }
          seen.add(normalized.id);
          candidates.push(normalized);
        }
      }
    }
  }

  if (!usedTextVectorPath) {
    const activeTextRetriever = ensureTextRetriever();
    const activeImageRetriever = ensureImageRetriever();

    if (!activeTextRetriever && !activeImageRetriever) {
      throw new Error("Safety Gate retrieval is unavailable");
    }

    if (!activeTextRetriever) throw new Error("Safety Gate text retrieval is unavailable");

    const textQuery = buildEmbeddingText({
      brand: product.brand,
      model: product.model,
      category: product.category,
      title: product.name,
      description: product.description,
    });
    const result = await functionsAi.retrieve({ retriever: activeTextRetriever, query: textQuery, options: { limit: RAG_TEXT_LIMIT } });
    for (const document of result || []) {
      const normalized = normalizeRetrieverDocument(document, "text");
      if (!normalized || seen.has(normalized.id) || (normalized.distance != null && normalized.distance > MATCHING_THRESHOLDS.textDistance)) {
        continue;
      }

      seen.add(normalized.id);
      candidates.push(normalized);
    }
  }

  const imageUrls = getProductImageUrls(product);
  if (imageUrls.length > 0) {
    const canUseImageSnapshot = canUseSnapshot && typeof embedImage === "function";
    for (const imageUrl of imageUrls) {
      let usedImageVectorPath = false;
      if (canUseImageSnapshot) {
        const imgVector = await embedImage(imageUrl);
        if (imgVector?.length) {
          const snapHits = await searchSafetyGateSnapshot(
            "image",
            imgVector,
            RAG_IMAGE_LIMIT,
            MATCHING_THRESHOLDS.imageDistance,
          );
          const imageRows = snapHits !== null
            ? snapHits.map((hit) => ({ id: hit.id, data: hit.data, distance: hit.distance }))
            : typeof getFirestore === "function"
              ? (await getFirestore().collection(FIRESTORE_COLLECTIONS.alertImages).findNearest({
                  vectorField: VECTOR_IMAGE_FIELD,
                  queryVector: imgVector,
                  limit: RAG_IMAGE_LIMIT,
                  distanceMeasure: "COSINE",
                  distanceResultField: "distance",
                }).get()).docs.map((document) => ({
                  id: document.id,
                  data: document.data() as Record<string, unknown>,
                  distance: document.get("distance"),
                }))
              : null;
          if (imageRows !== null) {
            usedImageVectorPath = true;
            for (const row of imageRows) {
              const normalized = normalizeRetrieverDocument({
                content: [],
                metadata: {
                  id: row.id,
                  ...row.data,
                  distance: row.distance,
                },
              } as DocumentData, "image");
              if (!normalized || (normalized.distance != null && normalized.distance > MATCHING_THRESHOLDS.imageDistance)) {
                continue;
              }
              seen.add(normalized.id);
              mergeImageRecall(candidates, normalized);
            }
          }
        }
      }

      if (!usedImageVectorPath) {
        const activeImageRetriever = ensureImageRetriever();
        if (!activeImageRetriever) {
          continue;
        }
        const encodedImage = await prepareImageMedia(imageUrl);
        if (!encodedImage) {
          continue;
        }
        const vertexInlineMedia = toVertexInlineMedia(encodedImage);

        const result = await functionsAi.retrieve({ retriever: activeImageRetriever, query: { content: [{ media: vertexInlineMedia }] }, options: { limit: RAG_IMAGE_LIMIT } });
        for (const document of result || []) {
          const normalized = normalizeRetrieverDocument(document, "image");
          if (!normalized || (normalized.distance != null && normalized.distance > MATCHING_THRESHOLDS.imageDistance)) {
            continue;
          }

          seen.add(normalized.id);
          mergeImageRecall(candidates, normalized);
        }
      }
    }
  }

  candidates.sort((left, right) => {
    const leftDistance =
      typeof left.distance === "number" ? left.distance : Number.POSITIVE_INFINITY;
    const rightDistance =
      typeof right.distance === "number" ? right.distance : Number.POSITIVE_INFINITY;
    return leftDistance - rightDistance;
  });

  const hydrated = await hydrateAlertsIfMissing(candidates);
  return selectRagCandidates(hydrated, new Set(exactCandidates.map(alert => alert.id)));
}

/** Exact identifier recall is independent of vector distance and nearest-neighbour limits. */
export async function retrieveAlertsByGtins(product: Pick<ProductInput, "barcodes">): Promise<NormalizedAlert[]> {
  const codes = productGtins(product.barcodes);
  const alerts = new Map<string, NormalizedAlert>();
  for (let offset = 0; offset < codes.length; offset += 30) {
    const query = getFirestore().collection(FIRESTORE_COLLECTIONS.alerts)
      .where("gtins", "array-contains-any", codes.slice(offset, offset + 30))
      .orderBy(FieldPath.documentId()).limit(200);
    let page = await query.get();
    while (!page.empty) {
      for (const doc of page.docs) {
        const alert = normalizeRetrieverDocument({ content: [], metadata: { ...doc.data(), id: doc.id } } as DocumentData);
        if (alert) alerts.set(alert.id, alert);
      }
      if (page.size < 200) break;
      page = await query.startAfter(page.docs[page.docs.length - 1]).get();
    }
  }
  return [...alerts.values()];
}

export async function retrieveAlertsForVector(
  queryVector: number[],
  limit = 8,
  maxDistance = MATCHING_THRESHOLDS.scannerTextDistance,
): Promise<NormalizedAlert[]> {
  if (!queryVector || queryVector.length === 0) {
    return [];
  }

  const db = getFirestore();
  const candidates: NormalizedAlert[] = [];
  const seen = new Set<string>();

  try {
    const snapHits = typeof searchSafetyGateSnapshot === "function"
      ? await searchSafetyGateSnapshot("text", queryVector, limit, maxDistance)
      : null;
    const textRows = snapHits !== null
      ? snapHits.map((hit) => ({ id: hit.id, data: hit.data, distance: hit.distance }))
      : (await db.collection(FIRESTORE_COLLECTIONS.alerts).findNearest({
          vectorField: VECTOR_TEXT_FIELD,
          queryVector,
          limit,
          distanceMeasure: "COSINE",
          distanceResultField: "distance",
        }).get()).docs.map((document) => ({
          id: document.id,
          data: document.data() as Record<string, unknown>,
          distance: document.get("distance"),
        }));

    for (const row of textRows) {
      const normalized = normalizeRetrieverDocument({
        content: [],
        metadata: {
          id: row.id,
          ...row.data,
          distance: row.distance,
        },
      } as DocumentData, "text");

      if (
        !normalized ||
        seen.has(normalized.id) ||
        (normalized.distance != null && normalized.distance > maxDistance)
      ) {
        continue;
      }
      seen.add(normalized.id);
      candidates.push(normalized);
    }
  } catch (error) {
    console.warn("Direct vector retrieval failed", error);
    throw error;
  }

  return hydrateAlertsIfMissing(candidates);
}

export async function searchRecentRapexAlerts(days = ALERT_LOOKBACK_DAYS): Promise<NormalizedAlert[]> {
  const db = getFirestore();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  console.log(`Searching Safety Gate alerts from ${cutoffDate.toISOString()} to now...`);

  const alertsSnapshot = await db
    .collection(FIRESTORE_COLLECTIONS.alerts)
    .where("meta.alert_date", ">=", Timestamp.fromDate(cutoffDate))
    .orderBy("meta.alert_date", "desc")
    .limit(100)
    .get();

  console.log(`Found ${alertsSnapshot.docs.length} recent Safety Gate alerts`);

  return alertsSnapshot.docs.map((doc) => {
    const data = doc.data() as any;
    const meta = data.meta || {};
    const fields = data.fields || {};

    return {
      id: doc.id,
      meta: {
        ...meta,
        recordid: String(meta.recordid || doc.id),
        alert_date:
          meta.alert_date && typeof meta.alert_date.toDate === "function"
            ? meta.alert_date.toDate().toISOString()
            : String(meta.alert_date || ""),
        ingested_at:
          meta.ingested_at && typeof meta.ingested_at.toDate === "function"
            ? meta.ingested_at.toDate().toISOString()
            : String(meta.ingested_at || ""),
      },
      fields: {
        ...fields,
        caseNumber: String(fields.caseNumber || fields.alert_number || ""),
        alert_number: String(fields.caseNumber || fields.alert_number || ""),
        brand: fields.brand != null ? String(fields.brand) : (fields.product_brand != null ? String(fields.product_brand) : undefined),
        product_brand: fields.brand != null ? String(fields.brand) : (fields.product_brand != null ? String(fields.product_brand) : undefined),
        name: String(fields.name || fields.product_name || ""),
        product_name: String(fields.name || fields.product_name || ""),
        type_numberOfModel: fields.type_numberOfModel != null ? String(fields.type_numberOfModel) : (fields.product_model != null ? String(fields.product_model) : undefined),
        product_model: fields.type_numberOfModel != null ? String(fields.type_numberOfModel) : (fields.product_model != null ? String(fields.product_model) : undefined),
        category: String(fields.category || fields.product_category || ""),
        product_category: String(fields.category || fields.product_category || ""),
        danger: String(fields.danger || fields.alert_description || ""),
        alert_description: String(fields.danger || fields.alert_description || ""),
        measures: String(fields.measures || fields.technical_defect || ""),
        technical_defect: String(fields.measures || fields.technical_defect || ""),
        description: String(fields.description || fields.product_description || ""),
        product_description: String(fields.description || fields.product_description || ""),
        level: String(fields.level || fields.risk_level || fields.alert_level || ""),
        risk_level: String(fields.level || fields.risk_level || fields.alert_level || ""),
        alert_level: String(fields.level || fields.alert_level || fields.risk_level || ""),
        riskType: String(fields.riskType || fields.alert_type || ""),
        alert_type: String(fields.riskType || fields.alert_type || ""),
        risk_legal_provision: String(fields.risk_legal_provision || fields.danger || ""),
        notifyingCountry: String(fields.notifyingCountry || fields.alert_country || fields.notifying_country || ""),
        notifying_country: String(fields.notifyingCountry || fields.alert_country || fields.notifying_country || ""),
        countryOfOrigin: String(fields.countryOfOrigin || fields.product_country || fields.country_of_origin || ""),
        pictures: normalizePictures(fields),
      },
      source: "recent" as const,
    };
  });
}
