export function officialSource(fields: Record<string, any>) {
  const value = fields.caseNumber || fields.alert_number;
  const caseNumber =
    typeof value === "string" &&
    /^(?:[A-Z][A-Z\d]*\/)?\d{3,}\/\d{2,4}$/i.test(value.trim())
      ? value.trim()
      : null;
  let url: string | null = null;
  for (const candidate of [fields.url, fields.rapex_url, fields.reference]) {
    try {
      const parsed = new URL(candidate);
      if (
        parsed.protocol === "https:" &&
        !parsed.username &&
        !parsed.password &&
        !parsed.port &&
        (parsed.hostname === "ec.europa.eu" ||
          parsed.hostname.endsWith(".ec.europa.eu"))
      ) {
        url = parsed.href;
        break;
      }
    } catch {
      /* Missing or non-URL legacy reference. */
    }
  }
  return { caseNumber, url };
}
/** Some historical Safety Gate records contain measures in the danger field. */
export function officialRiskDetails(fields: Record<string, unknown>) {
  const text = (value: unknown) => typeof value === "string"
    ? value.trim().replace(/^null(?:\s+|$)/i, "")
    : "";
  const danger = text(fields.danger) || text(fields.alert_description);
  const measures = text(fields.measures) || text(fields.technical_defect) || text(fields.measures_country);
  const legacyMeasures = danger && (
    danger === measures ||
    /category of measure\(s\)|type of economic operator to whom the measure|^measures (?:ordered|taken)/i.test(danger)
  );
  if (!legacyMeasures) return { danger, measures };

  // For legacy combined risk and legal text, use the paragraph before the legal citation.
  const [riskParagraph, legalParagraph] = text(fields.risk_legal_provision).split(/\r?\n\s*\r?\n/);
  const containsRisk = /\b(?:risk|harm|hazard|may cause|can cause|exposure)\b/i.test(riskParagraph);
  return {
    danger: containsRisk && legalParagraph ? riskParagraph : "",
    measures: danger,
  };
}

export function parseEvidence(checkResult?: string | null) {
  try {
    const parsed = checkResult ? JSON.parse(checkResult) : {};
    const warning = parsed.warnings?.[0] || {};
    const fields = warning.alertDetails?.fields || {};
    return {
      ...officialSource(fields),
      reason: warning.reason || "",
      sourceRisk: fields.danger || fields.alert_description || fields.risk_legal_provision || "",
      riskLevel:
        fields.level ||
        fields.alert_level ||
        fields.risk_level ||
        warning.riskLevel ||
        "",
      matchBasis: warning.matchBasis || "similarity",
      identifierMatches: warning.identifierMatches || [],
      overallSimilarity: warning.matchBasis === "gtin" ? "" : warning.overallSimilarity ?? "",
      alertType:
        warning.alertType || fields.riskType || fields.alert_type || "",
      recommendation: parsed.recommendation || "",
    };
  } catch {
    return {
      caseNumber: null,
      url: null,
      reason: "",
      sourceRisk: "",
      riskLevel: "",
      matchBasis: "similarity",
      identifierMatches: [],
      overallSimilarity: "",
      alertType: "",
      recommendation: "",
    };
  }
}
export function isWaitingForSupplier(record: {
  reviewState?: string;
  resolutionType?: string | null;
  status?: string;
}) {
  return (
    record.status === "active" &&
    (record.reviewState === "waiting_for_supplier" ||
      record.reviewState === "contacted_supplier" ||
      record.resolutionType === "contacted_supplier")
  );
}
export function decisionKey(type?: string | null) {
  const keys: Record<string, string> = {
    verified_safe: "resolveActions.verifiedSafe",
    match_not_confirmed: "workspace.matchNotConfirmed",
    match_confirmed: "matchConfirmed",
    removed_from_sale: "resolveActions.removedFromSale",
    modified_product: "resolveActions.modifiedProduct",
    contacted_supplier: "resolveActions.contactedSupplier",
    false_positive: "resolveActions.falsePositive",
    not_my_product: "resolveActions.notMyProduct",
    other: "resolveActions.other",
  };
  return type && Object.hasOwn(keys, type)
    ? keys[type]
    : "workspace.notRecorded";
}
export function formatActorId(actorId?: string | null, fallback = ""): string {
  if (!actorId) return fallback;
  return actorId.replace(/^(?:offline|online)_/i, "").trim() || fallback;
}

// Older free-form explanations sometimes claimed a photo match for text-only inputs.
// Only extract the comparison clues from the server-generated evidence envelope.
export function photoReviewClues(reason: unknown, compared: boolean): string[] {
  if (!compared || typeof reason !== "string") return [];
  const details = /The model scored similarity between the supplied product and alert photographs at [\d.]+%\. Model-reported details to verify in both photographs: ([^\n]+)\. Verify the actual product identifiers and affected batch against the official notice\.$/.exec(reason)?.[1];
  if (!details) return [];
  const clues = [...new Set(details.split("; ").map(s => s.trim()).filter(Boolean))];
  return clues.length >= 2 ? clues : [];
}

export function distinctLegalProvision(raw: unknown, danger: string) {
  const clean = (s: string) => s.replace(/^(?:(?:null|undefined)\b\s*)+/i, "").trim();
  const provision = typeof raw === "string" ? clean(raw.trim()) : "";
  const risk = clean(danger);
  if (!risk) return provision;
  if (provision.startsWith(risk)) return provision.slice(risk.length).trim();
  return risk.replace(/\s/g, "").includes(provision.replace(/\s/g, "")) ? "" : provision;
}
