import { expect, it } from "vitest";
import { auditEstimateLabel, estimateAuditSeconds } from "../app/utils/audit-estimate";
import { EU_LANGUAGES } from "../app/locales/languages";

it("estimates import separately and drops a stale time range", () => {
  expect(estimateAuditSeconds("import", 8, 0, 0, false)).toEqual([5,45]);
  expect(estimateAuditSeconds("import", 8, 0, 46, false)).toBeNull();
  expect(estimateAuditSeconds("import", 0, 0, 1, false)).toBeNull();
});
it("needs observed throughput and never implies completion or retry timing", () => {
  expect(estimateAuditSeconds("monitor", 8, 2, 20, false)).toBeNull();
  expect(estimateAuditSeconds("monitor", 8, 4, 30, false)).toEqual([18,48]);
  expect(estimateAuditSeconds("monitor", 8, 4, 30, true)).toBeNull();
  expect(estimateAuditSeconds("monitor", 8, 8, 80, false)).toBeNull();
});
it("formats the time range for all supported languages", () => {
  for (const {code} of EU_LANGUAGES) expect(auditEstimateLabel(code,[15,45])).toContain("45");
});
