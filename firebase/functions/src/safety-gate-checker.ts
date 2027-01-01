import { digest, loadBatch, photoBatches, planPhotos, PHOTO_POLICY, type PhotoBatch, type PhotoPlan } from "./photo-batches.js";
import { withReceipt, type Attempt } from "./comparison-receipts.js";
import { mapBounded, memoizeBounded } from "./matching-work.js";
import { createHash } from "node:crypto";
import { withProductSafetyCoverage } from "./product-safety-coverage.js";
import { productPairCacheId, capturePairCacheInstallation, readPairMatchResults, writePairMatchResults, mergeSafetyResults } from "./product-pair-cache.js";
import { findBarcodeMatches, normalizeProductBarcodes } from "./product-barcodes.js";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { vertexAI } from "@genkit-ai/google-genai";
import { isPermanentProviderFailure, runAnalysisAttempts } from "./analysis-attempts.js";
import { type Part } from "genkit";
import { db, functionsAi } from "./firebase-admin.js";
import { AI_CONFIG, FIRESTORE_COLLECTIONS, MATCHER_POLICY_VERSION } from "./safety-gate-config.js";
import {
  AnalysisPromptInputSchema,
  AnalysisMatchesSchema,
  createCandidateAnalysisSchema,
  ProductInputSchema,
  type AnalysisPromptInput,
  type ProductInput,
  type SafetyCheckResult,
  SafetyCheckResultSchema,
} from "./safety-gate-checker.schemas.js";
import {
  getProductImageUrls,
  isUnsupportedMimeError,
  normalizePictures,
  prepareImageMedia,
} from "./safety-gate-checker-media.js";
import {
  retrieveAlertsWithRag,
  retrieveAlertsByGtins,
} from "./safety-gate-checker-retrieval.js";
import {
  buildComparisonPrompt,
  buildSafetyCheckResult,
  createNoAlertsResult,
  parseAnalysisMatches,
} from "./safety-gate-checker-results.js";
import type { EncodedImage, NormalizedAlert, SafetyCheckAnalysis } from "./safety-gate-checker.types.js";

const productMatchAnalysisPrompt = functionsAi.prompt<
  typeof AnalysisPromptInputSchema,
  typeof AnalysisMatchesSchema
>("productMatchAnalysis");

type CachedMatchDocument = {
  shop: string;
  productId: string;
  sourceUpdatedAt?: string;
  productFingerprint: string;
  alertSignature: string;
  alertCount: number;
  result: SafetyCheckResult;
  createdAt: FieldValue;
  updatedAt: FieldValue;
  lastUsedAt: FieldValue;
  expireAt: Timestamp;
  hitCount: number;
};

function hashValue(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function buildProductFingerprint(product: ProductInput): string {
  return hashValue({
    name: product.name,
    category: product.category,
    description: product.description,
    imageUrl: product.imageUrl,
    imageUrls: product.imageUrls,
    brand: product.brand,
    model: product.model,
    barcodes: normalizeProductBarcodes(product.barcodes),
    sourceUpdatedAt: product.sourceUpdatedAt,
  });
}

function buildAlertSignature(alerts: NormalizedAlert[]): string {
  return alerts
    .map((alert) => ({
      id: alert.id,
      recordid: alert.meta?.recordid,
      alertDate: alert.meta?.alert_date,
      recordTimestamp: alert.meta?.record_timestamp,
      images: hashValue(normalizePictures(alert.fields)),
      barcodes: hashValue([alert.fields.barcode, alert.fields.product_barcode]),
    }))
    .sort((left, right) => `${left.id}:${left.recordTimestamp || left.alertDate}`.localeCompare(
      `${right.id}:${right.recordTimestamp || right.alertDate}`,
    ))
    .map((alert) => `${alert.id}:${alert.recordTimestamp || alert.alertDate || ""}:${alert.images}:${alert.barcodes}`)
    .join("|");
}

function buildMatchCacheKey(product: ProductInput, alerts: NormalizedAlert[]): {
  docId: string;
  productFingerprint: string;
  alertSignature: string;
} | null {
  const shop = product.shop?.trim();
  const productId = product.productId?.trim();
  if (!shop || !productId || alerts.length === 0) {
    return null;
  }

  const productFingerprint = buildProductFingerprint(product);
  const alertSignature = buildAlertSignature(alerts);
  const docId = hashValue({
    reliabilityVersion: MATCHER_POLICY_VERSION,
    photoPolicy: getProductImageUrls(product).length ? PHOTO_POLICY : undefined,
    evidence: getProductImageUrls(product).length ? alerts.map(a => productPairCacheId(product, a)) : undefined,
    shop,
    productId,
    productFingerprint,
    alertSignature,
  });

  return { docId, productFingerprint, alertSignature };
}

async function readCachedMatchResult(
  product: ProductInput,
  alerts: NormalizedAlert[],
): Promise<SafetyCheckResult | null> {
  const key = buildMatchCacheKey(product, alerts);
  if (!key) {
    return null;
  }

  const snapshot = await db
    .collection(FIRESTORE_COLLECTIONS.merchantMatchCache)
    .doc(key.docId)
    .get();

  if (!snapshot.exists) {
    return null;
  }

  const data = snapshot.data() as Partial<CachedMatchDocument> | undefined;
  if (!data?.result) {
    return null;
  }

  await snapshot.ref.set(
    {
      lastUsedAt: FieldValue.serverTimestamp(),
      hitCount: FieldValue.increment(1),
    },
    { merge: true },
  );

  console.log("Using cached Safety Gate AI match result", {
    alertCount: alerts.length,
    cacheDocId: key.docId,
  });

  return {
    ...data.result,
    checkedAt: new Date().toISOString(),
  };
}

async function writeCachedMatchResult(
  product: ProductInput,
  alerts: NormalizedAlert[],
  result: SafetyCheckResult,
): Promise<void> {
  const key = buildMatchCacheKey(product, alerts);
  const shop = product.shop?.trim();
  const productId = product.productId?.trim();
  if (!key || !shop || !productId) {
    return;
  }

  const expireDate = new Date();
  expireDate.setDate(expireDate.getDate() + AI_CONFIG.matchCacheTtlDays);

  const payload: CachedMatchDocument = {
    shop,
    productId,
    productFingerprint: key.productFingerprint,
    alertSignature: key.alertSignature,
    alertCount: alerts.length,
    result: JSON.parse(JSON.stringify(result)) as SafetyCheckResult,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    lastUsedAt: FieldValue.serverTimestamp(),
    expireAt: Timestamp.fromDate(expireDate),
    hitCount: 0,
    ...(product.sourceUpdatedAt ? { sourceUpdatedAt: product.sourceUpdatedAt } : {}),
  };

  await db
    .collection(FIRESTORE_COLLECTIONS.merchantMatchCache)
    .doc(key.docId)
    .set(payload, { merge: true });
}

function appendMediaMessages(
  messages: Array<{ role: "model" | "user" | "system" | "tool"; content: Part[] }>,
  input: AnalysisPromptInput,
): Array<{ role: "model" | "user" | "system" | "tool"; content: Part[] }> {
  if (input.productImages.length === 0 && input.alertImages.length === 0) {
    return messages;
  }

  const mediaContent: Part[] = [];
  const labels = new Map<string, { image: EncodedImage; roles: string[] }>();
  const add = (image: EncodedImage, role: string) => {
    const key = digest(image.url);
    const item = labels.get(key) ?? { image, roles: [] };
    item.roles.push(role);
    labels.set(key, item);
  };
  input.productImages.forEach((image, i) => add(image, `Product image ${i + 1}`));
  for (const { alertId, media } of input.alertImages) add(media, `Alert ${alertId} image`);
  for (const { image, roles } of labels.values()) {
    mediaContent.push({ text: roles.join(" / ") + ":" }, { media: image });
  }

  return [
    ...messages,
    {
      role: "user" as const,
      content: mediaContent,
    },
  ];
}

async function submitComparison(product: ProductInput, batch: PhotoBatch, plan: PhotoPlan,
  comparisonPrompt: string, media: Awaited<ReturnType<typeof loadBatch>>, key: string, lease: Attempt) {
  const alerts = batch.alerts;
  const outputSchema = createCandidateAnalysisSchema(alerts.map(alert => alert.id));
  const promptInput = { ...media, comparisonPrompt };
  const visual = batch.products.length > 0;
  const attempts = [
    { model: AI_CONFIG.primaryModel, promptType: "multimodal", label: "3.1-flash-lite multimodal" },
    { model: AI_CONFIG.primaryModel, promptType: "text", label: "3.1-flash-lite text-only" },
    { model: AI_CONFIG.fallbackModel, promptType: "multimodal", label: "3.5-flash-lite multimodal" },
    { model: AI_CONFIG.fallbackModel, promptType: "text", label: "3.5-flash-lite text-only" },
  ] as const;

  let submission = 0;
  return runAnalysisAttempts(attempts.filter(a => visual === (a.promptType === "multimodal")), async (attempt, abortSignal) => {
    const input =
      attempt.promptType === "text"
        ? { ...promptInput, productImages: [], alertImages: [] }
        : promptInput;
    const analysis: SafetyCheckAnalysis = {
      mode: input.productImages.length + input.alertImages.length > 0 ? "with-image" : "text-only",
      scoringMode: attempt.promptType !== "text" && input.productImages.length > 0 && input.alertImages.length > 0 ? "image-first" : "text-only",
      productImagesProvided: plan.stats.productImagesProvided,
      productImagesUsed: input.productImages.length,
      alertImagesUsed: batch.sources.length,
      candidateAlertsConsidered: alerts.length,
      comparedImageAlertIds: input.productImages.length > 0
        ? [...new Set(input.alertImages.map(image => image.alertId))]
        : [],
    };

    // Vertex uses the project's existing IAM/billing, including for images;
    // Gemini Developer API prepaid credit is not part of this path.
    const renderedPrompt = await productMatchAnalysisPrompt.render(input, {
      model: vertexAI.model(attempt.model),
    });
    const messages = appendMediaMessages(renderedPrompt.messages ?? [], input);
    // Avoid allocating another full copy of every base64 string just for metrics.
    let encodedBytes = 0;
    const envelope = JSON.stringify(messages, (field, value) => {
      if (field !== "url" || typeof value !== "string" || !value.startsWith("data:")) return value;
      encodedBytes += Buffer.byteLength(value);
      return "";
    });
    const bytes = Buffer.byteLength(envelope) + encodedBytes;
    if (bytes > 16 * 1024 ** 2) throw new Error("Safety Gate request exceeds payload budget");
    const context = {
      ...plan.stats, comparison: lease.comparison, submission: ++submission, batch: key, index: batch.index, total: batch.total, run: lease.token,
      cacheHit: false, retry: lease.attempt - 1, model: attempt.model, estimatedPayloadBytes: bytes,
      candidates: alerts.length, productImagesUsed: analysis.productImagesUsed,
      alertImagesUsed: analysis.alertImagesUsed, scoringMode: analysis.scoringMode,
      distinctImagesSent: new Set([...batch.products, ...batch.sources].map(p => p.digest)).size,
    };
    abortSignal.throwIfAborted();
    await lease.submitted(attempt.model);
    abortSignal.throwIfAborted();
    console.info("Safety Gate attempt submitted", context);
    let status = "unknown";
    let usage;
    try {
      const response = await functionsAi.generate({
        ...renderedPrompt, messages, model: vertexAI.model(attempt.model),
        config: { ...renderedPrompt.config, location: "global" }, abortSignal,
        output: { format: "json", schema: outputSchema },
      });
      usage = response.usage;
      abortSignal.throwIfAborted();
      if (response.finishReason && response.finishReason !== "stop") throw new Error("Unfinished model response");
      const matches = outputSchema.parse(parseAnalysisMatches(response));
      if (new Set(matches.map(m => m.alertId)).size !== matches.length) throw new Error("Duplicate model decision");
      const result = buildSafetyCheckResult(matches, alerts, analysis, product);
      status = "validated";
      return result;
    } finally {
      console.info("Safety Gate model usage", {
        ...context, status, inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null,
        thoughtsTokens: usage?.thoughtsTokens ?? null, cachedContentTokens: usage?.cachedContentTokens ?? null,
      });
    }
  }, (attempt, error) => {
    const mimeIssue = isUnsupportedMimeError(error);
    console.error(
      `Vertex analysis attempt failed (${attempt.label})${mimeIssue ? " [unsupported mime]" : ""}`,
      { permanentProviderFailure: isPermanentProviderFailure(error), errorType: error instanceof Error ? error.name : "unknown" },
    );
  });
}

async function analyzeProductMatches(product: ProductInput, alerts: NormalizedAlert[],
  installation: string | undefined, loadMedia: (url: string) => Promise<EncodedImage | null>) {
  const plan = await planPhotos(product, alerts, loadMedia);
  let result: SafetyCheckResult | undefined;
  let completed = 0;
  for (const batch of photoBatches(plan, alerts)) {
    const prompt = buildComparisonPrompt(product, batch.alerts);
    // A conservative text ceiling even for multi-byte descriptions. Never truncate
    // identification evidence to fit a request.
    if (Buffer.byteLength(prompt) > 900000) throw new Error("Comparison text exceeds token budget");
    const pairIds = new Map(batch.alerts.map(a => [a.id, productPairCacheId(product, a)]));
    const evidence = {
      policy: PHOTO_POLICY,
      product: hashValue([installation, product.shop, product.productId, buildProductFingerprint(product)]),
      pairs: [...pairIds.values()].sort(),
      productPhotos: batch.products.map(p => p.digest),
      sourcePhotos: batch.sources.map(p => ({ digest: p.digest, pairs: p.ids.map(id => pairIds.get(id)!).sort() })),
    };
    const key = hashValue({ evidence, matcher: MATCHER_POLICY_VERSION,
      model: AI_CONFIG.primaryModel, fallback: AI_CONFIG.fallbackModel });
    const part = await withReceipt(db, key, async lease => {
      const media = await loadBatch(batch, loadMedia);
      const value = await submitComparison(product, batch, plan, prompt, media, key, lease);
      if (!value) throw new Error("Safety Gate comparison incomplete; retry the check");
      return value;
    }, evidence);
    result = result ? mergeSafetyResults([result, part], alerts.length) : part;
    completed++;
  }
  if (!result) throw new Error("No comparison batches");
  const failed = plan.stats.productFailures + plan.stats.alertFailures;
  const visual = plan.references.length > 0;
  result.analysis = { ...result.analysis, photoBatches: completed, failedPhotos: failed,
    photoCoverage: failed ? "partial" : visual ? "complete" : "text-only",
    productImagesProvided: plan.stats.productImagesProvided,
    productImagesUsed: visual ? plan.products.length : 0, alertImagesUsed: plan.references.length };
  if (failed) result.isSafe = false;
  if (!result.warnings.length && (failed || !visual)) {
    result.recommendation = "No matches in the available evidence. Visual coverage is limited. This is not a safety certification.";
  }
  return result;
}

export async function checkProductAgainstAlerts(
  product: ProductInput,
  candidateAlerts: NormalizedAlert[],
  loadMedia: (url: string) => Promise<EncodedImage | null> = memoizeBounded(prepareImageMedia),
  chunkConcurrency = 2,
): Promise<SafetyCheckResult> {
  // The same source can be retrieved through text, image and barcode channels.
  const unique = new Map<string, NormalizedAlert>();
  for (const alert of candidateAlerts) {
    const prior = unique.get(alert.id);
    unique.set(alert.id, prior ? { ...prior, fields: { ...prior.fields,
      pictures: [...new Set([...normalizePictures(prior.fields), ...normalizePictures(alert.fields)])] } } : alert);
  }
  candidateAlerts = [...unique.values()];
  const exactAlerts = candidateAlerts.filter((alert) => findBarcodeMatches(product.barcodes, alert.fields).length > 0);
  if (exactAlerts.length) {
    const exactIds = new Set(exactAlerts.map((alert) => alert.id));
    const others = candidateAlerts.filter((alert) => !exactIds.has(alert.id));
    const base = others.length
      ? await checkProductAgainstAlerts(product, others, loadMedia, chunkConcurrency)
      : createNoAlertsResult(getProductImageUrls(product).length);
    const exactWarnings = exactAlerts.map((alert) => {
      const identifierMatches = findBarcodeMatches(product.barcodes, alert.fields);
      const reason = `Exact validated GTIN match: ${[...new Set(identifierMatches.map((item) => item.gtin))].join(", ")}. Review the affected variant, model and batch against the official alert; a matching barcode alone does not confirm recall applicability.`;
      const warning = buildSafetyCheckResult([{ alertId: alert.id, overallSimilarity: 100, reason }], [alert], base.analysis).warnings[0];
      // 100 is a compatibility review score, never an image/text measurement or probability.
      const evidence = { ...warning };
      delete evidence.imageSimilarity;
      delete evidence.textSimilarity;
      delete evidence.scoreBreakdown;
      return { ...evidence, overallSimilarity: 100, matchBasis: "gtin" as const, identityAssessment: "identifier" as const, identifierMatches, reason };
    });
    return { ...base, isSafe: false, warnings: [...exactWarnings, ...base.warnings],
      recommendation: "A validated product barcode matches a Safety Gate alert. Review the affected variant, model and batch before deciding.",
      analysis: { ...base.analysis, candidateAlertsConsidered: candidateAlerts.length } };
  }
  // Vertex rejects complex response schemas containing too many long candidate
  // IDs. Keep the enum (and strict identity validation) but bound each request.
  if (candidateAlerts.length > 4) {
    const chunks: NormalizedAlert[][] = [];
    for (let offset = 0; offset < candidateAlerts.length; offset += 4) chunks.push(candidateAlerts.slice(offset, offset + 4));
    const batches = await mapBounded(chunks, chunkConcurrency, (chunk) => checkProductAgainstAlerts(product, chunk, loadMedia, chunkConcurrency));
    return mergeSafetyResults(batches, candidateAlerts.length);
  }
  const productImageCount = getProductImageUrls(product).length;

  if (candidateAlerts.length === 0) {
    return createNoAlertsResult(productImageCount);
  }

  const pairInstallation = await capturePairCacheInstallation(db, product);
  const cachedResult = await readCachedMatchResult(product, candidateAlerts);
  if (cachedResult) {
    await writePairMatchResults(db, product, candidateAlerts, cachedResult, pairInstallation);
    return cachedResult;
  }

  const pairHits = await readPairMatchResults(db, product, candidateAlerts, pairInstallation);
  if (pairHits.length) {
    console.info("Using stored Safety Gate pair results", { pairs: pairHits.length });
    const completed = new Set(pairHits.map(hit => hit.alertId));
    const missing = candidateAlerts.filter(alert => !completed.has(alert.id));
    const results = pairHits.map(hit => hit.result);
    if (missing.length) results.push(await checkProductAgainstAlerts(product, missing, loadMedia, chunkConcurrency));
    return mergeSafetyResults(results, candidateAlerts.length);
  }

  const result = await analyzeProductMatches(product, candidateAlerts, pairInstallation, loadMedia);
  if (result.analysis.photoCoverage === "partial") return result;
  await writeCachedMatchResult(product, candidateAlerts, result);
  await writePairMatchResults(db, product, candidateAlerts, result, pairInstallation);
  return result;
}

export const checkProductSafety = functionsAi.defineFlow(
  {
    name: "checkProductSafety",
    inputSchema: ProductInputSchema,
    outputSchema: SafetyCheckResultSchema,
  },
  async (product) => {

    return withProductSafetyCoverage(db, product, async () => {
      const candidateAlerts = await retrieveAlertsWithRag(product);
      return checkProductAgainstAlerts(product, candidateAlerts);
    }, async (publicResult) => {
      // Storefront JSON often omits barcodes. Its full similarity result can be
      // reused while Admin-only GTIN evidence is checked independently.
      const exactAlerts = await retrieveAlertsByGtins(product);
      if (!exactAlerts.length) return publicResult;
      const exactResult = await checkProductAgainstAlerts(product, exactAlerts);
      const result = mergeSafetyResults([publicResult, exactResult],
        publicResult.analysis.candidateAlertsConsidered + exactAlerts.length);
      result.warnings.sort((a, b) => Number(b.matchBasis === "gtin") - Number(a.matchBasis === "gtin"));
      return result;
    });
  },
);

console.log("Product safety checker flow defined successfully!");
