import { readFileSync } from "node:fs";
import path from "node:path";
import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";
import enCatalog from "../app/locales/complete/en.json";
import { POLARIS_URL } from "../app/polaris";
import { interfaceLanguageFromCookie } from "../app/services/interface-language";
import { formatRouteErrorMessage, renderShopifyBoundaryError } from "../app/utils/shopify-boundary";
import { loader as billingRedirectLoader } from "../app/routes/billing.redirect";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Built for Shopify & UX improvements", () => {
  it("loads Polaris 2 CDN script", () => {
    expect(POLARIS_URL).toBe("https://cdn.shopify.com/shopifycloud/polaris-2.js");
  });

  it("parses supported EU interface language from cookie and rejects invalid values", () => {
    expect(interfaceLanguageFromCookie("foo=bar; zerorecall_lang=sk; baz=1")).toBe("sk");
    expect(interfaceLanguageFromCookie("zerorecall_lang=de")).toBe("de");
    expect(interfaceLanguageFromCookie("zerorecall_lang=xx")).toBeUndefined();
    expect(interfaceLanguageFromCookie(null)).toBeUndefined();
  });

  it("uses info tone for safe state, localized title, and in-Admin navigation in BlockExtension", () => {
    const src = readFileSync(
      path.join(ROOT, "extensions/safety-gate-product-block/src/BlockExtension.jsx"),
      "utf8",
    );
    expect(src).toMatch(/status\.state\s*===\s*["']safe["']\s*\|\|\s*status\.state\s*===\s*["']unchecked["'][\s\S]*?\?\s*["']info["']/);
    expect(src).toContain('heading={translate("name")}');
    expect(src).not.toContain("idToken");
    expect(src).toContain("app:/alerts?open=");
    expect(src).toContain('target={status?.reviewUrl ? "_blank" : undefined}');
    expect(src).toContain("status?.reviewUrl ||");
  });

  it("uses in-Admin app:/ and shopify:admin/charges links in ActionExtension", () => {
    const src = readFileSync(
      path.join(ROOT, "extensions/safety-gate-product-action/src/ActionExtension.jsx"),
      "utf8",
    );
    expect(src).not.toContain("idToken");
    expect(src).toContain("app:/alerts?open=");
    expect(src).toContain('target={result?.reviewUrl ? "_blank" : undefined}');
    expect(src).toContain("result?.reviewUrl ||");
    expect(src).toContain("shopify:admin/charges/safety-gate-monitor-eu/pricing_plans");
    expect(src).toContain('href={pricingHref}>');
  });

  it("ships complete valid locale files for all 9 extension locales across both extensions", () => {
    const locales = ["en.default", "sk", "de", "fr", "es", "it", "nl", "pl", "cs"];
    for (const ext of ["safety-gate-product-block", "safety-gate-product-action"]) {
      const baseKeys = Object.keys(
        JSON.parse(readFileSync(path.join(ROOT, "extensions", ext, "locales/en.default.json"), "utf8")),
      ).sort();
      for (const locale of locales) {
        const parsed = JSON.parse(
          readFileSync(path.join(ROOT, "extensions", ext, "locales", `${locale}.json`), "utf8"),
        ) as Record<string, unknown>;
        expect(Object.keys(parsed).sort(), `${ext}/${locale}.json`).toEqual(baseKeys);
      }
    }
  });

  it("uses shopify:admin/products protocol links in AlertDetailModal", () => {
    const src = readFileSync(path.join(ROOT, "app/components/AlertDetailModal.tsx"), "utf8");
    expect(src).toContain("shopify:admin/products/");
    expect(src).not.toContain("/admin/products/");
  });

  it("pluralizes English singular vs plural UI strings cleanly", async () => {
    const i18n = createInstance();
    await i18n.init({
      lng: "en",
      fallbackLng: false,
      resources: { en: { translation: enCatalog } },
    });
    expect(i18n.t("workspace.viewRemainingProducts", { count: 1 })).toBe("View 1 product needing a check");
    expect(i18n.t("workspace.viewRemainingProducts", { count: 3 })).toBe("View 3 products needing a check");
    expect(i18n.t("workspace.oldest", { count: 1 })).toBe("Open for 1 day");
    expect(i18n.t("workspace.oldest", { count: 5 })).toBe("Open for 5 days");
    expect(i18n.t("workspace.eventCount", { count: 1 })).toBe("1 decision event");
    expect(i18n.t("workspace.eventCount", { count: 2 })).toBe("2 decision events");
    expect(i18n.t("pendingCoverage.title", { count: 1 })).toBe("1 product is waiting for a check");
    expect(i18n.t("pendingCoverage.title", { count: 2 })).toBe("2 products are waiting for a check");
  });

  it("preloads App Bridge cleanly without duplicating script in root head and clones rejected auth responses", () => {
    const rootSrc = readFileSync(path.join(ROOT, "app/root.tsx"), "utf8");
    expect(rootSrc).toContain('<link rel="preload" as="script" href="https://cdn.shopify.com/shopifycloud/app-bridge.js"');
    expect(rootSrc).not.toContain('<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"');

    const serverSrc = readFileSync(path.join(ROOT, "app/shopify.server.ts"), "utf8");
    expect(serverSrc).toContain("error.clone()");
  });

  it("handles minified Shopify bounce ErrorResponses with visible recovery UI instead of [object Object]", () => {
    class MinifiedErrorResponse {
      status = 200;
      statusText = "";
      internal = false;
      data = '<script data-api-key="test" src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>';
    }
    const rendered = renderShopifyBoundaryError(new MinifiedErrorResponse());
    expect(rendered).toBeTruthy();
    expect(formatRouteErrorMessage({ unexpected: true }, "Fallback error")).toBe("Fallback error");
  });

  it("wraps catalog table for horizontal scrolling, declutters alerts TitleBar, and avoids duplicate settings help", () => {
    const manualCheckSrc = readFileSync(path.join(ROOT, "app/routes/app.manual-check.tsx"), "utf8");
    expect(manualCheckSrc).toContain('<div className="audit-report-table-wrap">');
    expect(manualCheckSrc).toContain("export const headers =");

    const alertsSrc = readFileSync(path.join(ROOT, "app/routes/app.alerts.tsx"), "utf8");
    expect(alertsSrc.match(/slot="secondary-actions"/g)).toHaveLength(1);

    const settingsSrc = readFileSync(path.join(ROOT, "app/routes/app.settings.tsx"), "utf8");
    expect(settingsSrc.match(/t\(["']workspace\.balancedHelp["']\)/g)).toBeNull();
    expect(settingsSrc).toContain("export const headers =");

    const indexSrc = readFileSync(path.join(ROOT, "app/routes/app._index.tsx"), "utf8");
    expect(indexSrc).toContain("export const headers =");
  });

  it("keeps shopify.app.toml and shopify.app.safety-gate-monitor-eu.toml identical with 5 declarative webhooks", () => {
    const mainToml = readFileSync(path.join(ROOT, "shopify.app.toml"), "utf8");
    const envToml = readFileSync(path.join(ROOT, "shopify.app.safety-gate-monitor-eu.toml"), "utf8");
    expect(mainToml).toBe(envToml);
    for (const topic of ["products/create", "products/update", "products/delete", "app/uninstalled", "app/scopes_update"]) {
      expect(mainToml).toContain(topic);
    }
  });

  it("places the Safety Gate disclaimer in a muted footer note instead of the green success banner on Overview", () => {
    const src = readFileSync(path.join(ROOT, "app/routes/app._index.tsx"), "utf8");
    expect(src).not.toContain("showScopeNote");
    expect(src).toContain('<p className="admin-helper">{t("catalogOverview.resultBoundary")}</p>');
  });

  it("shows active verified plan confirmation subtly without a duplicate check button or bright green badge on Overview", () => {
    const src = readFileSync(path.join(ROOT, "app/routes/app._index.tsx"), "utf8");
    expect(src).toContain("displayShopifyPlan");
    expect(src).toContain('t("billing.planActiveDescription")');
    expect(src).toContain('automaticStatus === "starting"');
    const monitorSection = src.match(/<section className="overview-monitor"[\s\S]*?<\/section>/)?.[0] || "";
    expect(monitorSection).toBeTruthy();
    expect(monitorSection).not.toContain('<s-badge tone="success">');
    expect(monitorSection).toContain('t("redesign.runDelta")');
    expect(src).toContain("monitorMetaLine");
  });

  it("constrains CSS grid tracks on the decision panel so Polaris web components wrap cleanly", () => {
    const css = readFileSync(path.join(ROOT, "app/styles/theme.css"), "utf8");
    const decisionBlock = css.match(/\.review-modal__decision\s*\{[^}]*\}/)?.[0] || "";
    const finalRowBlock = css.match(/\.review-modal__final-row\s*\{[^}]*\}/)?.[0] || "";
    expect(decisionBlock).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(decisionBlock).toContain("min-width: 0");
    expect(finalRowBlock).toContain("min-width: 0");
  });

  it("ships branded ZeroRecall landing page, scrubbed GDPR webhook logs, and Polaris 2 extension spacing", () => {
    const landingSrc = readFileSync(path.join(ROOT, "app/routes/_index/route.tsx"), "utf8");
    expect(landingSrc).toContain("ZeroRecall");
    expect(landingSrc).not.toContain("[your app]");
    expect(landingSrc).not.toContain("Product feature");

    for (const file of ["app/routes/webhooks.customers.data_request.tsx", "app/routes/webhooks.customers.redact.tsx"]) {
      const src = readFileSync(path.join(ROOT, file), "utf8");
      expect(src).not.toContain("JSON.stringify(payload");
    }

    for (const ext of [
      "extensions/safety-gate-product-block/src/BlockExtension.jsx",
      "extensions/safety-gate-product-action/src/ActionExtension.jsx",
    ]) {
      const src = readFileSync(path.join(ROOT, ext), "utf8");
      expect(src).not.toContain('gap="tight"');
    }
  });

  it("returns 400 on missing or invalid billing redirect targets", async () => {
    await expect(
      billingRedirectLoader({
        request: new Request("https://example.com/billing/redirect"),
        url: new URL("https://example.com/billing/redirect"),
      } as Parameters<typeof billingRedirectLoader>[0]),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      billingRedirectLoader({
        request: new Request("https://example.com/billing/redirect?to=https%3A%2F%2Fevil.example%2F"),
        url: new URL("https://example.com/billing/redirect?to=https%3A%2F%2Fevil.example%2F"),
      } as Parameters<typeof billingRedirectLoader>[0]),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("shows the new-alerts button without an active plan, warns on click, and links needs-review to nextReviewHref", () => {
    const src = readFileSync(path.join(ROOT, "app/routes/app._index.tsx"), "utf8");
    expect(src).toContain("const runCheckAvailable = hasMonitoringBaseline && !emptyCatalog;");
    expect(src).toContain("if (!mayCheckManually)");
    expect(src).toContain("setPlanRequiredNotice(true)");
    expect(src).toContain('t("pendingCoverage.status.planRequired")');
    expect(src).toContain('t("billing.upgradeRequiredDescription")');
    expect(src).toContain('className="overview-metric overview-metric--link" to={nextReviewHref}');
  });
});
