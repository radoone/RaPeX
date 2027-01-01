import { resolveShopDomain } from "./shop-domain-resolver.js";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { URL, URLSearchParams } from "node:url";
import * as logger from "firebase-functions/logger";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { db } from "./firebase-admin.js";
import { getFunctions } from "firebase-admin/functions";
import { constantTimeSecretEquals } from "./api-auth.js";
import { freeScanPageTaskId, type FreeScanPage } from "./free-scan-catalog.js";
import { renderVerificationEmail, renderScanReportEmail } from "./email-templates.js";
import { emailIdempotencyKey, EmailProviderRejection } from "./email-delivery.js";
import { readFreeScanReport } from "./free-scan-report.js";
import { normalizeEmailLanguage } from "./email-localization.js";

type FreeScanRequest = {
  domain: string;
  email: string;
  locale: string;
  status: "awaiting_verification" | "queued" | "running" | "reporting" | "completed" | "failed";
  createdAt: Timestamp;
  reportAccessToken?: string;
  verificationHash?: string;
  verificationExpiresAt?: Timestamp;
};

type ScanResult = {
  success?: boolean;
  error?: string;
  lead?: {
    totalProductsScanned: number;
    flaggedProductsCount: number;
    matches?: Array<{
      productTitle?: string;
      productUrl?: string;
      result?: { warnings?: Array<{ alertId?: string; overallSimilarity?: number }> };
    }>;
  };
};

type HttpRequest = {
  method: string;
  body?: Record<string, unknown>;
  query: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
};

type HttpResponse = {
  set(name: string, value: string): void;
  status(code: number): HttpResponse;
  json(payload: unknown): void;
  send(payload: string): void;
};

const REQUESTS = "free_scan_requests";
const LIMITS = "free_scan_limits";
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const VERIFY_MS = 30 * 60 * 1000;
const DAILY_REQUEST_LIMIT = 50;
const DAILY_SCAN_LIMIT = 20;
const HOURLY_RESOLVE_LIMIT = 5;
const TEST_TURNSTILE_SECRET = "1x0000000000000000000000000000000AA";
const MARKETING_SITE_URL = (process.env.MARKETING_SITE_URL || "https://rapex-99a2c.web.app").replace(/\/$/, "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MYSHOPIFY_DOMAIN_RE = /^[a-z0-9][a-z0-9-]{1,60}\.myshopify\.com$/;

function readHeader(request: HttpRequest, name: string): string {
  const raw = request.headers?.[name.toLowerCase()] ?? request.headers?.[name];
  if (Array.isArray(raw)) return typeof raw[0] === "string" ? raw[0].trim() : "";
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * Extract the real client IP behind Google Cloud Load Balancer / Firebase Hosting,
 * trusting `cf-connecting-ip` only when verified via `CLOUDFLARE_ORIGIN_SECRET`.
 */
export function extractClientIp(request: HttpRequest): string | undefined {
  const originSecret = (process.env.CLOUDFLARE_ORIGIN_SECRET || "").trim();
  const providedOriginSecret = readHeader(request, "x-cloudflare-origin-secret");
  if (originSecret && providedOriginSecret && constantTimeSecretEquals(providedOriginSecret, originSecret)) {
    const cfIp = readHeader(request, "cf-connecting-ip");
    if (cfIp) return cfIp;
  }
  if (request.ip) return request.ip;
  const xff = readHeader(request, "x-forwarded-for");
  if (xff) {
    const hops = xff.split(",").map((entry) => entry.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return undefined;
}

function applyFreeScanCors(request: HttpRequest, response: HttpResponse): void {
  const origin = readHeader(request, "origin");
  const allowedOrigins = new Set([
    MARKETING_SITE_URL,
    "https://zerorecall.online",
    "https://www.zerorecall.online",
    "https://rapex-99a2c.web.app",
    "https://rapex-99a2c.firebaseapp.com",
  ]);
  if (origin && (allowedOrigins.has(origin) || (process.env.FUNCTIONS_EMULATOR === "true" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)))) {
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Vary", "Origin");
  }
  response.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.set("Access-Control-Allow-Headers", "Content-Type");
}

function normalizedDomain(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const domain = value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
  // The scanner fetches this host server-side. Keep it on Shopify's public domain.
  return /^[a-z0-9][a-z0-9-]{1,60}\.myshopify\.com$/.test(domain) ? domain : null;
}

function normalizedEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function parseConfirmationToken(value: unknown): { requestId: string; secret: string } | null {
  if (typeof value !== "string" || value.length > 120) return null;
  const match = /^([A-Za-z0-9]{20})\.([A-Za-z0-9_-]{43})$/.exec(value);
  return match ? { requestId: match[1], secret: match[2] } : null;
}

function tokenMatches(secret: string, storedHash: unknown): boolean {
  if (typeof storedHash !== "string" || !/^[a-f0-9]{64}$/.test(storedHash)) return false;
  return timingSafeEqual(Buffer.from(hash(secret), "hex"), Buffer.from(storedHash, "hex"));
}

async function verifyTurnstile(token: unknown, ip: string | undefined, confirmationRequestId?: string): Promise<boolean> {
  const secret = (process.env.TURNSTILE_SECRET_KEY || "").trim();
  if (!secret || typeof token !== "string" || !token || token.length > 2048) return false;
  if (secret === TEST_TURNSTILE_SECRET && process.env.FUNCTIONS_EMULATOR !== "true") return false;
  const payload = new URLSearchParams({ secret, response: token });
  if (ip) payload.set("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: payload,
    signal: globalThis.AbortSignal.timeout(8000),
  });
  if (!response.ok) return false;
  const result = await response.json() as { success?: boolean; hostname?: string; action?: string; cdata?: string };
  const expectedHost = new URL(MARKETING_SITE_URL).hostname;
  const testKey = secret === TEST_TURNSTILE_SECRET;
  const hostnameValid = result.hostname === expectedHost || (testKey && ["localhost", "127.0.0.1"].includes(result.hostname || ""));
  const action = confirmationRequestId ? "free_scan_confirm" : "free_scan";
  return result.success === true && hostnameValid && result.action === action &&
    (!confirmationRequestId || result.cdata === confirmationRequestId);
}

async function preflightStore(domain: string): Promise<boolean> {
  if (!MYSHOPIFY_DOMAIN_RE.test(domain)) return false;
  try {
    const response = await fetch(`https://${domain}/products.json?limit=1`, {
      headers: { Accept: "application/json" },
      signal: globalThis.AbortSignal.timeout(8000),
      redirect: "error",
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("json")) return false;
    const result = await response.json() as { products?: unknown };
    return Array.isArray(result.products) && result.products.length > 0 &&
      typeof (result.products[0] as { id?: unknown }).id === "number";
  } catch {
    return false;
  }
}

function publicStatus(data: Record<string, unknown>): Record<string, unknown> {
  return {
    status: data.status,
    checkedProducts: data.checkedProducts ?? null,
    possibleMatches: data.possibleMatches ?? null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : null,
  };
}

export async function handleFreeScanRequest(request: HttpRequest, response: HttpResponse): Promise<void> {
  response.set("Cache-Control", "no-store");
  applyFreeScanCors(request, response);

  if (request.method === "OPTIONS") {
    response.status(204).send("");
    return;
  }

  if (request.method === "GET") {
    const id = typeof request.query.id === "string" ? request.query.id : "";
    if (!/^[A-Za-z0-9]{20}$/.test(id)) {
      response.status(400).json({ error: "Invalid request ID." });
      return;
    }
    const snapshot = await db.collection(REQUESTS).doc(id).get();
    if (!snapshot.exists) {
      response.status(404).json({ error: "Request not found." });
      return;
    }
    response.status(200).json(publicStatus(snapshot.data() || {}));
    return;
  }

  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  if (request.body?.reportToken !== undefined) {
    const result = await readFreeScanReport(request.body.reportToken, request.body.cursor);
    response.status(result.status).json(result.body);
    return;
  }

  const confirmation = parseConfirmationToken(request.body?.confirmationToken);
  if (confirmation) {
    let confirmationPassed = false;
    try {
      confirmationPassed = await verifyTurnstile(
        request.body?.turnstileToken,
        extractClientIp(request),
        confirmation.requestId,
      );
    } catch (error) {
      logger.warn("Free scan confirmation challenge could not be verified", error);
    }
    if (!confirmationPassed) {
      response.status(403).json({ error: "Human verification failed. Please try again." });
      return;
    }
    await confirmFreeScan(confirmation, response);
    return;
  }

  const inputDomain = request.body?.domain;
  const email = normalizedEmail(request.body?.email);
  const locale = normalizeEmailLanguage(request.body?.locale);
  if (typeof inputDomain !== "string" || !email) {
    response.status(400).json({ error: "Enter a valid myshopify.com domain and email address." });
    return;
  }

  const clientIp = extractClientIp(request);
  let challengePassed = false;
  try {
    challengePassed = await verifyTurnstile(request.body?.turnstileToken, clientIp);
  } catch (error) {
    logger.warn("Free scan challenge could not be verified", error);
  }
  if (!challengePassed) {
    response.status(403).json({ error: "Human verification failed. Please try again." });
    return;
  }

  const ipKey = hash(clientIp || "unknown");
  const ipLimitRef = db.collection(LIMITS).doc(`ip_${ipKey}`);
  const precheckTime = Timestamp.now();
  try {
    const existingIpLimit = await ipLimitRef.get();
    const ipLast = existingIpLimit.get("lastAt") as Timestamp | undefined;
    if (ipLast && precheckTime.toMillis() - ipLast.toMillis() < HOUR_MS) {
      response.status(429).json({ error: "A scan was requested recently. Please try again later." });
      return;
    }
  } catch (error) {
    logger.error("Could not verify free scan IP rate limit", error);
    response.status(503).json({ error: "Could not start the scan. Please try again later." });
    return;
  }

  let domain = normalizedDomain(inputDomain);
  if (!domain) {
    const resolveLimitRef = db.collection(LIMITS).doc(`resolve_${ipKey}`);
    try {
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(resolveLimitRef);
        const windowStart = current.get("windowStart") as Timestamp | undefined;
        const inWindow = Boolean(windowStart && precheckTime.toMillis() - windowStart.toMillis() < HOUR_MS);
        const count = inWindow ? Number(current.get("count") || 0) : 0;
        if (count >= HOURLY_RESOLVE_LIMIT) {
          throw new Error("RATE_LIMITED");
        }
        transaction.set(resolveLimitRef, {
          windowStart: inWindow ? windowStart : precheckTime,
          count: count + 1,
          expireAt: Timestamp.fromMillis(precheckTime.toMillis() + 2 * HOUR_MS),
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === "RATE_LIMITED") {
        response.status(429).json({ error: "A scan was requested recently. Please try again later." });
        return;
      }
      logger.error("Could not enforce domain resolution rate limit", error);
      response.status(503).json({ error: "Could not start the scan. Please try again later." });
      return;
    }
    domain = await resolveShopDomain(inputDomain);
  }
  if (!domain) {
    response.status(422).json({ error: "shop_domain_not_found" });
    return;
  }

  const domainLimitRef = db.collection(LIMITS).doc(`domain_${hash(domain)}`);
  const emailLimitRef = db.collection(LIMITS).doc(`email_${hash(email)}`);
  const dayKey = new Date().toISOString().slice(0, 10);
  const requestBudgetRef = db.collection(LIMITS).doc(`requests_${dayKey}`);
  const requestRef = db.collection(REQUESTS).doc();
  const now = Timestamp.now();
  const verificationSecret = randomBytes(32).toString("base64url");
  try {
    await db.runTransaction(async (transaction) => {
      const [domainLimit, ipLimit, emailLimit, requestBudget] = await Promise.all([
        transaction.get(domainLimitRef),
        transaction.get(ipLimitRef),
        transaction.get(emailLimitRef),
        transaction.get(requestBudgetRef),
      ]);
      const domainLast = domainLimit.get("lastAt") as Timestamp | undefined;
      const ipLast = ipLimit.get("lastAt") as Timestamp | undefined;
      const emailLast = emailLimit.get("lastAt") as Timestamp | undefined;
      if (
        (domainLast && now.toMillis() - domainLast.toMillis() < DAY_MS) ||
        (ipLast && now.toMillis() - ipLast.toMillis() < HOUR_MS) ||
        (emailLast && now.toMillis() - emailLast.toMillis() < DAY_MS) ||
        Number(requestBudget.get("count") || 0) >= DAILY_REQUEST_LIMIT
      ) {
        throw new Error("RATE_LIMITED");
      }
      transaction.set(domainLimitRef, { lastAt: now, expireAt: Timestamp.fromMillis(now.toMillis() + 2 * DAY_MS) });
      transaction.set(ipLimitRef, { lastAt: now, expireAt: Timestamp.fromMillis(now.toMillis() + 2 * DAY_MS) });
      transaction.set(emailLimitRef, { lastAt: now, expireAt: Timestamp.fromMillis(now.toMillis() + 2 * DAY_MS) });
      transaction.set(requestBudgetRef, { count: Number(requestBudget.get("count") || 0) + 1, expireAt: Timestamp.fromMillis(now.toMillis() + 2 * DAY_MS) });
      transaction.create(requestRef, {
        domain,
        email,
        locale,
        status: "awaiting_verification",
        verificationHash: hash(verificationSecret),
        verificationExpiresAt: Timestamp.fromMillis(now.toMillis() + VERIFY_MS),
        createdAt: now,
        updatedAt: now,
        expireAt: Timestamp.fromMillis(now.toMillis() + 30 * DAY_MS),
      } satisfies FreeScanRequest & { updatedAt: Timestamp; expireAt: Timestamp });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMITED") {
      response.status(429).json({ error: "A scan was requested recently. Please try again later." });
      return;
    }
    logger.error("Could not queue free scan", error);
    response.status(503).json({ error: "Could not start the scan. Please try again later." });
    return;
  }

  try {
    await sendVerificationEmail(requestRef.id, verificationSecret, { domain, email, locale });
  } catch (error) {
    logger.error("Could not send free scan verification email", { requestId: requestRef.id, error });
    await requestRef.update({ status: "failed", updatedAt: FieldValue.serverTimestamp() });
    response.status(503).json({ error: "Could not send the verification email. Please try later." });
    return;
  }

  response.status(202).json({ id: requestRef.id, status: "awaiting_verification" });
}

async function confirmFreeScan(
  confirmation: { requestId: string; secret: string },
  response: HttpResponse,
): Promise<void> {
  const requestRef = db.collection(REQUESTS).doc(confirmation.requestId);
  const snapshot = await requestRef.get();
  const data = snapshot.data() as FreeScanRequest | undefined;
  if (!data || data.status !== "awaiting_verification" ||
    !tokenMatches(confirmation.secret, data.verificationHash) ||
    !(data.verificationExpiresAt instanceof Timestamp) ||
    data.verificationExpiresAt.toMillis() <= Date.now()) {
    response.status(400).json({ error: "Verification link is invalid or expired." });
    return;
  }

  if (!await preflightStore(data.domain)) {
    response.status(422).json({ error: "This store has no accessible public Shopify catalog." });
    return;
  }

  const dayKey = new Date().toISOString().slice(0, 10);
  const scanBudgetRef = db.collection(LIMITS).doc(`scans_${dayKey}`);
  try {
    await db.runTransaction(async (transaction) => {
      const [current, budget] = await Promise.all([transaction.get(requestRef), transaction.get(scanBudgetRef)]);
      const currentData = current.data() as FreeScanRequest | undefined;
      if (!currentData || currentData.status !== "awaiting_verification" ||
        !tokenMatches(confirmation.secret, currentData.verificationHash) ||
        !(currentData.verificationExpiresAt instanceof Timestamp) ||
        currentData.verificationExpiresAt.toMillis() <= Date.now()) throw new Error("INVALID_CONFIRMATION");
      if (Number(budget.get("count") || 0) >= DAILY_SCAN_LIMIT) throw new Error("DAILY_LIMIT");
      transaction.set(scanBudgetRef, {
        count: Number(budget.get("count") || 0) + 1,
        expireAt: Timestamp.fromMillis(Date.now() + 2 * DAY_MS),
      });
      transaction.update(requestRef, {
        status: "queued",
        verificationHash: FieldValue.delete(),
        verificationExpiresAt: FieldValue.delete(),
        verifiedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    const limited = error instanceof Error && error.message === "DAILY_LIMIT";
    response.status(limited ? 429 : 400).json({ error: limited ? "Today's scan capacity is full." : "Verification link is invalid or expired." });
    return;
  }
  response.status(202).json({ id: confirmation.requestId, status: "queued" });
}

async function sendVerificationEmail(
  requestId: string,
  secret: string,
  data: { domain: string; email: string; locale: string },
): Promise<void> {
  const apiKey = (process.env.BREVO_API_KEY || "").trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || "").trim();
  if (!apiKey || !senderEmail) throw new Error("Brevo sender is not configured");
  const url = `${MARKETING_SITE_URL}/index.html?lang=${data.locale}#verify=${requestId}.${secret}`;
  const content = renderVerificationEmail(data.locale, data.domain, url);
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      sender: { name: (process.env.BREVO_SENDER_NAME || "ZeroRecall").trim(), email: senderEmail },
      replyTo: { email: senderEmail },
      to: [{ email: data.email }],
      ...content,
      tags: ["free-scan-verification"],
    }),
  });
  if (!response.ok) throw new Error(`Brevo rejected verification email (${response.status})`);
  const delivery = await response.json() as { messageId?: unknown };
  if (typeof delivery.messageId !== "string" || !delivery.messageId) {
    throw new Error("Brevo did not confirm verification email acceptance");
  }
}

export async function sendFreeScanReport(requestId: string, data: FreeScanRequest, result: ScanResult): Promise<void> {
  const apiKey = (process.env.BREVO_API_KEY || "").trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || "").trim();
  if (!apiKey || !senderEmail) throw new Error("Brevo sender is not configured");
  const reportUrl = data.reportAccessToken ? `${MARKETING_SITE_URL}/index.html?lang=${normalizeEmailLanguage(data.locale)}#report=${requestId}.${data.reportAccessToken}` : undefined;
  const content = renderScanReportEmail(data.locale, data.domain, result.lead!, MARKETING_SITE_URL, reportUrl);
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      sender: { name: (process.env.BREVO_SENDER_NAME || "ZeroRecall").trim(), email: senderEmail },
      replyTo: { email: senderEmail },
      to: [{ email: data.email }],
      ...content,
      tags: ["free-scan"],
      headers: { idempotencyKey: emailIdempotencyKey(data.domain, `free-scan-${requestId}`) },
    }),
    signal: globalThis.AbortSignal.timeout(20_000),
  });
  const delivery = await response.json() as { messageId?: unknown; code?: string; message?: string };
  // A retry after provider acceptance may receive a duplicate-key response.
  // This confirms submission only; inbox delivery remains a separate state.
  if (!response.ok && delivery.code === "duplicate_parameter" && /idempotenc/i.test(delivery.message || "")) return;
  if (!response.ok) throw new EmailProviderRejection(`Brevo rejected report (${response.status})`);
  if (typeof delivery.messageId !== "string" || !delivery.messageId) {
    throw new Error("Brevo did not confirm report acceptance");
  }
}

export async function enqueueFreeScanCatalogPage(payload: FreeScanPage): Promise<void> {
  try {
    await getFunctions().taskQueue<FreeScanPage>("locations/europe-west1/functions/freeScanCatalogTask").enqueue(payload, {
      id: freeScanPageTaskId(payload), dispatchDeadlineSeconds: 1800,
    });
  } catch (error) {
    if ((error as { code?: string }).code !== "functions/task-already-exists") throw error;
  }
}

export async function processFreeScanRequest(requestId: string): Promise<void> {
  const snapshot = await db.collection(REQUESTS).doc(requestId).get();
  if (!snapshot.exists || !["queued", "running", "reporting"].includes(snapshot.get("status"))) return;
  await enqueueFreeScanCatalogPage({ requestId, pageIndex: Number(snapshot.get("nextPage") || 0) });
}

export const freeScanTestUtils = {
  normalizedDomain,
  normalizedEmail,
  parseConfirmationToken,
  tokenMatches,
  verifyTurnstile,
  preflightStore,
  publicStatus,
};
