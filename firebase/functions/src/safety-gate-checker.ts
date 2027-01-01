import { loadFirstSuccessful, mapBounded, memoizeBounded } from "./matching-work.js";
import { createHash } from "node:crypto";
import { withProductSafetyCoverage } from "./product-safety-coverage.js";
import { capturePairCacheInstallation, readPairMatchResults, writePairMatchResults, mergeSafetyResults } from "./product-pair-cache.js";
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
  limitImageUrls,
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
  createUnavailableAnalysisResult,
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
    shop: product.shop,
    productId: product.productId,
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

  if (input.productImages.length > 0) {
    mediaContent.push({ text: "Product reference images:" });
    input.productImages.forEach((image, index) => {
      mediaContent.push({ text: `Product image ${index + 1}:` });
      mediaContent.push({ media: image });
    });
  }

  if (input.alertImages.length > 0) {
    mediaContent.push({
      text: "Reference Safety Gate alert images (match them to the alert IDs above):",
    });
    for (const image of input.alertImages) {
      mediaContent.push({ text: `Alert ${image.alertId} image:` });
      mediaContent.push({ media: image.media });
    }
  }

  return [
    ...messages,
    {
      role: "user" as const,
      content: mediaContent,
    },
  ];
}

async function buildPromptParts(
  product: ProductInput,
  alerts: NormalizedAlert[],
  loadMedia: (url: string) => Promise<EncodedImage | null> = prepareImageMedia,
): Promise<
  AnalysisPromptInput & {
    analysis: Omit<SafetyCheckAnalysis, "mode" | "candidateAlertsConsidered" | "scoringMode">;
  }
> {
  const productImageUrls = getProductImageUrls(product);
  const productImages = (await loadFirstSuccessful(productImageUrls, AI_CONFIG.maxProductImages, 4, loadMedia))
    .map((result) => result.value);
  const imageCandidates = alerts.flatMap((alert) =>
    limitImageUrls(normalizePictures(alert.fields), 2).map((url) => ({alertId: alert.id, url})),
  );
  const alertImages = (await loadFirstSuccessful(imageCandidates, AI_CONFIG.maxAlertImages, 4, (item) => loadMedia(item.url)))
    .map(({item, value}) => ({alertId: item.alertId, media: value}));

  return {
    comparisonPrompt: "",
    productImages,
    alertImages,
    analysis: {
      productImagesProvided: productImageUrls.length,
      productImagesUsed: productImages.length,
      alertImagesUsed: alertImages.length,
    },
  };
}

async function analyzeProductMatches(product: ProductInput, alerts: NormalizedAlert[], comparisonPrompt: string, loadMedia: (url: string) => Promise<EncodedImage | null>) {
  const outputSchema = createCandidateAnalysisSchema(alerts.map(alert => alert.id));
  const promptInput = await buildPromptParts(product, alerts, loadMedia);
  promptInput.comparisonPrompt = comparisonPrompt;
  const attempts = [
    { model: AI_CONFIG.primaryModel, promptType: "multimodal", label: "3.1-flash-lite multimodal" },
    { model: AI_CONFIG.primaryModel, promptType: "text", label: "3.1-flash-lite text-only" },
    { model: AI_CONFIG.fallbackModel, promptType: "multimodal", label: "3.5-flash-lite multimodal" },
    { model: AI_CONFIG.fallbackModel, promptType: "text", label: "3.5-flash-lite text-only" },
  ] as const;

  return runAnalysisAttempts(attempts, async (attempt, abortSignal) => {
    const input =
      attempt.promptType === "text"
        ? { ...promptInput, productImages: [], alertImages: [] }
        : promptInput;
    const analysis: SafetyCheckAnalysis = {
      mode: input.productImages.length + input.alertImages.length > 0 ? "with-image" : "text-only",
      scoringMode: attempt.promptType !== "text" && input.productImages.length > 0 && input.alertImages.length > 0 ? "image-first" : "text-only",
      productImagesProvided: promptInput.analysis.productImagesProvided,
      productImagesUsed: input.productImages.length,
      alertImagesUsed: input.alertImages.length,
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
    const response = await functionsAi.generate({
      ...renderedPrompt,
      messages: attempt.promptType === "text" ? renderedPrompt.messages : appendMediaMessages(renderedPrompt.messages ?? [], input),
      model: vertexAI.model(attempt.model),
      config: { ...renderedPrompt.config, location: "global" },
      abortSignal,
      output: { format: "json", schema: outputSchema },
    });
    console.info("Safety Gate model usage", {
      shop: product.shop || null,
      model: attempt.model,
      inputTokens: response.usage?.inputTokens ?? null,
      outputTokens: response.usage?.outputTokens ?? null,
      thoughtsTokens: response.usage?.thoughtsTokens ?? null,
      cachedContentTokens: response.usage?.cachedContentTokens ?? null,
    });
    return { response, analysis };
  }, (attempt, error) => {
    const mimeIssue = isUnsupportedMimeError(error);
    console.error(
      `Vertex analysis attempt failed (${attempt.label})${mimeIssue ? " [unsupported mime]" : ""}`,
      { permanentProviderFailure: isPermanentProviderFailure(error), errorType: error instanceof Error ? error.name : "unknown" },
    );
  });
}

export async function checkProductAgainstAlerts(
  product: ProductInput,
  candidateAlerts: NormalizedAlert[],
  loadMedia: (url: string) => Promise<EncodedImage | null> = memoizeBounded(prepareImageMedia),
  chunkConcurrency = 2,
): Promise<SafetyCheckResult> {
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
    const warnings = batches.flatMap((result) => result.warnings);
    return {
      ...batches[0], warnings, isSafe: warnings.length === 0,
      checkedAt: new Date().toISOString(),
      analysis: { ...batches[0].analysis!, candidateAlertsConsidered: candidateAlerts.length,
        comparedImageAlertIds: [...new Set(batches.flatMap(batch => batch.analysis.comparedImageAlertIds || []))] },
    };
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
    console.info("Using stored Safety Gate pair results", { shop: product.shop, productId: product.productId, pairs: pairHits.length });
    const completed = new Set(pairHits.map(hit => hit.alertId));
    const missing = candidateAlerts.filter(alert => !completed.has(alert.id));
    const results = pairHits.map(hit => hit.result);
    if (missing.length) results.push(await checkProductAgainstAlerts(product, missing, loadMedia));
    return mergeSafetyResults(results, candidateAlerts.length);
  }

  const comparisonPrompt = buildComparisonPrompt(product, candidateAlerts);
  const analysisResult = await analyzeProductMatches(product, candidateAlerts, comparisonPrompt, loadMedia);

  if (!analysisResult) {
    return createUnavailableAnalysisResult({
      mode: "text-only",
      scoringMode: "text-only",
      productImagesProvided: productImageCount,
      productImagesUsed: 0,
      alertImagesUsed: 0,
      candidateAlertsConsidered: candidateAlerts.length,
    });
  }

  console.log("Gemini analysis completed", {
    responseLength: analysisResult.response.text?.length ?? 0,
    candidateCount: candidateAlerts.length,
  });
  console.log("Safety check analysis mode:", analysisResult.analysis);
  const matches = parseAnalysisMatches(analysisResult.response);
  const result = buildSafetyCheckResult(matches, candidateAlerts, analysisResult.analysis, product);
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
    console.log("Checking product safety:", product.name);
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
