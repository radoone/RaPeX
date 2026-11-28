import axios from "axios";
import * as logger from "firebase-functions/logger";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { db } from "./firebase-admin.js";
import { isAuthorizedApiKey } from "./api-auth.js";
import { publicHttpsAgent, validatePublicImageUrl } from "./public-image.js";
import { checkProductAgainstAlerts } from "./safety-gate-checker.js";
import type { ProductInput, SafetyCheckResult } from "./safety-gate-checker.schemas.js";
import { buildEmbeddingText, embedTexts, embedImage } from "./safety-gate-embeddings.js";
import { PUBLIC_SCAN_TEXT_SPEC, compatiblePublicScanVector } from "./public-scan-onboarding-cache.js";
import { retrieveAlertsWithRag } from "./safety-gate-checker-retrieval.js";
import { PUBLIC_SCAN_COVERAGE_POLICY, publicScanCoverageFingerprint } from "./public-scan-coverage.js";
import { productGtins } from "./product-barcodes.js";
import type { NormalizedAlert } from "./safety-gate-checker.types.js";

type RequestShape = {
  method: string;
  body?: Record<string, unknown>;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, unknown>;
};

type ResponseShape = {
  set(name: string, value: string): void;
  status(code: number): ResponseShape;
  json(payload: unknown): void;
  send(payload: string): void;
};

const PUBLIC_SCAN_RETENTION_MS = 90 * 86400_000;
const MAX_CONTACT_HTML_BYTES = 1024 * 1024; // 1 MB max per contact page
const MAX_CATALOG_JSON_BYTES = 10 * 1024 * 1024; // 10 MB max per catalog page

function coerceString(value: unknown): string | undefined {
  if (Array.isArray(value)) return coerceString(value[0]);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function normalizePublicStoreDomain(input: string): string | null {
  let cleaned = input.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//i, "");
  cleaned = cleaned.replace(/\/.*$/, "");
  if (
    !cleaned ||
    cleaned.length > 253 ||
    cleaned === "localhost" ||
    cleaned.endsWith(".localhost") ||
    cleaned.endsWith(".internal") ||
    cleaned.endsWith(".local") ||
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)
  ) {
    return null;
  }
  try {
    validatePublicImageUrl(`https://${cleaned}/`);
    return cleaned;
  } catch {
    return null;
  }
}

const COMMON_CONTACT_PATHS = [
  "/pages/contact",
  "/pages/contact-us",
  "/pages/kontakt",
  "/pages/impressum",
  "/policies/terms-of-service",
  "/policies/privacy-policy",
  "",
];

const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const MAILTO_REGEX = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function extractContactEmail(domain: string): Promise<string | null> {
  const baseUrl = `https://${domain}`;
  const candidates = new Set<string>();

  for (const path of COMMON_CONTACT_PATHS) {
    try {
      const targetUrl = validatePublicImageUrl(`${baseUrl}${path}`);
      const res = await axios.get<string>(targetUrl.href, {
        responseType: "text",
        timeout: 8000,
        maxContentLength: MAX_CONTACT_HTML_BYTES,
        maxBodyLength: MAX_CONTACT_HTML_BYTES,
        maxRedirects: 3,
        httpsAgent: publicHttpsAgent,
        proxy: false,
        beforeRedirect: (options) => {
          validatePublicImageUrl(`${options.protocol}//${options.hostname}${options.port ? `:${options.port}` : ""}${options.path || "/"}`);
        },
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        validateStatus: (status) => status >= 200 && status < 300,
      });

      const html = typeof res.data === "string" ? res.data : "";
      if (!html) continue;

      let match: RegExpExecArray | null;
      while ((match = MAILTO_REGEX.exec(html)) !== null) {
        const email = match[1].toLowerCase().trim();
        if (!email.includes("sentry") && !email.includes("shopify") && !email.includes(".png")) {
          candidates.add(email);
        }
      }

      const regexMatches = html.match(EMAIL_REGEX) || [];
      for (const raw of regexMatches) {
        const email = raw.toLowerCase().trim();
        if (!email.includes("sentry") && !email.includes("shopify") && !email.includes(".png") && !email.startsWith("user@")) {
          candidates.add(email);
        }
      }

      const matchingDomainEmail = Array.from(candidates).find((e) => e.includes(domain));
      if (matchingDomainEmail) {
        return matchingDomainEmail;
      }
    } catch (err: unknown) {
      // Ignore network errors fetching individual optional contact pages
      void err;
    }
  }

  const all = Array.from(candidates);
  return all.find((e) => e.includes(domain)) || all[0] || null;
}

function normalizeTags(tags: unknown): string[] {
  if (Array.isArray(tags)) return tags.filter((t): t is string => typeof t === "string");
  if (typeof tags === "string") return tags.split(",").map((t) => t.trim()).filter(Boolean);
  return [];
}

function stripHtml(val: unknown): string {
  if (!val || typeof val !== "string") return "";
  return val.replace(/<[^>]*>/g, "").trim();
}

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

interface CachedProductVector {
  vector: number[];
  embeddingText?: string;
  sourceUpdatedAt?: string;
  imageUrl?: string;
  imageVector?: number[];
}

async function loadCachedProductVectors(
  domain: string,
  productIds: string[]
): Promise<Map<string, CachedProductVector>> {
  const result = new Map<string, CachedProductVector>();
  if (!productIds.length) return result;

  const productsCol = db
    .collection("rapex_leads")
    .doc(encodeURIComponent(domain))
    .collection("products");

  const CHUNK_SIZE = 100;
  for (let i = 0; i < productIds.length; i += CHUNK_SIZE) {
    const chunkIds = productIds.slice(i, i + CHUNK_SIZE);
    const docRefs = chunkIds.map((id) => productsCol.doc(encodeURIComponent(id)));
    try {
      const snapshots = await db.getAll(...docRefs, { fieldMask: [
        "productId", "embeddingText", "vector_text", "expireAt", "embeddingModel", "embeddingDimensions", "embeddingInputVersion",
        "sourceUpdatedAt", "imageUrl", "vector_image", "imageEmbeddingModel",
      ] });
      const refreshBatch = db.batch();
      let refreshCount = 0;
      for (let j = 0; j < snapshots.length; j++) {
        const snap = snapshots[j];
        if (snap.exists) {
          const data = snap.data();
          const vector = compatiblePublicScanVector(data || {}, chunkIds[j], data?.embeddingText || "");
          if (vector && vector.length > 0) {
            refreshBatch.set(docRefs[j], { expireAt: Timestamp.fromMillis(Date.now() + PUBLIC_SCAN_RETENTION_MS) }, { merge: true });
            refreshCount += 1;
            result.set(chunkIds[j], {
              vector,
              embeddingText: data?.embeddingText,
              sourceUpdatedAt: data?.sourceUpdatedAt,
              imageUrl: data?.imageUrl,
              imageVector: data?.imageEmbeddingModel === "vertexai/multimodalembedding@001" ? asVectorArray(data?.vector_image) : undefined,
            });
          }
        }
      }
      if (refreshCount) await refreshBatch.commit();
    } catch (err) {
      logger.warn(`Failed to batch load cached product vectors from Firestore:`, err);
    }
  }

  return result;
}

async function saveProductVectors(
  domain: string,
  items: Array<{
    productId: string;
    handle?: string;
    title: string;
    pInput: ProductInput;
    embeddingText: string;
    vector: number[];
    sourceUpdatedAt?: string;
  }>
): Promise<void> {
  if (!items.length) return;

  const productsCol = db
    .collection("rapex_leads")
    .doc(encodeURIComponent(domain))
    .collection("products");

  const BATCH_SIZE = 200;
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const chunk = items.slice(i, i + BATCH_SIZE);
    const batch = db.batch();

    for (const item of chunk) {
      const docRef = productsCol.doc(encodeURIComponent(item.productId));
      batch.set(
        docRef,
        {
          productId: item.productId,
          handle: item.handle || "",
          title: item.title,
          brand: item.pInput.brand || null,
          category: item.pInput.category || null,
          description: item.pInput.description || null,
          imageUrl: item.pInput.imageUrl || null,
          imageUrls: item.pInput.imageUrls || [],
          embeddingText: item.embeddingText,
          ...PUBLIC_SCAN_TEXT_SPEC,
          vector_text: FieldValue.vector(item.vector),
          // A changed text payload may also change the primary image. Do not
          // leave an old image vector labelled with a newly written image URL.
          vector_image: FieldValue.delete(),
          imageEmbeddingModel: FieldValue.delete(),
          sourceUpdatedAt: item.sourceUpdatedAt || null,
          updatedAt: FieldValue.serverTimestamp(),
          expireAt: Timestamp.fromMillis(Date.now() + PUBLIC_SCAN_RETENTION_MS),
        },
        { merge: true }
      );
    }

    try {
      await batch.commit();
    } catch (err) {
      logger.warn(`Failed to commit batch vector write to Firestore:`, err);
    }
  }
}

async function updateScanProgress(
  domain: string,
  progress: {
    stage: "fetching" | "embedding" | "vector_search" | "ai_evaluating" | "completed" | "error";
    percent: number;
    message: string;
    details?: string;
  }
): Promise<void> {
  try {
    const isTerminal = progress.stage === "completed" || progress.stage === "error";
    await db
      .collection("rapex_leads")
      .doc(encodeURIComponent(domain))
      .set(
        {
          domain,
          status: progress.stage === "error" ? "error" : isTerminal ? "review_needed" : "scanning",
          scanProgress: progress,
          updatedAt: new Date().toISOString(),
          expireAt: Timestamp.fromMillis(Date.now() + PUBLIC_SCAN_RETENTION_MS),
        },
        { merge: true }
      );
  } catch (err) {
    logger.warn(`Failed to update scan progress for ${domain}:`, err);
  }
}

function shopifyRawToProductInput(raw: any, shop: string): ProductInput {
  const tags = normalizeTags(raw?.tags);
  const category = raw.product_type || raw.productType || tags.find((t) =>
    ['toys', 'electronics', 'clothing', 'cosmetics', 'food', 'jewelry'].includes(t.toLowerCase())
  ) || 'general';

  const description = stripHtml(raw.body_html || raw.description || raw.title || "");
  const images = Array.isArray(raw.images) ? raw.images.map((img: any) => typeof img === "string" ? img : img?.src).filter(Boolean) : [];
  const brand = raw.vendor || tags.find((t) => t.toLowerCase().includes("brand:"))?.replace(/brand:\s*/i, "");

  return {
    name: String(raw.title || "Untitled product"),
    category: category.toLowerCase(),
    description,
    imageUrl: images[0],
    imageUrls: images.slice(0, 4),
    brand,
    shop,
    productId: String(raw.id || raw.handle || ""),
    ...(typeof raw.updated_at === "string" ? { sourceUpdatedAt: raw.updated_at } : {}),
    barcodes: (Array.isArray(raw.variants) ? raw.variants : []).flatMap((variant: any) =>
      typeof variant.barcode === "string" && variant.barcode.trim()
        ? [{ barcode: variant.barcode.trim(), variantId: String(variant.id), variantTitle: String(variant.title || "") }]
        : []),
  };
}

export async function fetchStoreCatalog(domain: string, maxProducts = 250): Promise<any[]> {
  const products: any[] = [];
  let page = 1;
  const perPage = Math.min(maxProducts, 250);

  while (products.length < maxProducts) {
    const fetchUrl = validatePublicImageUrl(`https://${domain}/products.json?limit=${perPage}&page=${page}`);
    let pageProducts: any[] | null = null;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await axios.get<{ products?: any[] }>(fetchUrl.href, {
          responseType: "json",
          timeout: 15000,
          maxContentLength: MAX_CATALOG_JSON_BYTES,
          maxBodyLength: MAX_CATALOG_JSON_BYTES,
          maxRedirects: 3,
          httpsAgent: publicHttpsAgent,
          proxy: false,
          beforeRedirect: (options) => {
            validatePublicImageUrl(`${options.protocol}//${options.hostname}${options.port ? `:${options.port}` : ""}${options.path || "/"}`);
          },
          headers: {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
            "Accept": "application/json",
            "Accept-Language": "sk,cs;q=0.9,en;q=0.8",
          },
          validateStatus: () => true,
        });

        if (res.status === 429) {
          if (attempt < 4) {
            logger.warn(`Rate limit 429 on page ${page} for ${domain}; retry ${attempt}/3`);
            await sleep(1000 * attempt);
            continue;
          }
          throw new Error(`Shopify catalog rate limit persisted on page ${page}`);
        }

        if (res.status < 200 || res.status >= 300) {
          throw new Error(`Shopify catalog returned ${res.status} on page ${page}`);
        }

        const data = res.data;
        if (!data || !Array.isArray(data.products)) {
          throw new Error(`Shopify catalog response was invalid on page ${page}`);
        }
        pageProducts = data.products;
        break;
      } catch (error) {
        if (attempt === 4) throw error;
        logger.warn(`Failed fetching page ${page} from ${domain}; retry ${attempt}/3`, error);
        await sleep(500 * attempt);
      }
    }

    if (!pageProducts) throw new Error(`Shopify catalog page ${page} was not fetched`);
    if (pageProducts.length === 0) break;

    products.push(...pageProducts);
    if (pageProducts.length < perPage || products.length >= maxProducts) break;

    page += 1;
    await sleep(400); // polite delay between pages
  }

  return products.slice(0, maxProducts);
}

function computeScore(
  totalProductsScanned: number,
  flaggedMatches: Array<{ result: SafetyCheckResult }>,
) {
  const flaggedCount = flaggedMatches.length;
  if (flaggedCount === 0 || totalProductsScanned === 0) {
    return {
      leadScore: 0,
      priorityLevel: "SAFE" as const,
      totalWarningsCount: 0,
      seriousRiskCount: 0,
      highestSimilarity: 0,
      summary: "No Safety Gate compliance violations detected in scanned catalogue.",
    };
  }

  let totalWarningsCount = 0;
  let seriousRiskCount = 0;
  let highestSimilarity = 0;

  for (const match of flaggedMatches) {
    for (const w of match.result.warnings) {
      totalWarningsCount += 1;
      const sim = Number.isFinite(w.overallSimilarity) ? w.overallSimilarity : 0;
      if (sim > highestSimilarity) highestSimilarity = sim;
      const risk = (w.riskLevel || "").toLowerCase();
      if (risk === "serious" || risk === "high") seriousRiskCount += 1;
    }
  }

  const seriousRiskWeight = Math.min(45, seriousRiskCount * 25);
  const similarityWeight = highestSimilarity >= 90 ? 30 : highestSimilarity >= 80 ? 20 : 10;
  const multiProductWeight = flaggedCount > 1 ? Math.min(15, (flaggedCount - 1) * 5 + 5) : 0;
  const rawScore = seriousRiskWeight + similarityWeight + multiProductWeight + 10;
  const leadScore = Math.min(100, Math.max(1, rawScore));

  const priorityLevel = leadScore >= 75 || seriousRiskCount > 0 ? ("CRITICAL" as const) : leadScore >= 50 ? ("HIGH" as const) : ("MEDIUM" as const);

  return {
    leadScore,
    priorityLevel,
    totalWarningsCount,
    seriousRiskCount,
    highestSimilarity,
    summary: `Found ${flaggedCount} product(s) matching Safety Gate alerts (${seriousRiskCount} serious violations, highest similarity ${highestSimilarity}%).`,
  };
}

/** Shared bounded batch engine. Public full-catalog jobs never publish a page as a complete lead. */
export async function scanPublicCatalogProducts(domain: string, rawProducts: any[], similarityThreshold = 80, persistLead = false, contactEmail?: string | null) {
  const progress: typeof updateScanProgress = persistLead ? updateScanProgress : async () => undefined;
  await progress(domain, {
    stage: "embedding",
    percent: 25,
    message: `Stiahnutých ${rawProducts.length} produktov. Načítavam embeddingy z Firestore cache...`,
  });

  // 2. Build product inputs and prepare text representation for batch vectorization
  const productInputs = rawProducts.map((raw) => shopifyRawToProductInput(raw, domain));
  const embeddingTexts = productInputs.map((p) =>
    buildEmbeddingText({
      brand: p.brand,
      model: p.model,
      category: p.category,
      title: p.name,
      description: p.description,
    })
  );

  // 3. Batch embed texts with Firestore vector cache lookup
  logger.info(`Checking Firestore for existing product embeddings for ${domain}...`);
  const cachedMap = await loadCachedProductVectors(
    domain,
    productInputs.map((p) => p.productId || "").filter(Boolean)
  );

  const allVectors: Array<number[] | undefined> = new Array(productInputs.length);
  const toEmbedIndices: number[] = [];
  const toEmbedTexts: string[] = [];

  for (let i = 0; i < productInputs.length; i++) {
    const p = productInputs[i];
    const text = embeddingTexts[i];
    const prodId = p.productId || String(rawProducts[i]?.id || rawProducts[i]?.handle || i);
    const cached = cachedMap.get(prodId);

    if (
      cached &&
      cached.embeddingText === text
    ) {
      allVectors[i] = cached.vector;
    } else {
      toEmbedIndices.push(i);
      toEmbedTexts.push(text);
    }
  }

  const cachedCount = productInputs.length - toEmbedIndices.length;
  logger.info(
    `Embedding status for ${domain}: ${cachedCount} loaded from Firestore cache, ${toEmbedIndices.length} new items to embed.`
  );

  if (toEmbedTexts.length > 0) {
    await progress(domain, {
      stage: "embedding",
      percent: 45,
      message: `Generujem vektorové embeddingy pre ${toEmbedTexts.length} nových položiek (${cachedCount} načítaných z cache)...`,
    });

    const newlyEmbeddedToSave: Array<{
      productId: string;
      handle?: string;
      title: string;
      pInput: ProductInput;
      embeddingText: string;
      vector: number[];
      sourceUpdatedAt?: string;
    }> = [];

    const EMBED_BATCH_SIZE = 50;
    const PARALLEL_BATCHES = 5;
    for (let i = 0; i < toEmbedTexts.length; i += EMBED_BATCH_SIZE * PARALLEL_BATCHES) {
      const batchSliceTexts: string[][] = [];
      const batchSliceIndices: number[][] = [];

      for (let b = 0; b < PARALLEL_BATCHES; b++) {
        const start = i + b * EMBED_BATCH_SIZE;
        if (start >= toEmbedTexts.length) break;
        const end = Math.min(start + EMBED_BATCH_SIZE, toEmbedTexts.length);
        batchSliceTexts.push(toEmbedTexts.slice(start, end));
        batchSliceIndices.push(toEmbedIndices.slice(start, end));
      }

      const results = await Promise.all(batchSliceTexts.map((chunk) => embedTexts(chunk)));

      for (let b = 0; b < results.length; b++) {
        const vectors = results[b];
        const textChunk = batchSliceTexts[b];
        const indexChunk = batchSliceIndices[b];

        for (let j = 0; j < vectors.length; j++) {
          const globalProdIdx = indexChunk[j];
          const vec = vectors[j];
          allVectors[globalProdIdx] = vec;

          if (vec && vec.length > 0) {
            newlyEmbeddedToSave.push({
              productId: productInputs[globalProdIdx].productId || String(rawProducts[globalProdIdx]?.id || globalProdIdx),
              handle: rawProducts[globalProdIdx]?.handle,
              title: productInputs[globalProdIdx].name,
              pInput: productInputs[globalProdIdx],
              embeddingText: textChunk[j],
              vector: vec,
              sourceUpdatedAt: rawProducts[globalProdIdx]?.updated_at,
            });
          }
        }
      }
    }

    if (newlyEmbeddedToSave.length > 0) {
      logger.info(
        `Saving ${newlyEmbeddedToSave.length} new product embeddings to Firestore (rapex_leads/${domain}/products)...`
      );
      await saveProductVectors(domain, newlyEmbeddedToSave);
    }
  }

  // Same text/image/identifier shortlist as merchant checks; embeddings stay batched.
  const imageVectors: Array<number[] | undefined> = new Array(productInputs.length);
  for (let start = 0; start < productInputs.length; start += 4) {
    await Promise.all(productInputs.slice(start, start + 4).map(async (product, offset) => {
      if (!product.imageUrl) return;
      const cached = cachedMap.get(product.productId || "");
      imageVectors[start + offset] = cached?.imageUrl === product.imageUrl && cached.imageVector?.length === 1408
        ? cached.imageVector : await embedImage(product.imageUrl);
    }));
  }
  // Server read time BEFORE retrieval ensures later source changes invalidate transfer.
  const coverageAnchor = await db.collection("rapex_leads").doc(encodeURIComponent(domain)).get();
  const fullResults = new Map<string, SafetyCheckResult>();

  // 4. Fast Firestore KNN retrieval with the shared merchant limits and thresholds.
  logger.info(`Running fast Firestore vector nearest-neighbor search for candidate alerts...`);
  await progress(domain, {
    stage: "vector_search",
    percent: 65,
    message: `Vektorové vyhľadávanie v Safety Gate databáze pre ${productInputs.length} produktov...`,
  });

  const candidatePairs: Array<{
    productInput: ProductInput;
    raw: any;
    candidateAlerts: NormalizedAlert[];
  }> = [];

  const KNN_CONCURRENCY = 16;
  for (let i = 0; i < productInputs.length; i += KNN_CONCURRENCY) {
    const chunk = productInputs.slice(i, i + KNN_CONCURRENCY);
    await Promise.all(
      chunk.map(async (pInput, idx) => {
        const globalIdx = i + idx;
        const vector = allVectors[globalIdx];
        if (!vector || vector.length === 0) throw new Error("Scan incomplete: product embedding is missing");

        const candidateAlerts = await retrieveAlertsWithRag(pInput, { textVector: vector, imageVector: imageVectors[globalIdx] });
        if (candidateAlerts.length > 0) {
          candidatePairs.push({
            productInput: pInput,
            raw: rawProducts[globalIdx],
            candidateAlerts,
          });
        } else {
          fullResults.set(pInput.productId!, await checkProductAgainstAlerts({ ...pInput, shop: undefined }, []));
        }
      })
    );
  }

  logger.info(
    `Vector pre-filtering complete: ${candidatePairs.length} / ${productInputs.length} products require AI evaluation.`
  );

  // 5. Targeted LLM evaluation (Gemini 2.5 Flash) ONLY on candidate pairs
  await progress(domain, {
    stage: "ai_evaluating",
    percent: 80,
    message: `Multimodálna AI analýza (Gemini 2.5 Flash) pre ${candidatePairs.length} rizikových kandidátov...`,
  });

  const matches: any[] = [];
  const LLM_CONCURRENCY = 3;
  let candidateCheckFailures = 0;

  for (let i = 0; i < candidatePairs.length; i += LLM_CONCURRENCY) {
    const chunk = candidatePairs.slice(i, i + LLM_CONCURRENCY);
    await Promise.all(
      chunk.map(async (candidate) => {
        try {
          const checkResult = await checkProductAgainstAlerts(
            { ...candidate.productInput, shop: undefined },
            candidate.candidateAlerts
          );
          fullResults.set(candidate.productInput.productId!, checkResult);

          const filteredWarnings = checkResult.warnings.filter(
            (w) => w.matchBasis === "gtin" || w.identityAssessment === "uncertain" || (w.overallSimilarity || 0) >= similarityThreshold
          );

          if (filteredWarnings.length > 0) {
            matches.push({
              productId: candidate.raw.id ? String(candidate.raw.id) : candidate.productInput.productId,
              productTitle: candidate.raw.title,
              productUrl: candidate.raw.handle ? `https://${domain}/products/${candidate.raw.handle}` : `https://${domain}/search?q=${encodeURIComponent(candidate.raw.title || "")}`,
              productImage: candidate.productInput.imageUrl,
              vendor: candidate.productInput.brand,
              productType: candidate.productInput.category,
              result: {
                ...checkResult,
                warnings: filteredWarnings,
                isSafe: false,
              },
            });
          }
        } catch (checkErr) {
          candidateCheckFailures += 1;
          logger.warn(`Candidate AI check failed for ${candidate.raw.title}:`, checkErr);
        }
      })
    );
  }

  if (candidateCheckFailures > 0) {
    throw new Error(`Scan incomplete: ${candidateCheckFailures} candidate product check(s) failed`);
  }

  // Persist unfiltered successful coverage, including products without matches.
  // Lead/report display thresholds do not change what can be reused at install.
  // Ten bounded results stay below Firestore's 10 MiB commit limit even when
  // each result approaches the per-document guard below.
  for (let start = 0; start < productInputs.length; start += 10) {
    const batch = db.batch();
    productInputs.slice(start, start + 10).forEach((product, offset) => {
      const result = fullResults.get(product.productId!);
      if (!result) throw new Error("Scan incomplete: missing product coverage");
      const resultJson = JSON.stringify(result);
      if (Buffer.byteLength(resultJson) > 850_000) throw new Error("Public product coverage exceeds document limit");
      const imageVector = imageVectors[start + offset];
      batch.set(db.collection("rapex_leads").doc(encodeURIComponent(domain)).collection("products").doc(encodeURIComponent(product.productId!)), {
        safetyCoverage: {
          policy: PUBLIC_SCAN_COVERAGE_POLICY, fingerprint: publicScanCoverageFingerprint(product),
          similarityFingerprint: publicScanCoverageFingerprint({ ...product, barcodes: [] }),
          identifierFree: productGtins(product.barcodes).length === 0,
          coveredThrough: coverageAnchor.readTime, resultJson, completedAt: FieldValue.serverTimestamp(),
        },
        vector_image: imageVector?.length ? FieldValue.vector(imageVector) : FieldValue.delete(),
        imageEmbeddingModel: imageVector?.length ? "vertexai/multimodalembedding@001" : FieldValue.delete(),
        ...(product.imageUrl ? { imageUrl: product.imageUrl } : {}),
        expireAt: Timestamp.fromMillis(Date.now() + PUBLIC_SCAN_RETENTION_MS),
      }, { merge: true });
    });
    await batch.commit();
  }

  // 6. Compute score and save lead document in Firestore
  const scoreResult = computeScore(rawProducts.length, matches);
  const now = new Date().toISOString();

  const leadDoc = {
    domain,
    storeUrl: `https://${domain}`,
    status: matches.length > 0 ? "review_needed" : "new",
    leadScore: scoreResult.leadScore,
    priorityLevel: scoreResult.priorityLevel,
    totalProductsScanned: rawProducts.length,
    flaggedProductsCount: matches.length,
    totalWarningsCount: scoreResult.totalWarningsCount,
    seriousRiskCount: scoreResult.seriousRiskCount,
    highestSimilarity: scoreResult.highestSimilarity,
    summary: scoreResult.summary,
    matches,
    contactEmail: contactEmail || undefined,
    expireAt: Timestamp.fromMillis(Date.now() + PUBLIC_SCAN_RETENTION_MS),
    scannedAt: now,
    updatedAt: now,
    scanProgress: {
      stage: "completed",
      percent: 100,
      message: `Sken dokončený. Preverených ${rawProducts.length} produktov, zistených ${matches.length} záchytov.`,
    },
  };

  if (persistLead) await db.collection("rapex_leads").doc(encodeURIComponent(domain)).set(leadDoc, { merge: true });

  logger.info(`Completed scan for ${domain}: score=${leadDoc.leadScore}, flagged=${leadDoc.flaggedProductsCount}`);

  return leadDoc;
}

export async function handleScanPublicShopifyStoreRequest(
  request: RequestShape,
  response: ResponseShape,
): Promise<void> {
  if (request.method === "OPTIONS") {
    response.status(204).send("");
    return;
  }

  if (!isAuthorizedApiKey(request, "SAFETY_GATE_ADMIN_API_KEY")) {
    response.status(401).json({ error: "Unauthorized. Valid API key required." });
    return;
  }

async function enrichLeadMatches(matches: any[], leadDomain?: string): Promise<any[]> {
  if (!matches || !matches.length) return [];
  const alertIds = [...new Set(matches.map((m) => m.result?.warnings?.[0]?.alertId).filter(Boolean))];
  if (!alertIds.length) return matches;

  const alertDocs = await Promise.all(
    alertIds.map((id) => db.collection("rapex_alerts").doc(id).get())
  );
  const alertMap = new Map<string, any>();
  for (const doc of alertDocs) {
    if (doc.exists) {
      const data = doc.data() || {};
      const f = data.fields || {};
      const alertNumber = f.alert_number || undefined;
      const rapexUrl =
        f.rapex_url ||
        (alertNumber
          ? `https://ec.europa.eu/safety-gate-alerts/screen/search?keywords=${encodeURIComponent(alertNumber)}`
          : undefined);
      alertMap.set(doc.id, {
        alertId: doc.id,
        alertNumber,
        rapexUrl,
        alertImage: f.product_image || (Array.isArray(f.pictures) ? f.pictures[0] : undefined),
        brand: f.product_brand || undefined,
        model: f.product_model || undefined,
        name: f.product_name || f.product_type || undefined,
        category: f.product_category || undefined,
        riskLevel: f.risk_level || f.alert_level || "Serious risk",
        alertType: f.alert_type || undefined,
        description: f.product_description || undefined,
        riskDescription: f.alert_description || f.risk_legal_provision || undefined,
        notifyingCountry: f.notifying_country || undefined,
      });
    }
  }

  return matches.map((m) => {
    const w = m.result?.warnings?.[0];
    const alertMeta = w?.alertId ? alertMap.get(w.alertId) : undefined;
    const storeDomain = leadDomain || m.shop || "";
    let productUrl = m.productUrl;
    if (!productUrl || productUrl.includes("undefined") || productUrl.endsWith("/products/") || productUrl.endsWith("/products")) {
      productUrl = storeDomain ? `https://${storeDomain}/search?q=${encodeURIComponent(m.productTitle || "")}` : undefined;
    }
    return {
      ...m,
      productUrl,
      alertDetails: alertMeta,
    };
  });
}

  if (request.method === "GET") {
    try {
      const snapshot = await db
        .collection("rapex_leads")
        .orderBy("updatedAt", "desc")
        .limit(100)
        .get();
      const leads = await Promise.all(
        snapshot.docs.map(async (doc) => {
          const data = doc.data();
          if (data.matches && data.matches.length) {
            data.matches = await enrichLeadMatches(data.matches, data.domain);
          }
          return data;
        })
      );
      response.status(200).json({ success: true, leads });
      return;
    } catch (err: unknown) {
      logger.error("Failed to list leads:", err);
      response.status(500).json({ error: "Failed to list leads." });
      return;
    }
  }

  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed. Only GET and POST are supported." });
    return;
  }

  const body = request.body || {};
  const rawDomain = coerceString(body.domain);
  const requestedMaxProducts = typeof body.maxProducts === "number" ? body.maxProducts : 100;
  const maxProducts = Number.isFinite(requestedMaxProducts) && requestedMaxProducts > 0
    ? Math.min(Math.floor(requestedMaxProducts), 10000)
    : 100;
  const requestedThreshold = typeof body.similarityThreshold === "number" ? body.similarityThreshold : 80;
  const similarityThreshold = Number.isFinite(requestedThreshold)
    ? Math.min(100, Math.max(0, requestedThreshold))
    : 80;

  if (!rawDomain) {
    response.status(400).json({ error: "Missing required 'domain' parameter." });
    return;
  }

  const domain = normalizePublicStoreDomain(rawDomain);
  if (!domain) {
    response.status(400).json({ error: "Invalid or non-public store domain." });
    return;
  }
  logger.info(`Starting batch vectorized public store scan for ${domain} (maxProducts=${maxProducts})...`);

  try {
    await updateScanProgress(domain, {
      stage: "fetching",
      percent: 10,
      message: `Sťahujem katalóg (${maxProducts} položiek) a kontaktné údaje pre ${domain}...`,
    });

    // 1. Concurrently fetch catalog and search for contact email in Google Cloud
    const [rawProducts, contactEmail] = await Promise.all([
      fetchStoreCatalog(domain, maxProducts),
      extractContactEmail(domain),
    ]);

    logger.info(`Fetched ${rawProducts.length} products from ${domain}, contactEmail: ${contactEmail}`);

    const leadDoc = await scanPublicCatalogProducts(domain, rawProducts, similarityThreshold, true, contactEmail);

    response.status(200).json({
      success: true,
      lead: leadDoc,
    });
  } catch (error: any) {
    logger.error(`Public store scan failed for ${domain}:`, error);
    await updateScanProgress(domain, {
      stage: "error",
      percent: 0,
      message: `Chyba: ${error instanceof Error ? error.message : "Skenovanie zlyhalo"}`,
    });
    response.status(500).json({
      error: error instanceof Error ? error.message : "Public store scan failed",
    });
  }
}
