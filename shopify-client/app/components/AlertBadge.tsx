import { useTranslation } from "react-i18next";
interface AlertBadgeProps {
  alertLevel?: string;
  alertType?: string;
  riskDescription?: string;
  showSeverity?: boolean;
}

export function cleanSeverityLabel(value?: string | null): string {
  if (!value) return "Safety alert";
  const normalized = value.toLowerCase();
  if (normalized.includes("serious")) return "Serious risk";
  if (normalized.includes("high")) return "High risk";
  if (normalized.includes("medium")) return "Medium risk";
  if (normalized.includes("low")) return "Low risk";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function AlertBadge({
  alertLevel,
  alertType,
  riskDescription,
  showSeverity = false,
}: AlertBadgeProps) {
  const { t } = useTranslation();
  const tone = getAlertTone(alertLevel);

  if (showSeverity) {
    return (
      <s-badge tone={tone} title={riskDescription || undefined}>
        {localizeRisk(alertLevel, t)}
      </s-badge>
    );
  }

  return (
    <s-badge tone={tone} title={riskDescription || undefined}>
      {localizeRisk(alertType || alertLevel, t)}
    </s-badge>
  );
}

export function cleanRiskLabel(value?: string | null): string {
  const cleaned = (value || "Unknown")
    .replace(/\s*\/\s*other\b/gi, "")
    .replace(/\bother risk(?:\s+levels?)?\b/gi, "Other risk")
    .trim();

  return cleaned || "Other risk";
}

function getAlertTone(
  alertLevel?: string,
): "critical" | "warning" | "success" | "info" | undefined {
  if (!alertLevel) return "warning";

  const normalized = alertLevel.toLowerCase();
  if (normalized.includes("serious")) return "critical";
  if (normalized.includes("high") || normalized.includes("other risk"))
    return "warning";
  if (normalized.includes("low")) return "success";
  return "info";
}

function matchRiskLabelKey(normalized: string): string | undefined {
  if (normalized.includes("serious") || normalized === "1") return "serious";
  if (normalized.includes("high") || normalized === "2") return "high";
  if (normalized.includes("medium") || normalized === "3") return "medium";
  if (normalized.includes("low") || normalized === "4") return "low";
  if (normalized.includes("chemical")) return "chemical";
  if (normalized.includes("injur")) return "injuries";
  if (normalized.includes("fire")) return "fire";
  if (normalized.includes("electric")) return "electric";
  if (normalized.includes("burn")) return "burns";
  if (normalized.includes("strangul")) return "strangulation";
  if (normalized.includes("asphyx") || normalized.includes("suffocat")) return "suffocation";
  if (normalized.includes("chok")) return "choking";
  if (normalized.includes("environment")) return "environment";
  if (normalized.includes("sight")) return "sight";
  if (normalized.includes("hearing")) return "hearing";
  if (/\bcuts?\b/.test(normalized)) return "cuts";
  if (normalized.includes("drown")) return "drowning";
  if (normalized.includes("microbiolog")) return "microbiological";
  if (normalized.includes("entrap")) return "entrapment";
  if (normalized.includes("health")) return "health";
  if (normalized.includes("other risk") || normalized === "other") return "otherRisk";
  return undefined;
}

function localizeSingleRisk(
  part: string,
  t: (key: string) => string,
): string {
  const normalized = part.replace(/\s*\/\s*other\b/gi, "").trim().toLowerCase();
  if (!normalized || ["unknown", "not specified", "n/a"].includes(normalized)) {
    return t("workspace.riskLabels.unknown");
  }
  const key = matchRiskLabelKey(normalized);
  return key ? t(`workspace.riskLabels.${key}`) : cleanRiskLabel(part);
}

export function localizeRisk(
  value: string | null | undefined,
  t: (key: string) => string,
): string {
  const trimmed = (value || "").trim();
  if (!trimmed || ["unknown", "not specified", "n/a"].includes(trimmed.toLowerCase())) {
    return t("workspace.riskLabels.unknown");
  }
  if (trimmed.includes(",")) {
    const parts = trimmed.split(",").map(part => part.trim()).filter(Boolean);
    const localized = [...new Set(parts.map(part => localizeSingleRisk(part, t)))];
    return localized.length > 0 ? localized.join(", ") : t("workspace.riskLabels.unknown");
  }
  return localizeSingleRisk(trimmed, t);
}
