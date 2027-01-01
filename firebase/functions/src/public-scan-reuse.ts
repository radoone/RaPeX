import { Timestamp, type DocumentData } from "firebase-admin/firestore";
import { SafetyCheckResultSchema, type ProductInput, type SafetyCheckResult } from "./safety-gate-checker.schemas.js";
import { PUBLIC_SCAN_COVERAGE_POLICY, publicScanCoverageFingerprint } from "./public-scan-coverage.js";

export async function reusablePublicResults(products: ProductInput[], records: Array<DocumentData | undefined>, hasChanges: (time: Timestamp) => Promise<boolean>): Promise<Map<string, SafetyCheckResult>> {
  const result = new Map<string, SafetyCheckResult>();
  const checks = new Map<string, Promise<boolean>>();
  for (let i = 0; i < products.length; i++) {
    const product = products[i], record = records[i], coverage = record?.safetyCoverage;
    if (!product.productId || record?.productId !== product.productId || !(record.expireAt instanceof Timestamp) || record.expireAt.toMillis() <= Date.now() ||
      coverage?.policy !== PUBLIC_SCAN_COVERAGE_POLICY || coverage.fingerprint !== publicScanCoverageFingerprint(product) || !(coverage.coveredThrough instanceof Timestamp)) continue;
    let parsed;
    try { parsed = SafetyCheckResultSchema.safeParse(JSON.parse(coverage.resultJson)); } catch { continue; }
    if (!parsed.success) continue;
    const key = `${coverage.coveredThrough.seconds}:${coverage.coveredThrough.nanoseconds}`;
    if (!checks.has(key)) checks.set(key, hasChanges(coverage.coveredThrough));
    try { if (!await checks.get(key)) result.set(product.productId, parsed.data as SafetyCheckResult); } catch { /* Recompute if journal cannot be checked. */ }
  }
  return result;
}
