import type { Request, Response } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { requireOperationsKey } from "./api-auth.js";
import { emailIdempotencyKey } from "./email-delivery.js";
import { db } from "./firebase-admin.js";

const recipient = "info@zerorecall.online";
const categories = { idea: "Idea", problem: "Problem", question: "Question" };
const emailPattern = /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/;
const feedbackWindowMs = 10 * 60_000;

export async function handleAppFeedbackRequest(request: Request, response: Response): Promise<void> {
  if (request.method !== "POST") {
    response.set("Allow", "POST").status(405).end();
    return;
  }
  if (!requireOperationsKey(request, response)) return;

  const { shop, submissionId, category, message, replyEmail } = request.body ?? {};
  const text = typeof message === "string" ? message.trim() : "";
  const replyTo = typeof replyEmail === "string" ? replyEmail.trim() : "";
  if (typeof shop !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}\.myshopify\.com$/.test(shop) ||
      typeof submissionId !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(submissionId) ||
      typeof category !== "string" || !Object.hasOwn(categories, category) ||
      !text || text.length > 2000 ||
      typeof replyEmail !== "string" || replyTo.length > 254 || (replyTo && !emailPattern.test(replyTo))) {
    response.status(400).end();
    return;
  }

  const apiKey = process.env.BREVO_API_KEY?.trim();
  const sender = process.env.BREVO_SENDER_EMAIL?.trim();
  if (!apiKey || !sender || !emailPattern.test(sender)) {
    logger.error("ZeroRecall feedback email sender is not configured");
    response.status(503).end();
    return;
  }

  const subjectCategory = categories[category as keyof typeof categories];
  const emailKey = emailIdempotencyKey(shop, JSON.stringify(["app-feedback", submissionId, category, text, replyTo]));
  const limiter = db.collection("merchants").doc(shop).collection("private").doc("appFeedbackRateLimit");
  try {
    const allowed = await db.runTransaction(async transaction => {
      const state = (await transaction.get(limiter)).data();
      const now = Date.now();
      const currentWindow = state && state.until > now;
      const count = currentWindow ? state.count as number : 0;
      if (count >= 5) return false;
      transaction.set(limiter, { count: count + 1, until: currentWindow ? state.until : now + feedbackWindowMs });
      return true;
    });
    if (!allowed) {
      response.status(429).end();
      return;
    }

    const mail = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey, accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        sender: { email: sender, name: process.env.BREVO_SENDER_NAME?.trim() || "ZeroRecall" },
        to: [{ email: recipient }],
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        subject: `[ZeroRecall feedback] ${subjectCategory} from ${shop}`,
        textContent: `Shop: ${shop}\nCategory: ${subjectCategory}\nReply email: ${replyTo || "Not provided"}\n\n${text}`,
        tags: ["app-feedback"],
        headers: { idempotencyKey: emailKey },
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const result = await mail.json() as { messageId?: string; code?: string; message?: string };
    const duplicate = result.code === "duplicate_parameter" && /idempotenc/i.test(result.message || "");
    if ((mail.ok && typeof result.messageId === "string" && result.messageId) || duplicate) {
      response.status(204).end();
      return;
    }
    logger.error("ZeroRecall feedback email was rejected", { status: mail.status });
  } catch {
    logger.error("ZeroRecall feedback email could not be submitted");
  }
  response.status(502).end();
}
