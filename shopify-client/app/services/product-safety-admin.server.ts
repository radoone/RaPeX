import { loadAllProductImages } from "./product-images.server";
import db from "../merchant-db.server";
import { checkCoversCurrentProductVersion } from "./catalog-coverage";
import { isWaitingForSupplier } from "./review-evidence";
import { completeProductBarcodeVariants } from "./shopify-product-barcodes.server";
import type { ProductData } from "./safety-gate-product-data";
import {
  checkProductSafety,
  getSimilarityThresholdForShop,
  type SafetyCheckResult,
  shopifyProductToProductData,
  upsertMerchantProductForMonitoring,
} from "./safety-gate-checker.server";
import { handleAutoDraftAndNotifications } from "./safety-gate-notifications.server";

type AdminGraphqlContext = {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
};

type SafetyAlertRecord = {
  id: string;
  productId: string;
  productTitle: string;
  productHandle?: string;
  shop: string;
  checkResult: string;
  status: string;
  reviewState?: "needs_review" | "waiting_for_supplier" | "resolved" | "dismissed";
  riskLevel: string;
  warningsCount: number;
  createdAt: Date;
  updatedAt: Date;
  dismissedAt?: Date | null;
  dismissedBy?: string | null;
  resolvedAt?: Date | null;
  resolutionType?: string | null;
  notes?: string | null;
};

type SafetyCheckRecord = {
  id: string;
  productId: string;
  productTitle: string;
  shop: string;
  isSafe: boolean;
  checkedAt: Date;
  createdAt: Date;
  sourceUpdatedAt?: string | null;
};

export type ProductSafetyState = "unchecked" | "changed" | "safe" | "unsafe" | "resolved" | "needs-review" | "waiting-for-supplier";

export interface ProductSafetyStatusPayload {
  productId: string;
  state: ProductSafetyState;
  statusMessage: string;
  checkedAt: string | null;
  alertId: string | null;
  alertStatus: string | null;
  alertType: string | null;
  riskLevel: string | null;
  warningsCount: number;
  overallSimilarity: number | null;
  recommendation: string | null;
  resolutionType: string | null;
  topReason: string | null;
}

export interface RunProductSafetyCheckResult {
  alertCreated: boolean;
  alertId: string | null;
  result: SafetyCheckResult;
  status: ProductSafetyStatusPayload;
}

export function productSafetyReviewUrl(shop: string, alertId: string | null, appHandle: string) {
  if (!appHandle || !alertId) return null;
  const store = encodeURIComponent(shop.replace(/\.myshopify\.com$/i, ""));
  const handle = encodeURIComponent(appHandle);
  const url = new URL(`https://admin.shopify.com/store/${store}/apps/${handle}/app/alerts`);
  url.searchParams.set("open", alertId);
  return url.toString();
}

function normalizeProductId(rawProductId: string): string {
  const value = rawProductId.trim();
  if (value.startsWith("gid://shopify/Product/")) {
    return value.replace("gid://shopify/Product/", "");
  }
  return value;
}

function toProductGid(rawProductId: string): string {
  return rawProductId.startsWith("gid://")
    ? rawProductId
    : `gid://shopify/Product/${normalizeProductId(rawProductId)}`;
}

function getRiskLevel(result: SafetyCheckResult): string {
  const firstWarning = result.warnings[0];
  return (
    firstWarning?.alertDetails?.fields?.level ||
    firstWarning?.alertDetails?.fields?.alert_level ||
    firstWarning?.alertDetails?.fields?.risk_level ||
    firstWarning?.riskLevel ||
    "unknown"
  );
}

function getRiskLevelFromResult(result: SafetyCheckResult | null): string | null {
  return result ? getRiskLevel(result) : null;
}

function knownRiskLevel(value?: string | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || ["unknown", "not specified", "n/a"].includes(trimmed.toLowerCase())) {
    return null;
  }
  return trimmed;
}

function parseCheckResult(checkResult: string | null | undefined): SafetyCheckResult | null {
  if (!checkResult) {
    return null;
  }

  try {
    return JSON.parse(checkResult) as SafetyCheckResult;
  } catch {
    return null;
  }
}

function getAlertType(result: SafetyCheckResult | null): string | null {
  const firstWarning = result?.warnings?.[0];
  return (
    firstWarning?.alertType ||
    firstWarning?.alertDetails?.fields?.alert_type ||
    null
  );
}

function getOverallSimilarity(result: SafetyCheckResult | null): number | null {
  if (result?.warnings?.[0]?.matchBasis === "gtin") return null;
  const value = result?.warnings?.[0]?.overallSimilarity;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getTopReason(result: SafetyCheckResult | null): string | null {
  const reason = result?.warnings?.[0]?.reason;
  return typeof reason === "string" && reason.trim() ? reason.trim() : null;
}

function isoOrNull(value: Date | null | undefined): string | null {
  return value instanceof Date ? value.toISOString() : null;
}

function buildStatusPayload(input: {
  productId: string;
  activeAlert: SafetyAlertRecord | null;
  latestAlert: SafetyAlertRecord | null;
  latestCheck: SafetyCheckRecord | null;
  productUpdatedAt?: string;
}): ProductSafetyStatusPayload {
  const { productId, activeAlert, latestAlert, latestCheck } = input;
  const activeResult = parseCheckResult(activeAlert?.checkResult);
  const latestAlertResult = parseCheckResult(latestAlert?.checkResult);

  if (activeAlert) {
    return {
      productId,
      state: isWaitingForSupplier(activeAlert) ? "waiting-for-supplier" : "unsafe",
      statusMessage: "Potential Safety Gate match detected.",
      checkedAt: isoOrNull(latestCheck?.checkedAt) ?? isoOrNull(activeAlert.updatedAt),
      alertId: activeAlert.id,
      alertStatus: activeAlert.status,
      alertType: getAlertType(activeResult),
      riskLevel:
        knownRiskLevel(getRiskLevelFromResult(activeResult)) ||
        knownRiskLevel(activeAlert.riskLevel),
      warningsCount: activeAlert.warningsCount,
      overallSimilarity: getOverallSimilarity(activeResult),
      recommendation: activeResult?.recommendation ?? null,
      resolutionType: activeAlert.resolutionType ?? null,
      topReason: getTopReason(activeResult),
    };
  }

  if (latestCheck && input.productUpdatedAt &&
      !checkCoversCurrentProductVersion(latestCheck, input.productUpdatedAt)) {
    return {
      productId,
      state: "changed",
      statusMessage: "Product changed since its last Safety Gate check.",
      checkedAt: isoOrNull(latestCheck.checkedAt),
      alertId: null,
      alertStatus: null,
      alertType: null,
      riskLevel: null,
      warningsCount: 0,
      overallSimilarity: null,
      recommendation: null,
      resolutionType: null,
      topReason: null,
    };
  }

  if (latestCheck?.isSafe) {
    return {
      productId,
      state: "safe",
      statusMessage: "Last Safety Gate check found no likely match.",
      checkedAt: isoOrNull(latestCheck.checkedAt),
      alertId: null,
      alertStatus: null,
      alertType: null,
      riskLevel: null,
      warningsCount: 0,
      overallSimilarity: null,
      recommendation: null,
      resolutionType: null,
      topReason: null,
    };
  }

  if (latestAlert && latestAlert.status !== "active") {
    return {
      productId,
      state: "resolved",
      statusMessage:
        latestAlert.status === "dismissed"
          ? "Previous Safety Gate alert was dismissed."
          : "Previous Safety Gate alert was resolved.",
      checkedAt: isoOrNull(latestCheck?.checkedAt) ?? isoOrNull(latestAlert.updatedAt),
      alertId: latestAlert.id,
      alertStatus: latestAlert.status,
      alertType: getAlertType(latestAlertResult),
      riskLevel:
        knownRiskLevel(getRiskLevelFromResult(latestAlertResult)) ||
        knownRiskLevel(latestAlert.riskLevel),
      warningsCount: latestAlert.warningsCount,
      overallSimilarity: getOverallSimilarity(latestAlertResult),
      recommendation: latestAlertResult?.recommendation ?? null,
      resolutionType: latestAlert.resolutionType ?? null,
      topReason: getTopReason(latestAlertResult),
    };
  }

  if (latestCheck) {
    return {
      productId,
      state: "needs-review",
      statusMessage: "Last check found a likely match. Review the latest result.",
      checkedAt: isoOrNull(latestCheck.checkedAt),
      alertId: null,
      alertStatus: null,
      alertType: null,
      riskLevel: null,
      warningsCount: 0,
      overallSimilarity: null,
      recommendation: null,
      resolutionType: null,
      topReason: null,
    };
  }

  return {
    productId,
    state: "unchecked",
    statusMessage: "This product has not been checked against Safety Gate yet.",
    checkedAt: null,
    alertId: null,
    alertStatus: null,
    alertType: null,
    riskLevel: null,
    warningsCount: 0,
    overallSimilarity: null,
    recommendation: null,
    resolutionType: null,
    topReason: null,
  };
}

async function fetchLatestSafetyRecords(shop: string, productId: string) {
  const normalizedProductId = normalizeProductId(productId);
  const [activeAlert, latestAlertRows, latestCheckRows] = await Promise.all([
    db.safetyAlert.findFirst({
      where: { shop, productId: normalizedProductId, status: "active" },
      orderBy: { updatedAt: "desc" },
    }),
    db.safetyAlert.findMany({
      where: { shop, productId: normalizedProductId },
      orderBy: { updatedAt: "desc" },
      take: 1,
    }),
    db.safetyCheck.findMany({
      where: { shop, productId: normalizedProductId },
      orderBy: { checkedAt: "desc" },
      take: 1,
    }),
  ]);

  return {
    productId: normalizedProductId,
    activeAlert: (activeAlert as SafetyAlertRecord | null) ?? null,
    latestAlert: (latestAlertRows[0] as SafetyAlertRecord | undefined) ?? null,
    latestCheck: (latestCheckRows[0] as SafetyCheckRecord | undefined) ?? null,
  };
}

export async function getProductSafetyStatus(shop: string, productId: string, productUpdatedAt?: string): Promise<ProductSafetyStatusPayload> {
  const records = await fetchLatestSafetyRecords(shop, productId);
  return buildStatusPayload({ ...records, productUpdatedAt });
}

export async function runProductSafetyCheck(input: {
  shop: string;
  productId: string;
  productTitle: string;
  productHandle?: string;
  productData: ProductData;
  sourceUpdatedAt?: string;
}): Promise<RunProductSafetyCheckResult> {
  const productId = normalizeProductId(input.productId);
  const threshold = await getSimilarityThresholdForShop(input.shop);

  await upsertMerchantProductForMonitoring({
    shop: input.shop,
    productId,
    productTitle: input.productTitle,
    productHandle: input.productHandle,
    product: input.productData,
    sourceUpdatedAt: input.sourceUpdatedAt,
  });

  const safetyResult = await checkProductSafety(input.productData, threshold, {
    shop: input.shop,
    productId,
    sourceUpdatedAt: input.sourceUpdatedAt,
  });

  let alertId: string | null = null;
  let alertCreated = false;

  let reviewResult = safetyResult;
  if (!safetyResult.isSafe && safetyResult.warnings.length > 0) {
    const findings = await db.safetyAlert.recordMatches({
      shop: input.shop, productId, productTitle: input.productTitle,
      productHandle: input.productHandle, sourceUpdatedAt: input.sourceUpdatedAt,
      checkResult: JSON.stringify(safetyResult),
    });
    const selected = findings.find(finding => finding.status === "active") || findings[0];
    alertId = selected?.id || null;
    alertCreated = findings.some(finding => finding.created);
    // The decision modal must show the evidence for the exact finding it changes.
    if (selected) reviewResult = JSON.parse(selected.checkResult) as SafetyCheckResult;
  }
  // A technical recheck never replaces recorded evidence or resolves a merchant decision.

  await db.safetyCheck.create({
    data: {
      productId,
      productTitle: input.productTitle,
      shop: input.shop,
      isSafe: safetyResult.isSafe,
      checkedAt: new Date(safetyResult.checkedAt),
      sourceUpdatedAt: input.sourceUpdatedAt || null,
    },
  });

  // Log manual verification activity
  await db.activityLog.create({
    data: {
      shop: input.shop,
      type: "manual",
      action: safetyResult.warnings.length ? "quarantine" : "check",
      details: `Checked product "${input.productTitle}". Status: ${safetyResult.warnings.length ? "Match Found (" + safetyResult.warnings.length + " warnings)" : safetyResult.isSafe ? "No match" : "Incomplete photo coverage"}`
    }
  });

  if (!safetyResult.isSafe && safetyResult.warnings.length > 0) {
    // Run notification & auto-draft logic asynchronously
    handleAutoDraftAndNotifications(input.shop, productId, safetyResult).catch(err => {
      console.error("Failed handling notifications/quarantine:", err);
    });
  }

  const status = await getProductSafetyStatus(input.shop, productId);

  return {
    alertCreated,
    alertId,
    result: reviewResult,
    status,
  };
}

export async function runProductSafetyCheckForAdminProduct(input: {
  admin: AdminGraphqlContext;
  shop: string;
  productId: string;
}): Promise<RunProductSafetyCheckResult> {
  const productGid = toProductGid(input.productId);
  const response = await input.admin.graphql(
    `#graphql
      query ProductSafetyCheck($id: ID!) {
        product(id: $id) {
          id
          title
          handle
          vendor
          productType
          tags
          description
          descriptionHtml
          featuredImage {
            url
            altText
          }
          images(first: 4) {
            pageInfo { hasNextPage }
            nodes {
              url
              altText
            }
          }
          variants(first: 250) {
            pageInfo { hasNextPage endCursor }
            edges {
              node {
                id
                title
                price
                barcode
                image {
                  url
                }
              }
            }
          }
          updatedAt
        }
      }
    `,
    { variables: { id: productGid } },
  );

  const payload = await response.json();
  const product = payload.data?.product;

  if (payload.errors?.length || !product) {
    throw new Error("Product not found in Shopify Admin API");
  }

  if (product.images?.pageInfo?.hasNextPage) {
    const urls = await loadAllProductImages(input.admin, product.id, product.updatedAt);
    if (!urls) throw new Error("Product images unavailable");
    product.images.nodes = urls.map(url => ({ url }));
  }
  return runProductSafetyCheck({
    shop: input.shop,
    productId: product.id,
    productTitle: product.title,
    productHandle: product.handle || undefined,
    productData: shopifyProductToProductData(await completeProductBarcodeVariants(input.admin, product)),
    sourceUpdatedAt: product.updatedAt || undefined,
  });
}
