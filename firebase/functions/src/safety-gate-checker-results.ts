import type {
  MatchResult,
  SafetyCheckResult,
  ProductInput,
} from "./safety-gate-checker.schemas.js";
import type {
  AnalysisMatchCandidate,
  NormalizedAlert,
  SafetyCheckAnalysis,
} from "./safety-gate-checker.types.js";
import { compareExplicitModels, explicitProductModel, sharesExplicitBrand, sharesDistinctiveBrandedName } from "./product-model-identity.js";

type AnalysisResponseShape = {
  output?: unknown;
  text: string;
};

const IMAGE_FIRST_VISUAL_WEIGHT = 0.78;
const IMAGE_FIRST_TEXT_WEIGHT = 0.22;
const TEXT_ONLY_VISUAL_WEIGHT = 0;
const TEXT_ONLY_TEXT_WEIGHT = 1;
const MIN_OVERALL_MATCH_SCORE = 45;

function describeAlertSource(alert: NormalizedAlert): string {
  const distanceLabel =
    typeof alert.distance === "number" ? ` (distance: ${alert.distance.toFixed(4)})` : "";

  return alert.source === "retriever"
    ? `Source: vector retriever${distanceLabel}`
    : "Source: recent time-filtered scan";
}

function sanitizePromptField(value: unknown, maxLength: number): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/<\/?(?:merchant_product|candidate_alerts|system|instruction)[^>]*>/gi, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLength);
}

export function buildComparisonPrompt(product: ProductInput, alerts: NormalizedAlert[]): string {
  const alertsText = alerts
    .map((alert) => {
      const f = alert.fields || {};
      const caseNumber = sanitizePromptField(f.caseNumber || f.alert_number || "Not specified", 150);
      const prodName = sanitizePromptField(f.name || f.product || f.product_name || f.product_description || "Not specified", 400);
      const category = sanitizePromptField(f.category || f.product_category || "Not specified", 200);
      const brand = sanitizePromptField(f.brand || f.product_brand || "Unknown", 200);
      const model = sanitizePromptField(f.type_numberOfModel || f.product_model || f.product_model_type || "Not specified", 250);
      const description = sanitizePromptField(f.description || f.product_description || "Not specified", 1500);
      const batch = sanitizePromptField(f.batchNumber || "Not specified", 500);
      const barcode = sanitizePromptField(f.barcode || f.product_barcode || "Not specified", 300);
      const danger = sanitizePromptField(f.danger || f.alert_description || f.risk_legal_provision || "Not specified", 1000);
      const measures = sanitizePromptField(f.measures || f.technical_defect || f.measures_country || "Not specified", 600);
      const riskType = sanitizePromptField(f.riskType || f.alert_type || "Not specified", 200);
      const level = sanitizePromptField(f.level || f.alert_level || f.risk_level || "Not specified", 100);
      const country = sanitizePromptField(f.notifyingCountry || f.notifying_country || f.alert_country || "Not specified", 100);

      return `Alert ID: ${sanitizePromptField(alert.id, 150)}
Case Number: ${caseNumber}
Product: ${prodName}
Category: ${category}
Brand: ${brand}
Model: ${model}
Description (actual source construction/dimensions): ${description}
Batch / production codes: ${batch}
Source barcode text (not a validated merchant identifier match): ${barcode}
Danger: ${danger}
Measures: ${measures}
Risk Type: ${riskType}
Risk Level: ${level}
Country: ${country}
${describeAlertSource(alert)}`;
    })
    .join("\n\n");

  const safeName = sanitizePromptField(product.name, 300);
  const safeCategory = sanitizePromptField(product.category, 150);
  const safeDescription = sanitizePromptField(product.description, 2500);
  const safeBrand = sanitizePromptField(product.brand || "Not specified", 200);
  const safeModel = sanitizePromptField(explicitProductModel(product) || "Not specified", 200);

  return `<merchant_product>
Name: ${safeName}
Category: ${safeCategory}
Description: ${safeDescription}
Brand: ${safeBrand}
Model: ${safeModel}
</merchant_product>

<candidate_alerts>
${alertsText}
</candidate_alerts>`;
}

function createDefaultAnalysis(candidateAlertsConsidered: number, productImagesProvided = 0): SafetyCheckAnalysis {
  return {
    mode: "text-only",
    scoringMode: "text-only",
    productImagesProvided,
    productImagesUsed: 0,
    alertImagesUsed: 0,
    candidateAlertsConsidered,
  };
}

export function createNoAlertsResult(productImagesProvided = 0): SafetyCheckResult {
  return {
    isSafe: true,
    warnings: [],
    recommendation: "No matching Safety Gate candidates found in the available data.",
    checkedAt: new Date().toISOString(),
    analysis: createDefaultAnalysis(0, productImagesProvided),
  };
}

export function createUnavailableAnalysisResult(
  analysis: SafetyCheckAnalysis,
): SafetyCheckResult {
  throw new Error(`Safety Gate analysis unavailable (${analysis.candidateAlertsConsidered} candidates); retry the check`);
}

function clampScore(value: number | undefined | null): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(Math.max(Math.round(Number(value)), 0), 100);
}

function getTextSimilarity(match: AnalysisMatchCandidate): number {
  return clampScore(match.textSimilarity ?? match.overallSimilarity);
}

function getImageSimilarity(match: AnalysisMatchCandidate): number | undefined {
  if (!Number.isFinite(match.imageSimilarity)) {
    return undefined;
  }

  return clampScore(match.imageSimilarity);
}

function computeOverallSimilarity(
  imageSimilarity: number | undefined,
  textSimilarity: number,
  scoringMode: "image-first" | "text-only",
): number {
  if (scoringMode === "text-only" || imageSimilarity == null) {
    return clampScore(textSimilarity);
  }

  const weighted =
    imageSimilarity * IMAGE_FIRST_VISUAL_WEIGHT + textSimilarity * IMAGE_FIRST_TEXT_WEIGHT;

  if (imageSimilarity >= 90) {
    return clampScore(Math.max(weighted, imageSimilarity - 5));
  }

  if (imageSimilarity >= 80) {
    return clampScore(Math.max(weighted, imageSimilarity - 8));
  }

  if (imageSimilarity >= 70) {
    return clampScore(Math.max(weighted, imageSimilarity - 12));
  }

  if (imageSimilarity <= 25 && textSimilarity >= 70) {
    return clampScore(Math.min(weighted, 55));
  }

  return clampScore(weighted);
}

function getScoreBreakdown(
  scoringMode: "image-first" | "text-only",
): NonNullable<MatchResult["scoreBreakdown"]> {
  if (scoringMode === "text-only") {
    return {
      visualWeight: TEXT_ONLY_VISUAL_WEIGHT,
      textWeight: TEXT_ONLY_TEXT_WEIGHT,
      scoringMode,
    };
  }

  return {
    visualWeight: IMAGE_FIRST_VISUAL_WEIGHT,
    textWeight: IMAGE_FIRST_TEXT_WEIGHT,
    scoringMode,
  };
}

function describeMatchReason(
  modelIdentity: ReturnType<typeof compareExplicitModels>,
  sameBrand: boolean,
  sameBrandedName: boolean,
  imageSimilarity: number | undefined,
  visualDetails: string[],
): string {
  const evidence: string[] = [];
  if (sameBrand && modelIdentity === "equal") {
    evidence.push("The supplied brand and an explicit model identifier match the official alert.");
  } else if (sameBrand && modelIdentity === "variant") {
    evidence.push("The brand matches and the explicit model identifiers share a model family.");
  } else if (sameBrandedName) {
    evidence.push("The supplied brand and distinctive product name match the official alert.");
  }

  if (imageSimilarity !== undefined) {
    evidence.push(`The model scored similarity between the supplied product and alert photographs at ${imageSimilarity}%.`);
    if (visualDetails.length) {
      evidence.push(`Model-reported details to verify in both photographs: ${visualDetails.join("; ")}.`);
    }
  } else {
    evidence.push("This result is based on text only. No comparison of both photographs was used for this alert.");
  }
  evidence.push("Verify the actual product identifiers and affected batch against the official notice.");
  return evidence.join(" ");
}

export function parseAnalysisMatches(
  analysisResponse: AnalysisResponseShape,
): AnalysisMatchCandidate[] {
  let parsed: unknown = analysisResponse.output;
  if (parsed == null) {
    try { parsed = JSON.parse(analysisResponse.text); }
    catch { throw new Error("Invalid Safety Gate model response; retry the check"); }
  }
  if (!Array.isArray(parsed) && parsed && typeof parsed === "object") {
    const values = Object.values(parsed);
    if (!values.length) throw new Error("Invalid empty Safety Gate model object");
    parsed = values;
  }
  if (!Array.isArray(parsed) || parsed.some((value) =>
    !value || typeof value !== "object" ||
    typeof value.alertId !== "string" || !value.alertId.trim() ||
    !Number.isFinite(value.textSimilarity ?? value.overallSimilarity) ||
    (value.imageSimilarity != null && !Number.isFinite(value.imageSimilarity)) ||
    !["same_model", "distinctive_visual", "uncertain"].includes(value.identityAssessment) ||
    typeof value.identityConflict !== "boolean" ||
    !Array.isArray(value.visualEvidence) || value.visualEvidence.length > 3 ||
    value.visualEvidence.some((detail: unknown) => typeof detail !== "string" || !detail.trim() || detail.length > 200))) {
    throw new Error("Invalid Safety Gate match structure; retry the check");
  }
  return parsed as AnalysisMatchCandidate[];
}

function mapRiskLevel(databaseRiskLevel: string): string {
  if (!databaseRiskLevel) return "unknown";

  const normalized = databaseRiskLevel.toLowerCase().trim();
  if (normalized.includes("serious") || normalized === "1") return "serious";
  if (normalized.includes("high") || normalized === "2") return "high";
  if (normalized.includes("medium") || normalized === "3") return "medium";
  if (normalized.includes("low") || normalized === "4") return "low";
  if (["serious", "high", "medium", "low"].includes(normalized)) return normalized;

  return "unknown";
}

function buildAlertDetails(alert?: NormalizedAlert): MatchResult["alertDetails"] {
  if (!alert) {
    return {
      meta: { recordid: "", alert_date: "", ingested_at: "" },
      fields: {
        caseNumber: "",
        alert_number: "",
        brand: "",
        product_brand: "",
        name: "",
        product_name: "",
        category: "",
        product_category: "",
        danger: "",
        alert_description: "",
        measures: "",
        technical_defect: "",
        description: "",
        product_description: "",
        level: "",
        risk_level: "",
        alert_level: "",
        riskType: "",
        alert_type: "",
        risk_legal_provision: "",
        notifyingCountry: "",
        notifying_country: "",
        countryOfOrigin: "",
        product_country: "",
        type_numberOfModel: "",
        product_model: "",
        pictures: [],
        url: "",
        rapex_url: "",
      },
    };
  }

  const f = alert.fields || {};
  const caseNumber = String(f.caseNumber || f.alert_number || "");
  const brand = String(f.brand || f.product_brand || "");
  const name = String(f.name || f.product_name || "");
  const category = String(f.category || f.product_category || "");
  const danger = String(f.danger || f.alert_description || "");
  const measures = String(f.measures || f.technical_defect || f.measures_country || "");
  const description = String(f.description || f.product_description || "");
  const level = String(f.level || f.alert_level || f.risk_level || "");
  const riskType = String(f.riskType || f.alert_type || "");
  const notifyingCountry = String(f.notifyingCountry || f.alert_country || f.notifying_country || "");
  const countryOfOrigin = String(f.countryOfOrigin || f.product_country || f.country_of_origin || "");
  const type_numberOfModel = String(f.type_numberOfModel || f.product_model_type || f.product_model || "");
  const url = String(f.url || f.rapex_url || f.reference || "");
  const pictures = Array.isArray(f.pictures) && f.pictures.length > 0
    ? f.pictures
    : (f.product_image ? [f.product_image] : []);

  return {
    meta: {
      ...alert.meta,
      recordid: String(alert.meta?.recordid || alert.id || ""),
      alert_date: String(alert.meta?.alert_date || ""),
      ingested_at: String(alert.meta?.ingested_at || ""),
    },
    fields: {
      ...f,
      caseNumber,
      alert_number: caseNumber,
      brand,
      product_brand: brand,
      name,
      product_name: name,
      category,
      product_category: category,
      danger,
      alert_description: danger,
      measures,
      technical_defect: measures,
      description,
      product_description: description,
      level,
      alert_level: level,
      risk_level: level,
      riskType,
      alert_type: riskType,
      risk_legal_provision: String(f.risk_legal_provision || danger),
      notifyingCountry,
      notifying_country: notifyingCountry,
      alert_country: notifyingCountry,
      countryOfOrigin,
      country_of_origin: countryOfOrigin,
      product_country: countryOfOrigin,
      type_numberOfModel,
      product_model: type_numberOfModel,
      product_model_type: type_numberOfModel,
      pictures,
      url,
      rapex_url: url,
    },
  };
}

function buildRecommendation(warnings: MatchResult[]): string {
  if (warnings.length === 0) {
    return "Product appears safe based on Safety Gate database analysis. No significant matches found.";
  }

  const highRiskWarnings = warnings.filter(
    (warning) => warning.riskLevel === "serious" || warning.riskLevel === "high",
  );

  if (highRiskWarnings.length > 0) {
    return "⚠️ HIGH RISK: Found serious safety alerts for similar products. Recommend avoiding purchase and consulting authorities.";
  }

  return "⚡ CAUTION: Found alerts for similar products. Review safety concerns before purchase.";
}

function findMatchedAlert(
  alerts: NormalizedAlert[],
  alertId: string | undefined,
): NormalizedAlert | undefined {
  const normalizedAlertId = alertId?.trim();
  if (!normalizedAlertId) {
    return undefined;
  }

  return alerts.find(
    (candidate) =>
      candidate.id === normalizedAlertId ||
      candidate.meta?.recordid === normalizedAlertId,
  );
}

export function buildSafetyCheckResult(
  matches: AnalysisMatchCandidate[],
  alerts: NormalizedAlert[],
  analysis: SafetyCheckAnalysis,
  product?: ProductInput,
): SafetyCheckResult {
  // A visual comparison requires an image from both sides, not merely a source photograph.
  analysis = { ...analysis, scoringMode: analysis.scoringMode === "image-first" && analysis.productImagesUsed > 0 && analysis.alertImagesUsed > 0 ? "image-first" : "text-only" };
  // A model may omit a related submodel. An explicit same-brand model prefix is
  // still unresolved identity evidence, never proof that this product is clear.
  const modelFamilyIds = new Set<string>();
  const decisions = [...matches];
  if (product) for (const alert of alerts) {
    if (matches.some(match => match.alertId === alert.id || match.alertId === alert.meta?.recordid)) continue;
    if (compareExplicitModels(product, alert) !== "variant" || !sharesExplicitBrand(product, alert)) continue;
    modelFamilyIds.add(alert.id);
    decisions.push({ alertId: alert.id, identityAssessment: "uncertain", overallSimilarity: 70, textSimilarity: 70,
      reason: `The explicit brand and model family overlap (${explicitProductModel(product)} / ${alert.fields.type_numberOfModel || alert.fields.product_model_type || alert.fields.product_model}), but the exact submodel and affected production batch are not established. This is an identifier-family review priority, not a measured visual similarity or confirmation that the recalled batch applies.` });
  }
  const warnings = decisions
    .map((match): MatchResult | null => {
      const alert = findMatchedAlert(alerts, match.alertId);
      if (!alert) {
        throw new Error("Safety Gate model referenced an unknown candidate; retry the check");
      }

      if (match.identityConflict === true) return null;
      const modelIdentity = product ? compareExplicitModels(product, alert) : "unknown";
      const comparedPhoto = analysis.scoringMode === "image-first" &&
        analysis.comparedImageAlertIds?.includes(alert.id) === true &&
        Number.isFinite(match.imageSimilarity);
      const visualDetails = [...new Map((match.visualEvidence || [])
        .map(detail => detail.trim())
        .filter(Boolean)
        .map(detail => [detail.toLocaleLowerCase("en"), detail])).values()];
      const distinctivePhoto = comparedPhoto && (match.imageSimilarity ?? 0) >= 90 && visualDetails.length >= 2;
      const sameBrand = product ? sharesExplicitBrand(product, alert) : false;
      const sameBrandedName = product ? sharesDistinctiveBrandedName(product, alert) : false;
      const inferredModelFamily = modelFamilyIds.has(alert.id);
      // Local names and model codes may differ for an identical rebranded product.
      // Their mismatch needs actual distinctive visual evidence, not a generic shape.
      if (modelIdentity === "different" && !distinctivePhoto) return null;
      let identityAssessment = match.identityAssessment || "uncertain";
      if (identityAssessment === "same_model" && product && !(modelIdentity === "equal" && sameBrand)) {
        // A model read only from the photographs is visual evidence, not an
        // independently supplied structured merchant identifier.
        identityAssessment = distinctivePhoto ? "distinctive_visual" : "uncertain";
      }
      if (modelIdentity === "different" && distinctivePhoto) identityAssessment = "distinctive_visual";
      if (modelIdentity === "variant" ||
        (identityAssessment === "distinctive_visual" && !distinctivePhoto)) identityAssessment = "uncertain";

      // Category resemblance, fragments of a barcode, and a model's unsupported
      // uncertainty are not identity evidence. Keep unresolved same-brand
      // model families, specific branded names, and distinctive photo comparisons.
      // Validated GTIN matches are handled independently before this path.
      if (product && identityAssessment === "uncertain" && !distinctivePhoto &&
        !(sameBrand && (modelIdentity === "equal" || modelIdentity === "variant")) &&
        !sameBrandedName) return null;

      const alertDetails = buildAlertDetails(alert);
      const alertType = alertDetails.fields.alert_type;
      const alertLevel = alertDetails.fields.alert_level;
      const riskLegalProvision = alertDetails.fields.risk_legal_provision;
      const scoringMode = comparedPhoto ? "image-first" : "text-only";
      const textSimilarity = getTextSimilarity(match);
      const imageSimilarity = scoringMode === "image-first" ? getImageSimilarity(match) : undefined;
      const overallSimilarity = computeOverallSimilarity(
        imageSimilarity,
        textSimilarity,
        scoringMode,
      );

      const warning: MatchResult = {
        alertId: alert.id,
        matchBasis: inferredModelFamily ? "model_family" : "similarity",
        identityAssessment,
        overallSimilarity,
        imageSimilarity,
        textSimilarity,
        scoreBreakdown: getScoreBreakdown(scoringMode),
        riskLevel: mapRiskLevel(alertDetails.fields.level || alertDetails.fields.risk_level || alertDetails.fields.alert_level || ""),
        alertType: alertDetails.fields.riskType || alertType || alertLevel || "Unknown",
        riskLegalProvision: riskLegalProvision || alertDetails.fields.danger || "",
        reason: inferredModelFamily ? match.reason! :
          (identityAssessment === "uncertain" ? "Identity not confirmed. " : "") +
          describeMatchReason(modelIdentity, sameBrand, sameBrandedName, imageSimilarity, distinctivePhoto ? visualDetails : []),
        alertDetails,
      };
      if (inferredModelFamily) {
        delete warning.imageSimilarity;
        delete warning.textSimilarity;
        delete warning.scoreBreakdown;
      }
      return warning;
    })
    .filter((warning): warning is MatchResult => Boolean(warning))
    .filter((warning) => warning.overallSimilarity >= MIN_OVERALL_MATCH_SCORE);

  return {
    isSafe: warnings.length === 0,
    warnings,
    recommendation: buildRecommendation(warnings),
    checkedAt: new Date().toISOString(),
    analysis,
  };
}
