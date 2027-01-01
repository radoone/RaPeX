import { LocalDateTime, useHydrated } from "../components/LocalDateTime";
import chargerBox from "../11234327.jpg";
import ambulanceToy from "../10113092.jpg";
import charger from "../11234326.jpg";
import alpaca from "../10975630.jpg";
import ambulance from "../10113091.jpg";
import { interfaceLanguageFromCookie, normalizeInterfaceLanguage, preferredInterfaceLanguage } from "../services/interface-language";
import { Suspense, useEffect, useRef, useState } from "react";
import { randomUUID } from "node:crypto";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import {
  Await,
  Link,
  useFetcher,
  useLoaderData,
  useRevalidator,
  useRouteError,
} from "react-router";
import { data as json } from "react-router";
import { Trans, useTranslation } from "react-i18next";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { formatRouteErrorMessage, renderShopifyBoundaryError } from "../utils/shopify-boundary";
import db, { safetySettingFromSnapshot, type SafetySettingRecord } from "../merchant-db.server";
import { firestore } from "../firestore.server";
import { auditEstimateLabel, estimateAuditSeconds } from "../utils/audit-estimate";
import { AlertBadge } from "../components/AlertBadge";
import { compareReviewPriority } from "../services/review-priority";
import { isWaitingForSupplier, parseEvidence } from "../services/review-evidence";
import {
  getBillingStatus,
  requireActiveBilling,
} from "../services/billing.server";
import { displayShopifyPlan } from "../services/partner-entitlement";
import {
  runMerchantDeltaMonitoring,
  startMerchantCatalogAudit,
} from "../services/safety-gate-checker.server";
import { catalogCheckStates } from "../services/catalog-state";
import { monitoringState } from "../services/monitoring-state";
import { monitoringTimeZone, plannedMonitoringAt } from "../services/monitoring-schedule";
import { MonitoringProgress } from "../components/MonitoringProgress";
import { NextMonitoringCheck } from "../components/MonitoringStatus";
import { getMonitoringActivity, getRecentMonitoringRuns, recordManualMonitoringRun } from "../services/monitoring-runs.server";
import { recentlyCheckedProductCount, toIsoString } from "../services/monitoring-runs";
import { mirrorOfflineSessionForCatalogAudit } from "../services/catalog-audit-session.server";
import { getShopifyNotificationEmail } from "../services/shopify-notification-email.server";
import { getCachedCatalogProducts } from "../services/catalog-products-cache.server";

type BulkCheckResults = {
  processed: number;
  checked: number;
  skipped: number;
  alertsCreated: number;
  errors: number;
  totalProducts: number;
  products: Array<{
    id: string;
    title: string;
    status: "checked" | "skipped" | "error" | "alert_created";
    message?: string;
  }>;
};

type ActionResponse = {
  success: boolean;
  message?: string;
  error?: string;
  results?: BulkCheckResults;
  progress?: {
    current: number;
    total: number;
    status: string;
  };
};

type CatalogAuditProgress = {
  phaseElapsed: number | null;
  phase: "import" | "monitor" | null;
  runStatus: string | null;
  status: string | null;
  productsFetched: number;
  productsImported: number;
  productsScanned: number;
  alertsScanned: number;
  failureCode: string | null;
};

const pendingPreviewLimit = 8;
const reviewPreviewLimit = 3;

type DashboardContext = Awaited<ReturnType<typeof authenticate.admin>>;
type DashboardChecks = Promise<Parameters<typeof catalogCheckStates>[1]>;

export const headers = (headersArgs: any) => {
  return boundary.headers(headersArgs);
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const context = await authenticate.admin(request);
  const shopifyLocale =
    interfaceLanguageFromCookie(request.headers.get("Cookie")) ||
    normalizeInterfaceLanguage(new URL(request.url).searchParams.get("locale"));
  const merchant = firestore.collection("merchants").doc(encodeURIComponent(context.session.shop)).get();
  const summary = loadOverviewSummary(context.session.shop, merchant);
  const billingStatus = getBillingStatus(context.billing, context.session.shop, context.admin);
  let checkedProducts: DashboardChecks | undefined;
  const loadCheckedProducts = () => checkedProducts ??= db.safetyCheck.findMany({
    where: { shop: context.session.shop },
    orderBy: { checkedAt: "desc" },
    select: { productId: true, checkedAt: true, sourceUpdatedAt: true },
  });
  const catalog = loadOverviewCatalog(context.session.shop, context.admin, loadCheckedProducts());

  return {
    shopifyLocale,
    summary,
    access: Promise.all([
      billingStatus,
      summary.then(({ settings }) => initializeOverviewSettings(context, settings)),
    ]).then(([resolvedBillingStatus, initializedSettings]) => ({
      billingStatus: resolvedBillingStatus,
      settings: initializedSettings,
    })),
    catalog,
    history: summary.then(data => loadOverviewHistory(context.session.shop, merchant, loadCheckedProducts(), data)),
    reviewProducts: summary.then(({ reviewPreview }) => loadOverviewReviewProducts(context.admin, reviewPreview)),
  };
};

async function loadOverviewSummary(
  shop: string,
  merchant: Promise<FirebaseFirestore.DocumentSnapshot>,
) {
  const [recentAlerts, monitorStateSnapshot, recentMonitoringRuns] = await Promise.all([
    db.safetyAlert.findMany({
      where: { shop, status: "active" },
      select: { id: true, productId: true, productTitle: true, status: true, reviewState: true,
        resolutionType: true, riskLevel: true, createdAt: true, checkResult: true },
    }),
    merchant,
    getRecentMonitoringRuns(shop).catch(error => {
      console.error("Could not load recent Safety Gate monitoring runs", { shop, error });
      return [];
    }),
  ]);
  const settings = safetySettingFromSnapshot(shop, monitorStateSnapshot);
  const pendingReview = recentAlerts.filter(alert => !isWaitingForSupplier(alert));
  pendingReview.sort(compareReviewPriority);
  const monitorState = monitorStateSnapshot.data();
  const observedAt = Date.now();
  const lastAuditAt = toIsoString(monitorState?.initialScanCompletedAt);
  const hasMonitoringBaseline = Boolean(toIsoString(monitorState?.monitoringBaselineAt));
  const lastSavedRun = recentMonitoringRuns.find(run =>
    run.status === "completed" && run.hasMore !== true && run.updatedAt,
  );
  const lastSavedRunAt = lastSavedRun?.updatedAt ?? null;
  const lastCheckpointAt = monitorState?.lastMonitorStatus === "SUCCESS"
    ? toIsoString(monitorState.lastMonitorRunEnd)
    : null;
  const checkpointIsNewer = lastCheckpointAt && (!lastSavedRunAt || lastCheckpointAt > lastSavedRunAt);
  const lastMonitoringAt = checkpointIsNewer ? lastCheckpointAt : lastSavedRunAt;
  const lastCatalogCheckAt = lastAuditAt && (!lastMonitoringAt || lastAuditAt > lastMonitoringAt)
    ? lastAuditAt : lastMonitoringAt;

  return {
    findingStats: {
      activeAlerts: pendingReview.length,
      waitingForSupplier: recentAlerts.length - pendingReview.length,
    },
    reviewPreview: pendingReview.slice(0, reviewPreviewLimit).map(alert => {
      const evidence = parseEvidence(alert.checkResult);
      return {
        id: String(alert.id),
        productId: String(alert.productId || "").replace("gid://shopify/Product/", ""),
        productTitle: String(alert.productTitle || ""),
        caseNumber: evidence.caseNumber,
        sourceUrl: evidence.url,
        riskLevel: evidence.riskLevel,
        matchBasis: evidence.matchBasis,
      };
    }),
    settings,
    lastMonitorStatus: monitorState?.lastMonitorStatus || null,
    recentMonitoringRuns,
    observedAt,
    lastMonitoringAt,
    lastAuditAt,
    lastCatalogCheckAt,
    hasMonitoringBaseline,
  };
}

async function initializeOverviewSettings({ session, admin }: DashboardContext, storedSettings: SafetySettingRecord | null) {
  let settings = storedSettings;
  const shopifyEmail = !settings?.notificationEmail?.trim() && settings?.notificationEmailSource !== "custom"
    ? await getShopifyNotificationEmail(admin)
    : null;
  if (!settings || settings.emailNotifications === undefined || shopifyEmail) {
    const initialized = await db.safetySetting.upsert({
      where: { shop: session.shop },
      update: {
        ...(settings?.emailNotifications === undefined
          ? { emailNotifications: true, ...(settings?.weeklySummaryEmails === undefined && !settings?.initialScanStatus ? { weeklySummaryEmails: false } : {}) }
          : {}),
        ...(shopifyEmail
          ? {
              notificationEmail: shopifyEmail,
              notificationEmailSource: "shopify" as const,
            }
          : {}),
      },
      create: {
        shop: session.shop,
        onboardingCompleted: false,
        similarityThreshold: 70,
        autoDraftHighRisk: false,
        emailNotifications: true,
        weeklySummaryEmails: false,
        notificationEmail: shopifyEmail,
        notificationEmailSource: "shopify",
      },
    });
    settings = await db.safetySetting.findUnique({ where: { shop: session.shop } }) ?? initialized;
  }

  return settings;
}

async function loadOverviewCatalog(shop: string, admin: DashboardContext["admin"], checkedProducts: DashboardChecks) {
  const [currentCatalogProducts, checkedProductIds] = await Promise.all([
    getCachedCatalogProducts(shop, admin),
    checkedProducts,
  ]);
  const totalProductsCount = currentCatalogProducts.length;
  const productStates = catalogCheckStates(currentCatalogProducts, checkedProductIds);
  const pendingProducts = currentCatalogProducts
    .filter(product => productStates[product.id].state !== "current")
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));

  return {
    totalProducts: totalProductsCount,
    checkedProducts: totalProductsCount - pendingProducts.length,
    uncheckedProducts: pendingProducts.length,
    pendingProductPreview: pendingProducts.slice(0, pendingPreviewLimit).map(({ id, title }) => ({
      id,
      title,
      changed: productStates[id].state === "changed",
    })),
  };
}

async function loadOverviewHistory(
  shop: string,
  merchant: Promise<FirebaseFirestore.DocumentSnapshot>,
  checkedProducts: DashboardChecks,
  { lastAuditAt, lastCatalogCheckAt, observedAt }: Awaited<ReturnType<typeof loadOverviewSummary>>,
) {
  const monitorStateSnapshot = await merchant;
  const auditRunId = monitorStateSnapshot.get("initialScanRunId");
  const auditRunPromise = lastAuditAt && typeof auditRunId === "string" && auditRunId && !auditRunId.includes("/")
    ? monitorStateSnapshot.ref.collection("initial_catalog_runs").doc(auditRunId).get().catch(() => null)
    : null;
  const [monitoringActivity, auditRun, newSourceRecords, checkedProductIds] = await Promise.all([
    getMonitoringActivity(shop, observedAt, lastAuditAt).catch((error) => {
      console.error("Could not load Safety Gate monitoring activity", { shop, error });
      return null;
    }),
    auditRunPromise,
    lastCatalogCheckAt ? firestore.collection("rapex_alerts")
      .where("meta.ingested_at", ">", new Date(lastCatalogCheckAt))
      .where("meta.ingested_at", "<=", new Date(observedAt))
      .count().get()
      .then(snapshot => snapshot.data().count)
      .catch(error => {
        console.warn("Could not count newly imported Safety Gate records", error);
        return null;
      }) : null,
    checkedProducts,
  ]);
  const auditCheckedProducts = auditRun?.get("productsScanned");
  const auditImportedProducts = auditRun?.get("productsImported");
  const firstAudit = auditRun?.get("status") === "completed" &&
    Number.isSafeInteger(auditCheckedProducts) && auditCheckedProducts > 0 &&
    Number.isSafeInteger(auditImportedProducts) && auditCheckedProducts === auditImportedProducts
    ? { checked: auditCheckedProducts as number }
    : null;

  return {
    monitoringActivity,
    newSourceRecords,
    firstAudit,
    recentCheckedProducts: recentlyCheckedProductCount(checkedProductIds, observedAt, lastAuditAt),
  };
}

async function loadOverviewReviewProducts(
  admin: DashboardContext["admin"],
  preview: Awaited<ReturnType<typeof loadOverviewSummary>>["reviewPreview"],
) {
  const previewProductIds = [...new Set(preview.map(alert => alert.productId).filter(id => /^\d+$/.test(id)))];
  const previewProducts = new Map<string, { image: string | null; sku: string | null }>();
  if (previewProductIds.length) {
    try {
      const response = await admin.graphql(
        `#graphql
        query dashboardReviewProducts($ids: [ID!]!) {
          nodes(ids: $ids) {
            ... on Product {
              id
              featuredImage { url }
              variants(first: 2) { nodes { sku } }
            }
          }
        }`,
        { variables: { ids: previewProductIds.map(id => `gid://shopify/Product/${id}`) } },
      );
      const payload = await response.json();
      for (const product of payload.data?.nodes ?? []) {
        if (!product?.id) continue;
        const variants = product.variants?.nodes;
        previewProducts.set(product.id, {
          image: product.featuredImage?.url ?? null,
          sku: variants?.length === 1 ? variants[0]?.sku || null : null,
        });
      }
    } catch (error) {
      console.warn("Could not load dashboard finding products", error);
    }
  }
  return Object.fromEntries(previewProducts);
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { billing, session, admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("action");
  const includeAlreadyChecked =
    formData.get("includeAlreadyChecked") === "true";
  const monitoringModeValue = formData.get("monitoringMode");
  const monitoringMode =
    typeof monitoringModeValue === "string" && monitoringModeValue.trim()
      ? monitoringModeValue.trim()
      : "since-last-check";
  const monitoringDaysValue = formData.get("monitoringDays");
  const monitoringDays =
    typeof monitoringDaysValue === "string" && monitoringDaysValue.trim()
      ? Number(monitoringDaysValue)
      : undefined;

  if (actionType === "importCatalogAndMonitor") {
    const billingRedirect = await requireActiveBilling(billing, session.shop, {
      allowFreeInitialScan: true,
      admin,
    });
    if (billingRedirect) return billingRedirect as never;
    const currentBillingStatus = await getBillingStatus(
      billing,
      session.shop,
      admin,
    );
    const runId = randomUUID();

    const merchantRef = firestore
      .collection("merchants")
      .doc(encodeURIComponent(session.shop));
    const reserved = await firestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(merchantRef);
      const settings = (snapshot.data() || {}) as Record<string, unknown>;
      const previousStartedAt =
        settings.initialScanStartedAt instanceof Date
          ? settings.initialScanStartedAt
          : typeof (
                settings.initialScanStartedAt as
                  { toDate?: unknown } | undefined
              )?.toDate === "function"
            ? (settings.initialScanStartedAt as { toDate: () => Date }).toDate()
            : null;
      const reservationIsLive =
        settings.initialScanStatus === "scanning" &&
        Boolean(
          previousStartedAt &&
          Date.now() - previousStartedAt.getTime() < 30 * 60 * 1000,
        );
      const freeScanAlreadyUsed =
        settings.freeScanUsed === true &&
        !currentBillingStatus.hasActivePayment &&
        !currentBillingStatus.developmentBypass;
      if (reservationIsLive || freeScanAlreadyUsed) return false;
      transaction.set(
        merchantRef,
        {
          shop: session.shop,
          similarityThreshold: Number(settings.similarityThreshold || 70),
          initialScanStatus: "scanning",
          initialScanStartedAt: new Date(),
          initialScanRunId: runId,
          initialScanProductsFetched: 0,
          initialScanProductsImported: 0,
          initialScanProductsScanned: 0,
          initialScanAlertsScanned: 0,
          initialScanFailureCode: null,
          updatedAt: new Date(),
        },
        { merge: true },
      );
      return true;
    });
    if (!reserved) {
      return json(
        {
          success: false,
          error:
            "A catalog check is already running or the free initial scan has already been used.",
        },
        { status: 409 },
      );
    }

    try {
      await mirrorOfflineSessionForCatalogAudit(session.shop);
      await startMerchantCatalogAudit(session.shop, runId);
      return json({ success: true, message: "Catalog safety scan started" });
    } catch (error) {
      console.error("Could not queue initial Safety Gate catalog scan", {
        shop: session.shop,
        error,
      });
      await firestore
        .collection("merchants")
        .doc(encodeURIComponent(session.shop))
        .set(
          {
            initialScanStatus: "failed",
            initialScanFailureCode: "enqueue_failed",
            updatedAt: new Date(),
          },
          { merge: true },
        );
      return json(
        {
          success: false,
          error: "Could not start the catalog check. Please try again.",
        },
        { status: 503 },
      );
    }
  }

  if (actionType === "bulkCheck") {
    const billingRedirect = await requireActiveBilling(billing, session.shop, {
      admin,
    });
    if (billingRedirect) return billingRedirect as never;

    try {
      const merchant = await firestore.collection("merchants").doc(encodeURIComponent(session.shop)).get().catch(error => {
        console.warn("Could not read merchant before recording manual monitoring", error);
        return null;
      });
      const monitoring = await runMerchantDeltaMonitoring(session.shop, {
        forceFullScan: includeAlreadyChecked,
        limit: 300,
        monitoringMode:
          monitoringMode === "weekly" ||
          monitoringMode === "last-days" ||
          monitoringMode === "full-lookback" ||
          monitoringMode === "since-last-check"
            ? monitoringMode
            : "since-last-check",
        days:
          Number.isFinite(monitoringDays) &&
          monitoringDays &&
          monitoringDays > 0
            ? monitoringDays
            : undefined,
      });

      if (merchant?.exists) {
        await recordManualMonitoringRun(merchant, monitoring).catch(error => {
          console.warn("Could not record completed manual monitoring in scan history", error);
        });
      }

      const results: BulkCheckResults = {
        processed: monitoring.productsScanned,
        checked: monitoring.productsScanned,
        skipped: 0,
        alertsCreated: monitoring.alertsCreated,
        errors: 0,
        totalProducts: monitoring.productsScanned,
        products: [],
      };

      return json({
        success: true,
        message: `Monitoring scanned ${monitoring.productsScanned} products against ${monitoring.rapexAlertsScanned} new Safety Gate alerts and created ${monitoring.alertsCreated} alerts`,
        results,
      });
    } catch (error) {
      console.error("Bulk check failed:", error);
      return json(
        {
          success: false,
          error: "Bulk check failed",
        },
        { status: 500 },
      );
    }
  }

  if (actionType === "completeOnboarding") {
    const rawThreshold = Number(formData.get("similarityThreshold"));
    const similarityThreshold = Number.isFinite(rawThreshold)
      ? Math.min(Math.max(Math.round(rawThreshold), 0), 100)
      : 70;
    const onboardingCompleted = formData.get("onboardingCompleted") === "true";
    const autoDraftHighRisk = formData.get("autoDraftHighRisk") === "true";
    try {
      await db.safetySetting.upsert({
        where: { shop: session.shop },
        update: {
          similarityThreshold,
          onboardingCompleted,
          autoDraftHighRisk,
          emailNotifications: true,
        },
        create: {
          shop: session.shop,
          similarityThreshold,
          onboardingCompleted,
          autoDraftHighRisk,
          emailNotifications: true,
        },
      });

      return json({
        success: true,
        message: "Onboarding completed successfully!",
      });
    } catch (error) {
      console.error("Failed to complete onboarding:", error);
      return json(
        { success: false, error: "Failed to complete onboarding" },
        { status: 500 },
      );
    }
  }

  return json({ success: false, error: "Invalid action" }, { status: 400 });
};

export function ErrorBoundary() {
  const error = useRouteError();
  const { t } = useTranslation();

  const handled = renderShopifyBoundaryError(error);
  if (handled) return handled;

  const message = formatRouteErrorMessage(error, t("errors.unknown"));

  return (
    <s-page suppressHydrationWarning heading={t("nav.dashboard")}>

      <div className="admin-stack" style={{ marginTop: "var(--s-space-400)" }}>
        <s-banner tone="critical" heading={t("errors.pageLoadFailed")}>
          <s-text>{message}</s-text>
          <div style={{ marginTop: "var(--s-space-200)" }}>
            <s-button
              onClick={() => window.location.reload()}
              suppressHydrationWarning
            >
              {t("actions.retry")}
            </s-button>
          </div>
        </s-banner>
      </div>
    </s-page>
  );
}

function OverviewLoadingFallback({ shopifyLocale }: { shopifyLocale?: string }) {
  const { t } = useTranslation();
  const shopify = useAppBridge();

  useEffect(() => {
    shopify.loading(true);
    return () => shopify.loading(false);
  }, [shopify]);

  return (
    <>
      <div className="zr-boot-progress" aria-hidden="true" />
      <s-page inlineSize="large" heading={t("redesign.overview", { lng: shopifyLocale })} className="overview-page" suppressHydrationWarning>
        <div className="overview-layout">
          <p className="catalog-overview__purpose" role="status">{t("loadingOverview", { lng: shopifyLocale })}</p>
          <div aria-hidden="true" className="overview-loading">
            <div className="overview-metrics">
              {[0, 1, 2].map(index => (
                <div key={index} className="overview-metric overview-loading__metric">
                  <div className="overview-loading__lines">
                    <span />
                    <span />
                  </div>
                </div>
              ))}
            </div>
            <section className="overview-monitor overview-monitor--loading">
              <div className="overview-loading__lines">
                <span />
                <span />
              </div>
            </section>
            <section className="overview-findings">
              <div className="overview-loading__lines">
                <span />
              </div>
              <div className="overview-loading__rows">
                {[0, 1, 2].map(index => (
                  <div key={index} className="overview-loading__row">
                    <span className="overview-loading__thumb" />
                    <div className="overview-loading__lines">
                      <span />
                      <span />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </s-page>
    </>
  );
}

// The store side is illustrative. The notice details and photos come from Safety Gate.
const auditExamples = [
  { productPhoto: charger, alertPhoto: chargerBox, brand: "IBHDME, TPSTER", model: "J10", ean: "8588588656427", batch: "65642", reference: "SR/02510/26", id: "10118953" },
  { productPhoto: alpaca, alertPhoto: alpaca, brand: "Inkari", model: "300000034088", ean: "8719324614627", batch: "AS#5.23", reference: "SR/03247/25", id: "10095903" },
  { productPhoto: ambulanceToy, alertPhoto: ambulance, brand: "RUIZHONGXING", model: "NO.89-2689B", ean: "5901271463462", batch: "R210421", reference: "A12/00577/24", id: "10012158" },
];

function AuditExamples({ language }: { language: string }) {
  const { t } = useTranslation(undefined, { lng: language });
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    if (paused || hovered || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex(current => (current + 1) % auditExamples.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused, hovered]);
  const example = auditExamples[index];
  return (
    <div className="first-audit-example" onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)} onFocus={() => setPaused(true)}>
      <div className="audit-example-comparison">
        <div className="audit-example-heading">
          <strong>{example.brand} · {example.model}</strong>
          <div className="audit-example-gallery">
            {auditExamples.map((item, i) => (
              <button type="button" key={item.id} aria-pressed={i === index}
                aria-label={item.brand + " " + item.model}
                onClick={() => { setPaused(true); setIndex(i); }}>{i + 1}</button>
            ))}
          </div>
        </div>
        <div className="audit-example-pair">
          {(["yourProduct", "safetyGate"] as const).map(side => (
            <div key={side}>
              <strong>{t(`analysis.reviewLayout.identifiers.${side}`)}</strong>
              <img key={example.id} src={side === "yourProduct" ? example.productPhoto : example.alertPhoto}
                alt={example.brand + " " + example.model} width={148} height={108} />
              <p>EAN <bdi>{example.ean}</bdi></p>
              <p>{t("analysis.reviewLayout.identifiers.model")} · {example.model}</p>
              <p>{t("analysis.reviewLayout.identifiers.batch")} · {side === "yourProduct" ? "?" : example.batch}</p>
            </div>
          ))}
        </div>
        <p>{t("firstAudit.exampleEvidence")}</p>
        <a target="_blank" rel="noopener noreferrer" href={`https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/${example.id}`}>
          EU Safety Gate · {example.reference} ↗
        </a>
      </div>
    </div>
  );
}

export default function Index() {
  const { summary, shopifyLocale, ...sections } = useLoaderData<typeof loader>();
  return (
    <Suspense fallback={<OverviewLoadingFallback shopifyLocale={shopifyLocale} />}>
      <Await resolve={summary}>
        {(data: Awaited<ReturnType<typeof loadOverviewSummary>>) => (
          <Overview data={data} sections={sections} shopifyLocale={shopifyLocale} />
        )}
      </Await>
    </Suspense>
  );
}

// Keep the summary mounted while the independent streams resolve or revalidate.
function useOverviewSection<T>(promise: Promise<T>) {
  const [result, setResult] = useState<{ promise: Promise<T>; value: T | null }>();
  useEffect(() => {
    let current = true;
    void promise.then(
      value => { if (current) setResult({ promise, value }); },
      () => { if (current) setResult({ promise, value: null }); },
    );
    return () => { current = false; };
  }, [promise]);
  return result?.promise === promise ? result.value : undefined;
}

type OverviewSections = Omit<Awaited<ReturnType<typeof loader>>, "summary" | "shopifyLocale">;

function Overview({ data, sections, shopifyLocale }: {
  data: Awaited<ReturnType<typeof loadOverviewSummary>>;
  sections: OverviewSections;
  shopifyLocale?: string;
}) {
  const {
    findingStats,
    reviewPreview,
    lastMonitoringAt,
    lastAuditAt,
    lastCatalogCheckAt,
    hasMonitoringBaseline,
    lastMonitorStatus,
    recentMonitoringRuns,
    observedAt,
  } = data;
  const catalog = useOverviewSection(sections.catalog);
  const history = useOverviewSection(sections.history);
  const access = useOverviewSection(sections.access);
  const reviewProducts = useOverviewSection(sections.reviewProducts);
  const settings = access?.settings ?? data.settings;
  const billingStatus = access?.billingStatus;
  const stats = {
    ...findingStats,
    totalProducts: catalog?.totalProducts ?? 0,
    checkedProducts: catalog?.checkedProducts ?? 0,
    uncheckedProducts: catalog?.uncheckedProducts ?? 0,
  };
  const pendingProductPreview = catalog?.pendingProductPreview ?? [];
  const firstAudit = history?.firstAudit;
  const alertEmailEnabled = Boolean(
    (settings?.immediateAlertEmails ?? settings?.emailNotifications) && settings?.notificationEmail?.trim(),
  );
  const fetcher = useFetcher<ActionResponse>();
  const monitoringFetcher = useFetcher<ActionResponse>();
  const progressFetcher = useFetcher<CatalogAuditProgress>();
  const revalidator = useRevalidator();
  const shopify = useAppBridge();
  const hydrated = useHydrated();
  const language = hydrated ? preferredInterfaceLanguage(shopifyLocale) : shopifyLocale || "en";
  const { t } = useTranslation(undefined, { lng: language });
  const isSubmitting = fetcher.state === "submitting";
  const waitingFindingsHref = "/app/alerts?status=waiting_for_supplier";
  const remainingCatalogHref = "/app/manual-check?coverage=remaining#product-catalogue";
  const latestMonitoringStatus = recentMonitoringRuns[0]?.status === "completed"
    ? lastMonitorStatus
    : recentMonitoringRuns[0]?.status || lastMonitorStatus;
  const automaticStatus = billingStatus
    ? monitoringState(billingStatus, latestMonitoringStatus, observedAt, lastMonitoringAt, lastAuditAt)
    : null;
  const lastCheckWasAudit = Boolean(lastAuditAt && (!lastMonitoringAt || lastAuditAt > lastMonitoringAt));
  const nextAutomaticCheckAt = automaticStatus && plannedMonitoringAt(hasMonitoringBaseline, automaticStatus, observedAt);
  const monitoringNeedsRefresh = access === null || automaticStatus === "unknown" || automaticStatus === "unverified";
  const pricingPlansUrl = automaticStatus === "paused" ? billingStatus?.pricingPlansUrl : null;
  const needsFirstPlan = settings?.freeScanUsed === true && automaticStatus === "paused" && !lastMonitoringAt && !lastAuditAt;
  const emptyCatalog = catalog?.totalProducts === 0;
  const showEmptyCatalogSetup = emptyCatalog && !needsFirstPlan && automaticStatus !== "unverified";
  const number = new Intl.NumberFormat(language);
  const scanDateFormat = new Intl.DateTimeFormat(language, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: monitoringTimeZone,
  });
  const canRetryAudit = Boolean(billingStatus && (
    billingStatus.developmentBypass ||
    (billingStatus.billingVerified && (billingStatus.hasActivePayment || !settings?.freeScanUsed))
  ));
  const automaticChecksExpected = automaticStatus === "enabled" || automaticStatus === "processing" || automaticStatus === "starting";
  const monitoringActionLabel = t(pricingPlansUrl ? "billingRedirect.openPricingPlans" : "settings.title");
  const dashboardState =
    stats.activeAlerts > 0
      ? "review-needed"
      : automaticStatus === "paused" || automaticStatus === "unverified"
        ? "monitoring-problem"
        : !catalog || !automaticStatus
          ? null
          : stats.totalProducts === 0
          ? "empty"
          : stats.uncheckedProducts > 0
            ? "coverage-incomplete"
            : !automaticChecksExpected
              ? "monitoring-problem"
              : stats.waitingForSupplier > 0
                ? "waiting-for-supplier"
                : automaticStatus === "starting" || automaticStatus === "processing"
                  ? "monitoring-pending"
                  : "no-action-needed";
  const summary = dashboardState && {
    "coverage-incomplete": {
      tone: "warning",
      title: t("pendingCoverage.title", { count: stats.uncheckedProducts }),
      description: null,
      actionHref: "#pending-catalog-products",
      actionLabel: t("pendingCoverage.pendingTab"),
    },
    "monitoring-pending": {
      tone: "info",
      title: t(`catalogOverview.monitoring.${automaticStatus}`),
      description: null,
      actionHref: null,
      actionLabel: "",
    },
    "review-needed": {
      tone: "critical",
      title: t("dashboard.admin.status.reviewNeeded.title", { count: stats.activeAlerts }),
      description: null,
      actionHref: null,
      actionLabel: t("alerts.title"),
    },
    "monitoring-problem": null,
    "waiting-for-supplier": {
      tone: "warning",
      title: `${t("workspace.waiting")} (${number.format(stats.waitingForSupplier)})`,
      description: null,
      actionHref: waitingFindingsHref,
      actionLabel: t("alerts.title"),
    },
    "no-action-needed": {
      tone: "success",
      title: t("dashboard.admin.status.noActionNeeded.title"),
      description: t("catalogOverview.noActionHelp"),
      actionHref: null,
      actionLabel: "",
    },
    empty: {
      tone: "info",
      title: t("dashboard.admin.status.noActionNeeded.emptyCatalogTitle"),
      description: t("dashboard.admin.status.noActionNeeded.emptyCatalogDescription"),
      actionHref: "shopify:admin/products",
      actionLabel: t("pendingCoverage.viewAll"),
    },
  }[dashboardState];
  const hasAutoStartedScan = useRef(false);
  const refreshedAfterAudit = useRef(false);
  const [retryRequested, setRetryRequested] = useState(false);
  const [planRequiredNotice, setPlanRequiredNotice] = useState(false);
  const loadAuditProgress = progressFetcher.load;
  const startsFirstAudit = stats.totalProducts > 0 && canRetryAudit &&
    !hasMonitoringBaseline && !settings?.initialScanStatus && !fetcher.data;
  useEffect(() => {
    // Start first-run protection without asking the merchant to discover a
    // secondary dashboard action. Paid stores may retry an interrupted first
    // import; free stores retain their one-scan billing limit.
    const completedWithoutChecks =
      settings?.initialScanStatus === "completed" &&
      stats.totalProducts > 0 &&
      stats.checkedProducts === 0;
    const shouldRetryEmptyAudit =
      stats.totalProducts > 0 &&
      stats.uncheckedProducts > 0 &&
      canRetryAudit && completedWithoutChecks;
    if (
      (startsFirstAudit || shouldRetryEmptyAudit) &&
      !hasAutoStartedScan.current &&
      fetcher.state === "idle" &&
      !fetcher.data
    ) {
      hasAutoStartedScan.current = true;
      fetcher.submit({ action: "importCatalogAndMonitor" }, { method: "POST" });
    }
  }, [
    canRetryAudit,
    startsFirstAudit,
    settings?.initialScanStatus,
    stats.totalProducts,
    stats.checkedProducts,
    stats.uncheckedProducts,
    fetcher,
  ]);

  useEffect(() => {
    const observedStatus = progressFetcher.data?.status;
    if (observedStatus === "completed" || (observedStatus === "failed" && !retryRequested)) return;
    const shouldPoll =
      observedStatus === "scanning" ||
      (retryRequested && fetcher.data?.success) ||
      (!observedStatus &&
        (settings?.initialScanStatus === "scanning" || fetcher.data?.success));
    if (!shouldPoll) return;
    loadAuditProgress("/api/catalog-audit-status");
    const timer = window.setInterval(
      () => loadAuditProgress("/api/catalog-audit-status"),
      7000,
    );
    return () => window.clearInterval(timer);
  }, [
    settings?.initialScanStatus,
    progressFetcher.data?.status,
    fetcher.data?.success,
    retryRequested,
    loadAuditProgress,
  ]);

  const observedScanStatus = progressFetcher.data?.status || settings?.initialScanStatus;
  const scanStatus = retryRequested && fetcher.data?.success && observedScanStatus !== "completed"
    ? "scanning"
    : observedScanStatus;
  useEffect(() => {
    if (retryRequested && (progressFetcher.data?.status === "scanning" || progressFetcher.data?.status === "completed" || (fetcher.state === "idle" && fetcher.data && !fetcher.data.success))) {
      setRetryRequested(false);
    }
  }, [retryRequested, progressFetcher.data?.status, fetcher.state, fetcher.data]);
  useEffect(() => {
    if (scanStatus !== "completed") {
      refreshedAfterAudit.current = false;
      return;
    }
    if (
      !refreshedAfterAudit.current &&
      settings?.initialScanStatus === "scanning"
    ) {
      refreshedAfterAudit.current = true;
      revalidator.revalidate();
    }
  }, [scanStatus, settings?.initialScanStatus, revalidator]);

  const isScanning =
    startsFirstAudit || isSubmitting || fetcher.state !== "idle" || scanStatus === "scanning";

  useEffect(() => {
    if (fetcher.data) {
      if (fetcher.data.success && fetcher.data.message) {
        shopify.toast.show(fetcher.data.message);
      } else if (!fetcher.data.success && fetcher.data.error) {
        shopify.toast.show(fetcher.data.error, { isError: true });
      }
    }
  }, [fetcher.data, shopify]);

  useEffect(() => {
    const result = monitoringFetcher.data;
    if (monitoringFetcher.state !== "idle" || !result) return;
    if (result.success && result.message) shopify.toast.show(result.message);
    if (!result.success) shopify.toast.show(t("errors.apiError"), { isError: true });
  }, [monitoringFetcher.data, monitoringFetcher.state, shopify, t]);

  const auditProgress = progressFetcher.data;
  const auditIsChecking = auditProgress?.phase === "monitor";
  const auditImported = auditProgress?.productsImported ?? 0;
  const auditTotal = auditIsChecking ? auditImported : Math.max(auditImported, stats.totalProducts);
  const auditChecked = Math.min(auditProgress?.productsScanned || 0, auditTotal);
  const completedFirstAudit = scanStatus === "completed" ? firstAudit : null;
  const showFirstAuditResult = Boolean(completedFirstAudit && lastCheckWasAudit);
  const firstAuditIsSummary = showFirstAuditResult &&
    dashboardState === "no-action-needed";

  const purpose = (
    <p className="catalog-overview__purpose">
      <Trans
        t={t}
        i18nKey="catalogOverview.purpose"
        components={{
          portalLink: <a
            href="https://ec.europa.eu/safety-gate-alerts/screen/home"
            target="_blank"
            rel="noopener noreferrer"
          />,
        }}
      />
    </p>
  );

  const monitorStatusText = t(`catalogOverview.monitoring.${automaticStatus}`);
  const monitoringActive = automaticStatus === "enabled";
  const firstMonitoringOffer = automaticStatus === "paused" && Boolean(lastAuditAt) && !lastMonitoringAt;
  const neutralMonitor = automaticChecksExpected || firstMonitoringOffer;
  const verifiedPlanName =
    billingStatus &&
    billingStatus.billingVerified &&
    billingStatus.hasActivePayment &&
    !billingStatus.developmentBypass
      ? displayShopifyPlan(billingStatus.planHandle) || t("settingsOverview.activePlan")
      : null;
  const mayCheckManually = Boolean(billingStatus && (
    (billingStatus.hasActivePayment && billingStatus.billingVerified) ||
    billingStatus.developmentBypass
  ));
  const runCheckAvailable = hasMonitoringBaseline && !emptyCatalog;

  const nextReviewHref = reviewPreview[0]
    ? `/app/alerts?status=active&open=${encodeURIComponent(reviewPreview[0].id)}`
    : null;
  const runDeltaDisabled = isScanning || automaticStatus === "processing" || monitoringFetcher.state !== "idle";
  const runDeltaLoading = monitoringFetcher.state !== "idle";
  const handleRunDeltaClick = () => {
    if (!mayCheckManually) {
      setPlanRequiredNotice(true);
      shopify.toast.show(
        billingStatus && !billingStatus.billingVerified
          ? t("billing.verificationError")
          : t("pendingCoverage.status.planRequired"),
        { isError: true },
      );
      return;
    }
    setPlanRequiredNotice(false);
    monitoringFetcher.submit({ action: "bulkCheck", monitoringMode: "since-last-check" }, { method: "POST" });
  };
  const runDeltaButton = (slot: "primary-action" | "secondary-actions", variant: "primary" | "secondary") => (
    <s-button
      slot={slot}
      variant={variant}
      icon="play"
      disabled={runDeltaDisabled}
      loading={runDeltaLoading}
      onClick={handleRunDeltaClick}
    >
      {t("redesign.runDelta")}
    </s-button>
  );

  const monitorMetaLine = (verifiedPlanName || nextAutomaticCheckAt) ? (
    <p>
      {verifiedPlanName && (
        <>
          <strong>{verifiedPlanName}</strong>
          {nextAutomaticCheckAt ? " · " : null}
        </>
      )}
      {nextAutomaticCheckAt && <NextMonitoringCheck value={nextAutomaticCheckAt} />}
    </p>
  ) : null;

  const firstAuditResult = completedFirstAudit && (
    <s-banner tone="success" heading={t("catalogOverview.firstResultTitle")}>
      <s-stack direction="inline" gap="small" alignItems="center" wrap>
        <s-text>
          {t("dashboard.liveScan.checkingLabel")} · <strong>{t("catalogOverview.coverage", {
            checked: number.format(completedFirstAudit.checked), total: number.format(completedFirstAudit.checked),
          })}</strong>
        </s-text>
        <s-link href="/app/manual-check#product-catalogue">{t("nav.catalogCoverage")}</s-link>
      </s-stack>
    </s-banner>
  );

  if (isScanning || (needsFirstPlan && scanStatus !== "failed") || (showEmptyCatalogSetup && !hasMonitoringBaseline && scanStatus !== "failed")) {
    const checkedLabel = t(auditIsChecking
      ? "dashboard.liveScan.checkingLabel"
      : "dashboard.liveScan.importingLabel");
    const phaseCount = auditIsChecking ? auditChecked : auditImported;
    // The first page may take a while. Keep the count honest while work is in flight.
    const estimate = estimateAuditSeconds(
      auditProgress?.phase ?? null, auditTotal, phaseCount,
      auditProgress?.phaseElapsed ?? null, auditProgress?.runStatus === "retrying",
    );
    const measurable = phaseCount > 0 && auditTotal > 0;
    const checkedCount = t("catalogOverview.coverage", {
      checked: number.format(phaseCount), total: number.format(auditTotal),
    });
    return (
      <s-page inlineSize="base" heading={t("redesign.overview")}>
        <s-stack gap="base">
          {isScanning ? (
            <s-section heading={t("catalogOverview.auditTitle")}>
              <s-stack gap="small">
                <div role="status" className="live-scan-progress-heading">
                  <span>{auditIsChecking ? "2/2" : "1/2"} · {checkedLabel}</span>
                  {auditTotal > 0 && <strong>{checkedCount}</strong>}
                </div>
                <div className="live-scan-progress-bar" role="progressbar"
                  aria-label={checkedLabel} aria-valuemin={0}
                  aria-valuemax={auditTotal || undefined}
                  aria-valuenow={measurable ? phaseCount : undefined}
                  aria-valuetext={auditTotal > 0 ? checkedCount : undefined}>
                  <span style={{ width: measurable ? `${100 * phaseCount / auditTotal}%` : "0%" }} />
                </div>
                {estimate && <s-text>{auditEstimateLabel(language, estimate)}</s-text>}
                <s-text color="subdued">{auditIsChecking
                  ? t("dashboard.liveScan.checkingNote")
                  : t("firstAudit.waitForImport")}</s-text>
                {settings?.notificationEmail && !settings.freeScanUsed && settings.emailNotifications !== false && (
                  <s-text>{t("firstAudit.notify")}</s-text>
                )}
                {auditProgress?.runStatus === "retrying" && (
                  <s-banner tone="warning" heading={t("dashboard.liveScan.retryingHeading")}>
                    {t("dashboard.liveScan.retrying")}
                  </s-banner>
                )}
              </s-stack>
            </s-section>
          ) : (
            <s-section heading={needsFirstPlan
              ? t("billingRedirect.openPricingPlans")
              : t("dashboard.admin.status.noActionNeeded.emptyCatalogTitle")}>
              <s-stack gap="base">
                {purpose}
                {!needsFirstPlan && <s-text>{t("dashboard.admin.status.noActionNeeded.emptyCatalogDescription")}</s-text>}
                <div>
                  {needsFirstPlan ? (
                    <s-button variant="primary" href={pricingPlansUrl || "/app/settings#subscription"}
                      target={pricingPlansUrl ? "_top" : undefined}>{monitoringActionLabel}</s-button>
                  ) : (
                    <s-button variant="primary" href="shopify:admin/products">{t("firstAudit.addProduct")}</s-button>
                  )}
                </div>
              </s-stack>
            </s-section>
          )}
          <s-section heading={t("firstAudit.exampleTitle")}>
            <AuditExamples language={language} />
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  return (
    <s-page inlineSize="large" heading={t("redesign.overview")} className="overview-page" suppressHydrationWarning>
      {stats.activeAlerts > 0 && nextReviewHref ? (
        <>
          <s-button slot="primary-action" variant="primary" href={nextReviewHref}>
            {t("catalogOverview.reviewNext")}
          </s-button>
          {access !== undefined && runCheckAvailable && runDeltaButton("secondary-actions", "secondary")}
        </>
      ) : (
        access !== undefined && (runCheckAvailable ? (
          runDeltaButton("secondary-actions", "secondary")
        ) : mayCheckManually && catalog && !emptyCatalog ? (
          <s-button slot="primary-action" variant="primary" icon="search" href="/app/manual-check">
            {t("actions.checkOneProduct")}
          </s-button>
        ) : null)
      )}
      <div className="overview-layout">
        <div className="overview-header__title">
          {purpose}
        </div>
        {planRequiredNotice && !mayCheckManually && (
          <s-banner tone="warning" heading={t("pendingCoverage.status.planRequired")}>
            <s-stack gap="small">
              <s-text>
                {billingStatus && !billingStatus.billingVerified
                  ? t("billing.verificationError")
                  : t("billing.upgradeRequiredDescription")}
              </s-text>
              <div>
                <s-button
                  variant="primary"
                  href={pricingPlansUrl || "/app/settings#subscription"}
                  target={pricingPlansUrl ? "_top" : undefined}
                >
                  {monitoringActionLabel}
                </s-button>
              </div>
            </s-stack>
          </s-banner>
        )}

        <div className="overview-metrics">
          <div className="overview-metric">
            <s-icon type="product" aria-hidden="true" />
            <div>
              {catalog ? (
                <div className="overview-metric-value">{t("catalogOverview.coverage", {
                  checked: number.format(stats.checkedProducts),
                  total: number.format(stats.totalProducts),
                })}</div>
              ) : catalog === null ? (
                <div className="overview-metric-value">—</div>
              ) : (
                <div className="overview-loading__lines" role="status" aria-label={t("loadingOverview")}><span /></div>
              )}
              <div>{t("catalogOverview.currentVersionsChecked")}</div>
              {stats.uncheckedProducts > 0 && (
                <Link className="overview-inline-link" to={remainingCatalogHref}>
                  {t("workspace.viewRemainingProducts", { count: stats.uncheckedProducts })}
                </Link>
              )}
            </div>
          </div>
          {stats.activeAlerts > 0 && nextReviewHref ? (
            <Link className="overview-metric overview-metric--link" to={nextReviewHref}>
              <s-icon type="alert-triangle" tone="warning" aria-hidden="true" />
              <div>
                <div className="overview-metric-value">{number.format(stats.activeAlerts)}</div>
                <div>{t("status.needsReview")}</div>
                <span className="overview-inline-link">{t("catalogOverview.reviewNext")}</span>
              </div>
            </Link>
          ) : (
            <div className="overview-metric">
              <s-icon type="alert-triangle" tone={stats.activeAlerts ? "warning" : "neutral"} aria-hidden="true" />
              <div>
                <div className="overview-metric-value">{number.format(stats.activeAlerts)}</div>
                <div>{t("status.needsReview")}</div>
              </div>
            </div>
          )}
          <div className="overview-metric">
            <s-icon type="calendar" aria-hidden="true" />
            <div>
              <div className="overview-metric-value">
                {lastCatalogCheckAt ? (
                  <LocalDateTime
                    value={lastCatalogCheckAt}
                    locale={language}
                    timeZone={monitoringTimeZone}
                    format={(date) => scanDateFormat.format(date)}
                  />
                ) : "—"}
              </div>
              <div>{t("catalogOverview.lastCheck")}</div>
            </div>
          </div>
        </div>

        {!isScanning && access === undefined && (
          <section className="overview-monitor overview-monitor--loading" role="status" aria-label={t("loadingOverview")}>
            <div className="overview-loading__lines">
              <span />
              <span />
            </div>
          </section>
        )}
        {showFirstAuditResult && firstAuditResult}
        {!isScanning && automaticStatus && !showEmptyCatalogSetup &&
          !(showFirstAuditResult && automaticStatus === "starting") && (
          <section className="overview-monitor" data-status={monitoringActive ? "active" : neutralMonitor ? "pending" : "warning"}>
            <s-icon
              type={monitoringActive ? "check-circle" : firstMonitoringOffer ? "info" : automaticChecksExpected ? "clock" : "alert-circle"}
              tone={monitoringActive ? "success" : neutralMonitor ? "info" : "warning"}
              aria-hidden="true"
            />
            <div className="overview-monitor__copy">
              <h2>{monitoringActive ? t("dashboard.admin.monitoringStatusAllClear") : firstMonitoringOffer ? t("experience.valueTitle") : monitorStatusText}</h2>
              {monitoringActive ? (
                monitorMetaLine
              ) : firstMonitoringOffer ? (
                <p>{t("experience.valueBody")}</p>
              ) : automaticStatus === "processing" ? (
                <>
                  <MonitoringProgress initial={recentMonitoringRuns[0]} language={language} />
                  {verifiedPlanName && <p><strong>{verifiedPlanName}</strong></p>}
                </>
              ) : automaticStatus === "starting" ? (
                <>
                  <p>{t("billing.planActiveDescription")}</p>
                  {monitorMetaLine}
                </>
              ) : (
                <>
                  <p>{t(`catalogOverview.monitoringHelp.${automaticStatus}`, { defaultValue: "" })}</p>
                  {verifiedPlanName && <p><strong>{verifiedPlanName}</strong></p>}
                </>
              )}
            </div>
            <div className="overview-actions">
              {monitoringNeedsRefresh && (
                <s-button variant="secondary" loading={revalidator.state !== "idle"} onClick={() => revalidator.revalidate()}>
                  {t("catalogOverview.refreshStatus")}
                </s-button>
              )}
              {runCheckAvailable && (
                <s-button
                  variant="secondary"
                  icon="play"
                  disabled={runDeltaDisabled}
                  loading={runDeltaLoading}
                  onClick={handleRunDeltaClick}
                >
                  {t("redesign.runDelta")}
                </s-button>
              )}
              {pricingPlansUrl && (lastAuditAt || settings?.freeScanUsed) && <s-button variant="primary" href={pricingPlansUrl} target="_top">{monitoringActionLabel}</s-button>}
              <s-button variant="secondary" href="/app/settings">{t("settings.title")}</s-button>
            </div>
          </section>
        )}
        {!isScanning && (catalog === null || history === null || access === null) && (
          <s-banner tone="warning" heading={t("errors.pageLoadFailed")}>
            <s-button loading={revalidator.state !== "idle"} onClick={() => revalidator.revalidate()}>
              {t("actions.retry")}
            </s-button>
          </s-banner>
        )}
        {!isScanning && (
          <s-section>
            <details className="overview-activity" open={stats.activeAlerts === 0 && Boolean(history?.monitoringActivity)}>
              <summary>{t("catalogOverview.activityTitle")}</summary>
              {history === undefined && (
                <div className="overview-loading__facts" role="status" aria-label={t("loadingOverview")}>
                  {[0, 1, 2].map(index => (
                    <div key={index} className="overview-loading__lines">
                      <span />
                      <span />
                    </div>
                  ))}
                </div>
              )}
              {history && (
                <>
                  <dl className="catalog-overview__facts">
                    <div>
                      <dt>{t("nav.catalogCoverage")}</dt>
                      {stats.totalProducts > 0 && (
                        <dd className="catalog-overview__detail">
                          <s-link href={stats.uncheckedProducts > 0 ? "#pending-catalog-products" : "/app/manual-check?coverage=all#product-catalogue"}>
                            {stats.uncheckedProducts > 0
                              ? `${t("pendingCoverage.pendingTab")} (${number.format(stats.uncheckedProducts)})`
                              : t("nav.catalogCoverage")}
                          </s-link>
                        </dd>
                      )}
                    </div>
                    {lastCatalogCheckAt && (
                      <div>
                        <dt>{t("catalogOverview.recordsSinceCheck")}</dt>
                        <dd>{history.newSourceRecords == null ? "—" : number.format(history.newSourceRecords)}</dd>
                      </div>
                    )}
                    {history.monitoringActivity && (
                      <div>
                        <dt>{t("catalogOverview.activityRuns")}</dt>
                        <dd>{number.format(history.monitoringActivity.completedRuns)}</dd>
                      </div>
                    )}
                    {history.recentCheckedProducts !== null && (
                      <div>
                        <dt>{t("catalogOverview.currentProducts")}</dt>
                        <dd>{number.format(history.recentCheckedProducts)}</dd>
                      </div>
                    )}
                    {history.monitoringActivity && (
                      <div>
                        <dt>{t("catalogOverview.activityRecords")}</dt>
                        <dd>{history.monitoringActivity.recordsConsidered == null ? "—" : number.format(history.monitoringActivity.recordsConsidered)}</dd>
                      </div>
                    )}
                  </dl>
                  {!showFirstAuditResult && firstAuditResult}
                  <div className="overview-activity__links">
                    <s-link href="/app/settings">{t("settingsAdmin.notifications.enabledTitle")}</s-link>
                    <s-badge tone={alertEmailEnabled ? "info" : "neutral"}>{t(alertEmailEnabled ? "settingsOverview.on" : "settingsOverview.off")}</s-badge>
                    {billingStatus?.pricingPlansUrl && <s-link href="/app/settings#subscription">{t("billing.managePlanButton")}</s-link>}
                  </div>
                </>
              )}
            </details>
          </s-section>
        )}

        {!isScanning && dashboardState !== "review-needed" && dashboardState !== "monitoring-pending" && summary && (scanStatus !== "failed" || stats.activeAlerts > 0) &&
          !firstAuditIsSummary && (
          <s-banner tone={summary.tone} heading={summary.title}>
            <s-stack gap="small">
              {summary.description && <s-text>{summary.description}</s-text>}
              {summary.actionHref && (
                <div>
                  <s-button
                    variant="primary"
                    href={summary.actionHref}
                  >
                    {summary.actionLabel}
                  </s-button>
                </div>
              )}
            </s-stack>
          </s-banner>
        )}
        {!isScanning && scanStatus === "failed" && (
          <s-banner tone="warning" heading={t("dashboard.liveScan.failedHeading")}>
            <s-stack gap="small">
              <s-text>{t("dashboard.liveScan.failedDescription")}</s-text>
              <div>
                {canRetryAudit ? (
                  <s-button
                    variant="primary"
                    onClick={() => {
                      setRetryRequested(true);
                      fetcher.submit({ action: "importCatalogAndMonitor" }, { method: "POST" });
                    }}
                  >
                    {t("actions.retry")}
                  </s-button>
                ) : pricingPlansUrl ? (
                  <s-button variant="primary" href={pricingPlansUrl} target="_top">
                    {t("billingRedirect.openPricingPlans")}
                  </s-button>
                ) : monitoringNeedsRefresh && (
                  <s-button variant="secondary" loading={revalidator.state !== "idle"} onClick={() => revalidator.revalidate()}>
                    {t("catalogOverview.refreshStatus")}
                  </s-button>
                )}
              </div>
            </s-stack>
          </s-banner>
        )}
        <section className="overview-findings" aria-labelledby="overview-findings-heading">
          <header className="overview-findings__header">
            <div>
              <h2 id="overview-findings-heading">{t("redesign.potentialMatches")}</h2>
              <p>{t("catalogOverview.reviewHelp")}</p>
            </div>
            <Link className="overview-inline-link" to="/app/alerts?view=all">
              {t("redesign.viewAllMatches")} <s-icon type="arrow-right" size="small" aria-hidden="true" />
            </Link>
          </header>
          {reviewPreview.length > 0 ? (
            <div className="overview-findings__table">
              <s-table accessibilityLabel={t("redesign.potentialMatches")}>
                <s-table-header-row>
                  <s-table-header listSlot="primary">{t("alerts.table.headers.product")}</s-table-header>
                  <s-table-header listSlot="labeled">{t("findingOverview.matchBasis")}</s-table-header>
                  <s-table-header listSlot="labeled">{t("findingOverview.officialRisk")}</s-table-header>
                  <s-table-header listSlot="labeled">{t("redesign.safetyGateReference")}</s-table-header>
                  <s-table-header listSlot="inline">{t("alerts.table.headers.status")}</s-table-header>
                  <s-table-header listSlot="labeled">{t("alerts.table.headers.actions")}</s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {reviewPreview.map(finding => {
                    const href = `/app/alerts?status=active&open=${encodeURIComponent(finding.id)}`;
                    const product = reviewProducts?.[`gid://shopify/Product/${finding.productId}`];
                    return (
                      <s-table-row key={finding.id}>
                        <s-table-cell>
                          <div className="overview-finding-product">
                            {reviewProducts === undefined ? (
                              <span className="overview-loading__thumb" aria-hidden="true" />
                            ) : (
                              <s-thumbnail src={product?.image || undefined} alt="" size="base" />
                            )}
                            <div>
                              <Link to={href}>{finding.productTitle || t("common.unknown")}</Link>
                              {product?.sku && <div className="overview-finding-product__sku">SKU: {product.sku}</div>}
                            </div>
                          </div>
                        </s-table-cell>
                        <s-table-cell>
                          {finding.matchBasis === "gtin" ? <s-badge tone="info">{t("barcodeMatch.label")}</s-badge>
                            : <Link to={href}>{t("analysis.whyThisMatched")}</Link>}
                        </s-table-cell>
                        <s-table-cell><AlertBadge alertLevel={String(finding.riskLevel || "")} showSeverity /></s-table-cell>
                        <s-table-cell>
                          {finding.caseNumber && finding.sourceUrl ? (
                            <a className="overview-inline-link" href={finding.sourceUrl} target="_blank" rel="noreferrer">
                              {finding.caseNumber}<s-icon type="external" size="small" aria-hidden="true" />
                            </a>
                          ) : finding.caseNumber || "—"}
                        </s-table-cell>
                        <s-table-cell><s-badge tone="warning">{t("status.needsReview")}</s-badge></s-table-cell>
                        <s-table-cell><s-button href={href} variant="secondary">{t("redesign.review")}</s-button></s-table-cell>
                      </s-table-row>
                    );
                  })}
                </s-table-body>
              </s-table>
            </div>
          ) : <p className="overview-findings__empty">{t("alerts.table.emptyAllClearTitle")}</p>}
        </section>

        {!isScanning && pendingProductPreview.length > 0 && (
          <div id="pending-catalog-products">
            <s-section heading={t("pendingCoverage.title", { count: stats.uncheckedProducts })}>
              <s-stack gap="small">
                <s-table>
                  <s-table-header-row>
                    <s-table-header listSlot="primary">{t("manualCheck.catalogue.columns.product")}</s-table-header>
                    <s-table-header listSlot="inline">{t("catalogUx.checkStatus")}</s-table-header>
                  </s-table-header-row>
                  <s-table-body>
                    {pendingProductPreview.map(product => (
                      <s-table-row key={product.id}>
                        <s-table-cell><s-link href={`shopify:admin/products/${product.id}`}>{product.title}</s-link></s-table-cell>
                        <s-table-cell>
                          <s-badge tone="warning">
                            {t(product.changed ? "workspace.changed" : "manualCheck.catalogue.status.notChecked")}
                          </s-badge>
                        </s-table-cell>
                      </s-table-row>
                    ))}
                  </s-table-body>
                </s-table>
                <s-link href={remainingCatalogHref}>{t("nav.catalogCoverage")}</s-link>
              </s-stack>
            </s-section>
          </div>
        )}
        {!isScanning ? (
          <footer className="admin-stack">
            <s-stack gap="small">
              <s-stack direction="inline" gap="base" wrap>
                <s-link href="/app/audit-report">{t("workspace.reportTitle")}</s-link>
                {stats.waitingForSupplier > 0 && dashboardState !== "waiting-for-supplier" && (
                  <s-link href={waitingFindingsHref}>
                    {t("workspace.waiting")} ({stats.waitingForSupplier})
                  </s-link>
                )}
              </s-stack>
              <p className="admin-helper">{t("catalogOverview.resultBoundary")}</p>
            </s-stack>
          </footer>
        ) : null}
      </div>
    </s-page>
  );
}
