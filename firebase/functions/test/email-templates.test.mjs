import assert from "node:assert/strict";
import test from "node:test";
import { renderAlertEmail, renderWeeklyEmail, renderVerificationEmail, renderScanReportEmail } from "../lib/email-templates.js";
import { EMAIL_LANGUAGES, emailText } from "../lib/email-localization.js";

const app = "https://admin.shopify.com/store/example/apps/zerorecall/app";
const details = { productTitle: 'Toy <img src=x onerror="alert(1)">', riskLevel: "High", overallSimilarity: null, safetyGateProduct: "Toy & parts", reason: "Compare <model> & batch", safetyGateImage: "javascript:alert(1)" };

test("early review actions and older open findings are prominent in every language", () => {
  for (const language of EMAIL_LANGUAGES) {
    const alert = renderAlertEmail(language, details, "example.myshopify.com", `${app}/alerts?open=a`, app);
    assert.ok(alert.htmlContent.indexOf('class="button"') < alert.htmlContent.indexOf(emailText(language, "your_product")));
    const weekly = renderWeeklyEmail(language, "example.myshopify.com", new Date("2026-10-12"), new Date("2026-10-19"), {
      products: 10, checks: 2, safetyGateRecords: 5, newFindings: 0, openFindings: 2, monitoringComplete: true, lastSuccessfulRun: null,
    }, app, app);
    assert.ok(weekly.htmlContent.includes(emailText(language, "attention_needed")));
    assert.ok(weekly.htmlContent.includes(`${app}/alerts`));
    assert.ok(weekly.htmlContent.indexOf(emailText(language, "open_findings")) < weekly.htmlContent.indexOf(emailText(language, "monitored_products")));
    assert.ok(weekly.textContent.includes(`${app}/alerts`));
  }
});

test("all 24 languages give cautious review guidance instead of unverified model claims", () => {
  assert.equal(EMAIL_LANGUAGES.length, 24);
  for (const language of EMAIL_LANGUAGES) {
    const reason = "UNVERIFIED_MODEL_CLAIM";
    const alert = renderAlertEmail(language, { ...details, reason }, "example.myshopify.com", app, app);
    const weekly = renderWeeklyEmail(language, "example.myshopify.com", new Date("2026-10-12"), new Date("2026-10-19"), {
      products: 100, checks: 24, safetyGateRecords: 6, newFindings: 1, openFindings: 1,
      monitoringComplete: true, lastSuccessfulRun: null,
      findings: [{ ...details, reason, url: app, reviewState: "needs_review", isNew: true }],
    }, app, app);
    const report = renderScanReportEmail(language, "example.myshopify.com", { totalProductsScanned: 1, flaggedProductsCount: 1, matches: [{ productTitle: "Toy", result: { warnings: [{ reason }] } }] });
    for (const message of [alert, weekly, report]) {
      assert.doesNotMatch(message.htmlContent + message.textContent, new RegExp(reason));
      assert.ok(message.textContent.includes(emailText(language, "compare_the_model_brand_and_batch_with_the_official_record_sav")));
    }
    assert.match(weekly.textContent, /100/);
    assert.match(weekly.textContent, /24/);
  }
});

test("alert renders untrusted fields as text and omits unsafe photos and missing scores", () => {
  const content = renderAlertEmail("en", details, "example.myshopify.com", `${app}/alerts?open=a&source=email`, `${app}/settings`);
  assert.doesNotMatch(content.htmlContent, /<img|javascript:/);
  assert.match(content.htmlContent, /&lt;img/);
  assert.match(content.htmlContent, /Toy &amp; parts/);
  assert.match(content.htmlContent, /Not available/);
  assert.match(content.htmlContent, /open=a&amp;source=email/);
  assert.match(content.textContent, /does not confirm/);
  assert.throws(() => renderAlertEmail("en", details, "example.myshopify.com", "javascript:alert(1)", `${app}/settings`), /HTTPS/);
});

test("confirmation preserves single-use token and explains start, expiry and ignored requests in both languages", () => {
  const url = "https://zerorecall.online/index.html?lang=sk#verify=EXAMPLE.token_only_for_preview";
  for (const language of ["sk", "en"]) {
    const content = renderVerificationEmail(language, "example.myshopify.com", url);
    const action = language === "sk" ? "Prejsť na potvrdenie" : "Go to confirmation";
    const startButton = language === "sk" ? "Potvrdiť a spustiť sken" : "Confirm and start scan";
    assert.ok(content.htmlContent.includes(url));
    assert.ok(content.htmlContent.includes(action));
    assert.ok(content.textContent.includes(`${action}: ${url}`));
    assert.ok(content.textContent.includes(startButton));
    assert.match(content.textContent, /30/);
    assert.match(content.textContent, language === "sk" ? /Bez potvrdenia sa sken nespustí/ : /will not start without confirmation/);
    assert.doesNotMatch(content.htmlContent, /Email preferences|Nastavenia e-mailov/);
    assert.match(content.htmlContent, new RegExp(`<html lang="${language}"`));
  }
});

test("report links stay on the requested shop, escapes titles and limits the email to five matches", () => {
  const lead = { totalProductsScanned: 100, flaggedProductsCount: 7, matches: Array.from({ length: 7 }, (_, i) => ({ productTitle: `Product <${i}>`, productUrl: i === 0 ? "https://example.myshopify.com.evil.test/p" : `https://example.myshopify.com/products/${i}`, result: { warnings: [{ alertId: 'internal-id', alertDetails: { fields: { caseNumber: 'A/1 <test>' } } }] } })) };
  const content = renderScanReportEmail("en", "example.myshopify.com", lead);
  assert.doesNotMatch(content.htmlContent, /evil\.test|Product &lt;5&gt;/);
  assert.match(content.htmlContent, /Product &lt;0&gt;/);
  assert.match(content.htmlContent, /https:\/\/example.myshopify.com\/products\/1/);
  assert.match(content.htmlContent, /A\/1 &lt;test&gt;/);
  assert.match(content.textContent, /does not certify/);
  assert.match(content.htmlContent, /up to five products/);
  assert.match(content.textContent, /up to five products/);
});

test("reports provide actual official evidence, omit internal IDs and preserve the selected language", () => {
  const internalId = "d92d5b51-79c4-4b7e-9532-d5db343558fe";
  const record = "https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/EXAMPLE";
  const match = { productTitle: "Toy", productUrl: "https://example.myshopify.com/products/toy", result: { warnings: [{ alertId: internalId, reason: "Compare <model> and batch", alertDetails: { fields: { url: record, caseNumber: "A12/EXAMPLE/26", type_numberOfModel: "Model <1>" } } }] } };
  const content = renderScanReportEmail("sk", "example.myshopify.com", { totalProductsScanned: 10, flaggedProductsCount: 1, matches: [match] });
  assert.ok(content.textContent.includes(record));
  assert.match(content.htmlContent, /A12\/EXAMPLE\/26|Model &lt;1&gt;/);
  assert.doesNotMatch(content.htmlContent + content.textContent, /Compare/);
  assert.ok(content.textContent.includes(emailText("sk", "compare_the_model_brand_and_batch_with_the_official_record_sav")));
  assert.doesNotMatch(content.htmlContent + content.textContent, new RegExp(internalId));
  assert.match(content.htmlContent, /href="https:\/\/zerorecall.online\/\?lang=sk#pricing"/);
  assert.ok(content.textContent.includes("https://zerorecall.online/?lang=sk#pricing"));
  for (const url of ["https://ec.europa.eu.evil.test/record", "javascript:alert(1)", "https://example.com/record"]) {
    const unsafe = structuredClone(match);
    unsafe.result.warnings[0].alertDetails.fields.url = url;
    const message = renderScanReportEmail("en", "example.myshopify.com", { totalProductsScanned: 10, flaggedProductsCount: 1, matches: [unsafe] });
    assert.ok(!message.htmlContent.includes(url));
    assert.ok(!message.textContent.includes(url));
  }
});

test("official risk values are localized and highlighted, including the 'risk' suffix", () => {
  for (const [riskLevel, label] of [["Serious risk", "Závažná"], [" HIGH RISK ", "Vysoká"]]) {
    const content = renderAlertEmail("sk", { ...details, productTitle: "Toy", riskLevel }, "example.myshopify.com", app, app);
    assert.match(content.htmlContent, new RegExp(`color:#93421f[^>]*>${label}`));
    assert.ok(content.textContent.includes(label));
    assert.ok(!content.textContent.includes(riskLevel));
  }
  const unknown = renderAlertEmail("en", { ...details, riskLevel: "constructor" }, "example.myshopify.com", app, app);
  assert.match(unknown.textContent, /Risk level: constructor\n/);
});

test("weekly zero findings never certifies safety and incomplete monitoring takes priority over zero findings", () => {
  const metrics = { products: 100, checks: 24, safetyGateRecords: 6, newFindings: 0, openFindings: 2, monitoringComplete: true, lastSuccessfulRun: new Date("2026-10-19T06:00:00Z") };
  for (const language of ["sk", "en"]) {
    const complete = renderWeeklyEmail(language, "example.myshopify.com", new Date("2026-10-12T06:00:00Z"), new Date("2026-10-19T06:00:00Z"), metrics, app, `${app}/settings`);
    assert.match(complete.textContent, language === "sk" ? /nepotvrdzuje bezpečnosť/ : /does not certify the safety/);
    const partial = renderWeeklyEmail(language, "example.myshopify.com", new Date("2026-10-12T06:00:00Z"), new Date("2026-10-19T06:00:00Z"), { ...metrics, monitoringComplete: false }, app, `${app}/settings`);
    assert.doesNotMatch(partial.htmlContent, /No new findings|Bez nových nálezov/);
    assert.match(partial.subject, language === "sk" ? /nebol celý dokončený/ : /Monitoring was incomplete/);
  }
});

test("completed weeks without findings show the shop, activity and one dashboard button before the footnote", () => {
  const shop = "example<shop>.myshopify.com";
  const start = new Date("2026-11-30T07:00:00Z");
  const end = new Date("2026-12-07T07:00:00Z");
  const metrics = {
    products: 50, checks: 70, safetyGateRecords: 101, newFindings: 0, openFindings: 0,
    monitoringComplete: true, lastSuccessfulRun: end,
  };
  for (const language of EMAIL_LANGUAGES) {
    const { htmlContent: html } = renderWeeklyEmail(language, shop, start, end, metrics, app, `${app}/settings`);
    assert.match(html, /font-size:19px;font-weight:700[^>]*>example&lt;shop&gt;\.myshopify\.com/);
    assert.equal((html.match(/class="button"/g) || []).length, 1);
    const button = html.indexOf('class="button"');
    assert.ok(html.indexOf(emailText(language, "open_findings")) < button);
    assert.ok(html.indexOf(emailText(language, "new_safety_gate_records")) < button);
    assert.ok(html.indexOf('href="mailto:info@zerorecall.online"') < html.indexOf("font-size:11px"));
    assert.ok(!html.includes(emailText(language, "new_products_checked")));
  }
  const { htmlContent: html } = renderWeeklyEmail("sk", shop, start, end, { ...metrics, newProductsChecked: 0 }, app, app);
  assert.match(html, /Nové skontrolované produkty <strong>0<\/strong>/);
  assert.match(html, /Otvoriť prehľad v Shopify/);
  assert.match(html, /Nula nových nálezov nepotvrdzuje bezpečnosť celého katalógu/);
});

test("weekly findings include safe photos, escaped details and individual links in HTML and text", () => {
  const finding = { productTitle: "Product <example>", safetyGateProduct: "Alert & toy", riskLevel: "High", overallSimilarity: 92, reason: "Compare <model>", safetyGateImage: "https://example.com/toy.jpg", url: `${app}/alerts?open=a&source=weekly`, reviewState: "resolved", isNew: true };
  const metrics = { products: 100, checks: 24, safetyGateRecords: 6, newFindings: 7, openFindings: 2, monitoringComplete: true, lastSuccessfulRun: null, findings: [finding, { ...finding, productTitle: "No image", safetyGateImage: "data:text/html,bad", reviewState: "needs_review", isNew: false }, ...Array.from({ length: 5 }, (_, i) => ({ ...finding, productTitle: `Extra ${i}` }))] };
  for (const language of ["en", "sk"]) {
    const content = renderWeeklyEmail(language, "example.myshopify.com", new Date("2026-10-12T06:00:00Z"), new Date("2026-10-19T06:00:00Z"), metrics, app, `${app}/settings`);
    assert.match(content.htmlContent, /src="https:\/\/example.com\/toy.jpg"/);
    assert.match(content.htmlContent, /Product &lt;example&gt;/);
    assert.match(content.htmlContent, /Alert &amp; toy/);
    assert.match(content.htmlContent, /open=a&amp;source=weekly/);
    assert.match(content.textContent, /open=a&source=weekly/);
    assert.match(content.htmlContent, language === "sk" ? /Vyriešené/ : /Resolved/);
    assert.match(content.htmlContent, language === "sk" ? /STARŠÍ OTVORENÝ/ : /OLDER OPEN/);
    assert.match(content.htmlContent, /No image/);
    assert.doesNotMatch(content.htmlContent, /data:text|Extra 3|Extra 4/);
  }
});

test("installed catalog result is localized, scoped and separate from the public scan", async () => {
  const { renderFirstCatalogResult } = await import("../lib/email-templates.js");
  for (const language of EMAIL_LANGUAGES) {
    for (const count of [0, 3]) {
      const result = renderFirstCatalogResult(language, "example.myshopify.com", 92, count, app, app + "/settings");
      assert.ok(result.htmlContent.includes(app));
      assert.ok(result.textContent.includes(emailText(language, count ? "possible_matches_to_review" : "no_matches_found")));
      assert.ok(result.textContent.includes("92"));
      assert.ok(!result.textContent.includes(emailText(language, "entire_public_catalog")));
    }
  }
  assert.throws(() => renderFirstCatalogResult("en", "example", 0, 0, app, app));
});
