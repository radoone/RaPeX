import { randomUUID } from "node:crypto";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { AI_CONFIG, FIRESTORE_COLLECTIONS } from "./safety-gate-config.js";
import { SafetyCheckResultSchema, type SafetyCheckResult } from "./safety-gate-checker.schemas.js";

export type Evidence = {
  policy: string;
  product: string;
  pairs: string[];
  productPhotos: string[];
  sourcePhotos: Array<{ digest: string; pairs: string[] }>;
};
export type Attempt = { comparison?: string; token: string; attempt: number; submitted: (model: string) => Promise<void> };

// One validated response per exact batch. Lease exceeds the 150s provider
// retry budget. A timeout cannot tell us whether the provider charged the call.
export async function withReceipt(db: Firestore, key: string, run: (attempt: Attempt) => Promise<SafetyCheckResult>, evidence?: Evidence) {
  const ref = db.collection(FIRESTORE_COLLECTIONS.merchantMatchCache).doc("photo-" + key);
  const token = randomUUID();
  const claim = await db.runTransaction(async tx => {
    const row = await tx.get(ref);
    const now = Date.now();
    const state = row.get("state");
    if (state === "completed" && row.get("expireAt")?.toMillis() > now) {
      return { cached: SafetyCheckResultSchema.parse(JSON.parse(row.get("resultJson"))) };
    }
    if (state === "in-flight" && row.get("until")?.toMillis() > now) throw new Error("Comparison in progress; retry later");
    const attempt = (row.get("attempt") || 0) + 1;
    tx.set(ref, { ...(evidence ? { evidence } : {}), state: "in-flight", token, attempt, until: Timestamp.fromMillis(now + 210000),
      expireAt: Timestamp.fromMillis(now + AI_CONFIG.matchCacheTtlDays * 86400000) });
    return { attempt };
  });
  if (claim.cached) {
    console.info("Safety Gate batch reused", { batch: key, cacheHit: true });
    return claim.cached;
  }
  const update = (patch: Record<string, unknown>) => db.runTransaction(async tx => {
    const row = await tx.get(ref);
    if (row.get("token") !== token || row.get("state") !== "in-flight" || row.get("until").toMillis() <= Date.now()) {
      throw new Error("Comparison lease lost");
    }
    tx.set(ref, patch, { merge: true });
  });
  try {
    let calls = 0;
    const result = await run({ comparison: evidence?.product, token, attempt: claim.attempt!, submitted: model =>
      update({ submittedAt: Timestamp.now(), model, calls: ++calls, until: Timestamp.fromMillis(Date.now() + 210000) }) });
    SafetyCheckResultSchema.parse(result);
    const resultJson = JSON.stringify(result);
    if (Buffer.byteLength(resultJson) > 850000) throw new Error("Comparison receipt too large");
    await update({ state: "completed", completedAt: Timestamp.now(), resultJson });
    return result;
  } catch (error) {
    await update({state: "failed", failedAt: Timestamp.now()}).catch(() => undefined);
    throw error;
  }
}
