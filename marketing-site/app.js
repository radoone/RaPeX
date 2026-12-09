import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import languages from "../localization/languages.json";
import authorities from "../localization/authorities.json";
import { downloadReportPages } from "./free-scan-report.js";
import en from "./locales/en.json";

const catalogs = import.meta.glob(["./locales/??.json", "!./locales/en.json"], { import: "default" });
const resources = { en: { translation: en } };
const translationBackend = {
  type: "backend",
  read(language, _namespace, callback) {
    if (language === "en") { callback(null, en); return; }
    const load = catalogs[`./locales/${language}.json`];
    if (!load) { callback(new Error("Unsupported language"), false); return; }
    load().then(data => callback(null, data)).catch(error => callback(error, false));
  },
};

const supportedLanguages = languages.map(language => language.code);

function setQueryLanguage(language) {
  const url = new URL(window.location.href);
  url.searchParams.set("lang", language);
  window.history.replaceState({}, "", url);
}

function syncDocument(language) {
  document.documentElement.lang = language;

  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    const variables = element.dataset.i18nVariables
      ? JSON.parse(element.dataset.i18nVariables)
      : {};
    const authority = authorities[language];
    const value = i18next.t(key, authority ? { ...variables, country: authority.country, authority: authority.name } : variables);

    if (typeof value !== "string") {
      return;
    }

    const attribute = element.dataset.i18nAttr;
    if (attribute) {
      element.setAttribute(attribute, value);
      if (element.tagName === "TITLE") {
        document.title = value;
      }
      return;
    }

    if (element.dataset.i18nHtml === "true") {
      element.innerHTML = value;
    } else {
      element.textContent = value;
    }
  });

  document.querySelectorAll("[data-locale]").forEach((button) => {
    const isActive = button.dataset.locale === language;
    button.setAttribute("aria-pressed", String(isActive));
  });
  document.querySelectorAll("[data-language-select]").forEach(select => { select.value = language; });
  document.querySelectorAll("[data-authority-link]").forEach(link => {
    link.href = authorities[language]?.url || "https://single-market-economy.ec.europa.eu/single-market/goods/building-blocks/market-surveillance/organisation_en";
  });
  document.querySelectorAll("a[href]").forEach(link => {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    const target = new URL(href, window.location.href);
    if (target.origin === window.location.origin && /\/(index|about|privacy)\.html$/.test(target.pathname)) {
      target.searchParams.set("lang", language);
      link.href = target.pathname + target.search + target.hash;
    }
  });
}

function initLanguageSelectors() {
  document.querySelectorAll(".lang-switch").forEach(container => {
    const select = document.createElement("select");
    select.className = "language-select";
    select.dataset.languageSelect = "true";
    select.dataset.i18n = "nav.language";
    select.dataset.i18nAttr = "aria-label";
    select.setAttribute("aria-label", "Language");
    for (const {code, label} of languages) {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = label;
      option.lang = code;
      select.append(option);
    }
    select.addEventListener("change", async () => {
      await i18next.changeLanguage(select.value);
      try { localStorage.setItem("marketing-site-locale", select.value); } catch { /* Selection still applies for this visit. */ }
    });
    container.replaceChildren(select);
  });
}

function initMenu() {
  const button = document.querySelector(".menu-toggle");
  const menu = document.getElementById("primary-nav");
  if (!button || !menu) return;

  button.addEventListener("click", () => {
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    menu.dataset.open = String(open);
  });
  menu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      button.setAttribute("aria-expanded", "false");
      menu.dataset.open = "false";
    });
  });
}

const TEST_TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY ||
  (import.meta.env.DEV ? TEST_TURNSTILE_SITE_KEY : "");

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    const timeout = window.setTimeout(() => fail(), 15_000);
    function fail() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("Could not load Turnstile"));
    }
    script.onload = () => {
      window.clearTimeout(timeout);
      resolve(window.turnstile);
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
}

async function verifyScanConfirmation(requestId) {
  if (!turnstileSiteKey || (import.meta.env.PROD && turnstileSiteKey === TEST_TURNSTILE_SITE_KEY)) {
    throw new Error("Missing Turnstile site key");
  }
  const turnstile = await loadTurnstile();
  const holder = document.getElementById("scan-confirm-turnstile");
  let widget;
  holder.hidden = false;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error("Confirmation challenge was unsuccessful"));
      widget = turnstile.render(holder, {
        sitekey: turnstileSiteKey,
        action: "free_scan_confirm",
        cData: requestId,
        execution: "execute",
        appearance: "interaction-only",
        retry: "never",
        size: "flexible",
        language: i18next.resolvedLanguage === "sk" ? "sk" : "en",
        callback: resolve,
        "error-callback": fail,
        "expired-callback": fail,
        "timeout-callback": fail,
        "unsupported-callback": fail,
      });
      if (!widget) throw new Error("Could not render confirmation challenge");
      turnstile.execute(holder);
    });
  } finally {
    if (widget) turnstile.remove(widget);
    holder.hidden = true;
  }
}

function initFormHandler() {
  const form = document.getElementById("scan-form");
  const feedback = document.getElementById("scan-feedback");
  const submitBtn = form?.querySelector("button[type='submit']");
  const confirmation = document.getElementById("scan-confirmation");
  const confirmBtn = document.getElementById("scan-confirm-button");
  if (!form || !feedback || !submitBtn) return;
  const title = document.getElementById("scan-feedback-title");
  const body = document.getElementById("scan-feedback-body");
  if (!title || !body) return;
  let turnstileToken = "";
  let widgetId = null;
  let requestSubmitted = false;
  let requestAttempted = false;

  function showFeedback(state, titleKey, bodyKey, variables = {}) {
    feedback.hidden = false;
    feedback.dataset.state = state;
    title.dataset.i18n = titleKey;
    body.dataset.i18n = bodyKey;
    body.dataset.i18nVariables = JSON.stringify(variables);
    title.textContent = i18next.t(titleKey);
    body.textContent = i18next.t(bodyKey, variables);
    if ((state === "error" && requestAttempted) || state === "awaiting_verification") {
      feedback.scrollIntoView({ block: "nearest" });
    }
  }

  function resetChallenge() {
    turnstileToken = "";
    if (widgetId !== null && window.turnstile) window.turnstile.reset(widgetId);
  }

  async function loadChallenge() {
    submitBtn.disabled = true;
    if (!turnstileSiteKey || (import.meta.env.PROD && turnstileSiteKey === TEST_TURNSTILE_SITE_KEY)) {
      submitBtn.disabled = true;
      form.hidden = true;
      const alternatives = document.getElementById("scan-unavailable-actions");
      if (alternatives) alternatives.hidden = false;
      showFeedback("error", "scan.unavailableTitle", "scan.unavailableBody");
      return;
    }
    try {
      const turnstile = await loadTurnstile();
      widgetId = turnstile.render("#scan-turnstile", {
        sitekey: turnstileSiteKey,
        action: "free_scan",
        size: "flexible",
        language: i18next.resolvedLanguage === "sk" ? "sk" : "en",
        callback: (token) => {
          turnstileToken = token;
          if (!requestSubmitted) submitBtn.disabled = false;
          if (feedback.dataset.state === "error" && body.dataset.i18n === "scan.challengeUnavailable") feedback.hidden = true;
        },
        "expired-callback": () => { turnstileToken = ""; submitBtn.disabled = true; },
        "error-callback": () => {
          turnstileToken = "";
          if (requestSubmitted) return;
          submitBtn.disabled = true;
          showFeedback("error", "scan.requestErrorTitle", "scan.challengeUnavailable");
        },
      });
    } catch (error) {
      console.warn("Turnstile could not load", error);
      submitBtn.disabled = true;
      showFeedback("error", "scan.requestErrorTitle", "scan.challengeUnavailable");
    }
  }

  function startPolling(requestId) {
    let attempts = 0;
    const poll = async () => {
      try {
        const statusResponse = await fetch(`/api/free-scan?id=${encodeURIComponent(requestId)}`, { cache: "no-store" });
        if (!statusResponse.ok) throw new Error("Could not read scan status");
        const status = await statusResponse.json();
        if (status.status === "completed") {
          showFeedback("completed", "scan.completedTitle", "scan.completedBody", {
            checked: status.checkedProducts,
            matches: status.possibleMatches,
          });
          return;
        }
        if (status.status === "failed") {
          showFeedback("error", "scan.failedTitle", "scan.failedBody");
          return;
        }
        if (status.status === "queued") showFeedback("queued", "scan.queuedTitle", "scan.queuedBody");
        if (["running", "reporting"].includes(status.status)) showFeedback("running", "scan.runningTitle", "scan.runningBody");
      } catch (error) {
        console.warn("Scan status temporarily unavailable", error);
      }
      attempts += 1;
      if (attempts < 150) {
        window.setTimeout(poll, 4000);
      } else {
        showFeedback("queued", "scan.delayedTitle", "scan.delayedBody");
      }
    };
    window.setTimeout(poll, 4000);
  }

  const reportToken = window.location.hash.startsWith("#report=") ? window.location.hash.slice(8) : "";
  if (reportToken) {
    form.hidden = true;
    const panel = document.createElement("div");
    panel.className = "scan-feedback";
    const heading = document.createElement("h3");
    heading.dataset.i18n = "scan.reportTitle";
    heading.textContent = i18next.t("scan.reportTitle");
    const description = document.createElement("p");
    description.dataset.i18n = "scan.reportBody";
    description.textContent = i18next.t("scan.reportBody");
    const download = document.createElement("button");
    download.type = "button";
    download.className = "btn btn--primary";
    download.dataset.i18n = "scan.reportDownload";
    download.textContent = i18next.t("scan.reportDownload");
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    panel.append(heading, description, download, status);
    form.before(panel);
    panel.scrollIntoView({ block: "center" });
    let objectUrl;
    download.addEventListener("click", async () => {
      download.disabled = true;
      panel.dataset.state = "pending";
      status.textContent = i18next.t("scan.reportLoading");
      try {
        const result = await downloadReportPages(reportToken, async payload => {
          const response = await fetch("/api/free-scan", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(30_000),
          });
          if (!response.ok) throw new Error("Report unavailable");
          return response.json();
        });
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(new Blob([result.csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = `zerorecall-${result.domain}.csv`;
        link.textContent = i18next.t("scan.reportDownload");
        status.replaceChildren(link);
        link.click();
      } catch {
        panel.dataset.state = "error";
        status.textContent = i18next.t("scan.reportError");
      } finally { download.disabled = false; }
    });
    // Keep the access token in memory, not in subsequent copied URLs/history.
    window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}#free-scan`);
    return;
  }

  const confirmationToken = window.location.hash.startsWith("#verify=")
    ? window.location.hash.slice("#verify=".length)
    : "";
  if (confirmationToken && confirmation && confirmBtn) {
    form.hidden = true;
    confirmation.hidden = false;
    document.getElementById("scan-title")?.scrollIntoView();
    confirmBtn.addEventListener("click", async (event) => {
      if (!event.isTrusted || confirmBtn.disabled) return;
      requestAttempted = true;
      confirmBtn.disabled = true;
      showFeedback("pending", "scan.confirmingTitle", "scan.confirmingBody");
      const turnstileToken = await verifyScanConfirmation(confirmationToken.split(".")[0]).catch(() => null);
      if (!turnstileToken) {
        showFeedback("error", "scan.confirmErrorTitle", "scan.challengeUnavailable");
        confirmBtn.disabled = false;
        return;
      }
      try {
        const response = await fetch("/api/free-scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmationToken, turnstileToken }),
        });
        if (!response.ok) {
          const errorKey = {
            403: "scan.challengeRequired",
            422: "scan.noCatalogBody",
          }[response.status] || "scan.confirmErrorBody";
          showFeedback("error", "scan.confirmErrorTitle", errorKey);
          confirmBtn.disabled = false;
          return;
        }
        const request = await response.json();
        confirmation.hidden = true;
        window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}#scan-form`);
        showFeedback("queued", "scan.queuedTitle", "scan.queuedBody");
        startPolling(request.id);
      } catch (error) {
        console.error("Could not confirm free scan", error);
        showFeedback("error", "scan.confirmErrorTitle", "scan.requestErrorBody");
        confirmBtn.disabled = false;
      }
    });
    return;
  }

  loadChallenge();

  function normalizeShopifyDomainInput(rawValue) {
    const cleaned = String(rawValue || "").trim().toLowerCase().replace(/^https?:\/\//, "");
    const adminMatch = cleaned.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]{1,60})(?:[/?#]|$)/);
    if (adminMatch) return `${adminMatch[1]}.myshopify.com`;
    const hostOnly = cleaned.split(/[/?#]/)[0];
    if (/^[a-z0-9][a-z0-9-]{1,60}$/.test(hostOnly)) {
      return `${hostOnly}.myshopify.com`;
    }
    return hostOnly;
  }

  const domainInput = document.getElementById("scan-domain");
  domainInput?.addEventListener("blur", () => {
    const normalized = normalizeShopifyDomainInput(domainInput.value);
    if (normalized && normalized.endsWith(".myshopify.com")) {
      domainInput.value = normalized;
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    requestAttempted = true;
    const domain = normalizeShopifyDomainInput(domainInput?.value || "");
    if (domainInput && domain.endsWith(".myshopify.com")) {
      domainInput.value = domain;
    }
    const emailInput = document.getElementById("scan-email");
    const email = emailInput.value.trim();
    if (!domain || domain.length > 2048) {
      showFeedback("error", "scan.requestErrorTitle", "scan.invalidDomain");
      return;
    }
    if (!emailInput.checkValidity()) {
      showFeedback("error", "scan.requestErrorTitle", "scan.invalidEmail");
      return;
    }
    if (!turnstileToken) {
      showFeedback("error", "scan.requestErrorTitle", "scan.challengeRequired");
      return;
    }

    submitBtn.disabled = true;
    showFeedback("pending", "scan.submittingTitle", "scan.submittingBody");
    try {
      const response = await fetch("/api/free-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain, email, locale: i18next.resolvedLanguage || "en", turnstileToken }),
      });
      if (!response.ok) {
        if (response.status === 422) {
          showFeedback("error", "scan.requestErrorTitle", "scan.invalidDomain");
        } else if (response.status === 429) {
          showFeedback("error", "scan.requestErrorTitle", "scan.rateLimitBody");
        } else {
          showFeedback("error", "scan.requestErrorTitle", "scan.requestErrorBody");
        }
        resetChallenge();
        submitBtn.disabled = true;
        return;
      }
      const request = await response.json();
      if (!/^[A-Za-z0-9]{20}$/.test(request.id || "")) throw new Error("Invalid scan request ID");
      requestSubmitted = true;
      showFeedback("awaiting_verification", "scan.verifyEmailTitle", "scan.verifyEmailBody");
    } catch (error) {
      console.error("Could not request free scan", error);
      showFeedback("error", "scan.requestErrorTitle", "scan.requestErrorBody");
      resetChallenge();
      submitBtn.disabled = true;
    }
  });
}

async function initI18n() {
  initLanguageSelectors();
  await i18next.use(translationBackend).use(LanguageDetector).init({
    resources,
    partialBundledLanguages: true,
    fallbackLng: "en",
    supportedLngs: supportedLanguages,
    nonExplicitSupportedLngs: true,
    load: "languageOnly",
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ["querystring", "localStorage", "navigator"],
      lookupQuerystring: "lang",
      lookupLocalStorage: "marketing-site-locale",
      // Only an explicit user choice is saved; automatic detection must follow browser preferences.
      caches: [],
    },
  });

  const activeLanguage = i18next.resolvedLanguage || i18next.language || "en";
  syncDocument(activeLanguage);
  setQueryLanguage(activeLanguage);
  initFormHandler();
  initMenu();

  document.querySelectorAll("[data-locale]").forEach((button) => {
    button.addEventListener("click", async () => {
      const language = button.dataset.locale;

      if (!supportedLanguages.includes(language)) {
        return;
      }

      await i18next.changeLanguage(language);
      try { localStorage.setItem("marketing-site-locale", language); } catch { /* Selection still applies for this visit. */ }
    });
  });

  i18next.on("languageChanged", (language) => {
    const resolvedLanguage = supportedLanguages.includes(language)
      ? language
      : i18next.resolvedLanguage || "en";

    syncDocument(resolvedLanguage);
    setQueryLanguage(resolvedLanguage);
  });
}

initI18n().catch((error) => {
  console.error("Failed to initialize marketing site translations", error);
  syncDocument("en");
  setQueryLanguage("en");
  initFormHandler();
  initMenu();
});

// An explicit, keyboard-accessible walkthrough; no automatic step changes.
const demoTabs = [...document.querySelectorAll('.match-demo [role="tab"]')];
function showDemoStep(index, focus = false) {
  demoTabs.forEach((tab, position) => {
    const selected = position === index;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
    if (selected && focus) tab.focus();
  });
}
demoTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => showDemoStep(index));
  tab.addEventListener("keydown", event => {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? demoTabs.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + demoTabs.length) % demoTabs.length;
    showDemoStep(next, true);
  });
});
document.querySelectorAll("[data-demo-next]").forEach(button => {
  button.addEventListener("click", () => showDemoStep(Number(button.dataset.demoNext) - 1, true));
});
