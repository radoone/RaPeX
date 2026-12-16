import { describe, expect, it } from "vitest";
import { checkCoversCurrentProductVersion, sameProductVersion } from "../app/services/catalog-coverage";

describe("catalog check coverage", () => {
  const currentVersion = "2026-09-30T08:00:00.000Z";

  it("counts a saved check with sourceUpdatedAt or checkedAt even when Shopify updatedAt is newer or null", () => {
    expect(checkCoversCurrentProductVersion({ sourceUpdatedAt: currentVersion }, currentVersion)).toBe(true);
    expect(checkCoversCurrentProductVersion({ sourceUpdatedAt: "2026-09-29T08:00:00.000Z" }, currentVersion)).toBe(true);
    expect(checkCoversCurrentProductVersion({ checkedAt: new Date("2026-09-29T08:00:01.000Z") }, currentVersion)).toBe(true);
    expect(checkCoversCurrentProductVersion({ sourceUpdatedAt: currentVersion }, null)).toBe(true);
  });

  it("returns false when check is missing or has no valid timestamp", () => {
    expect(checkCoversCurrentProductVersion(undefined, currentVersion)).toBe(false);
    expect(checkCoversCurrentProductVersion({}, currentVersion)).toBe(false);
    expect(checkCoversCurrentProductVersion({ sourceUpdatedAt: "invalid" }, currentVersion)).toBe(false);
  });

  it("recognizes equivalent REST offsets, GraphQL UTC and fractional-second formats in sameProductVersion", () => {
    expect(sameProductVersion("2026-09-30T03:00:00-05:00", currentVersion)).toBe(true);
    expect(sameProductVersion("2026-09-30T08:00:00Z", currentVersion)).toBe(true);
    expect(sameProductVersion("invalid", "invalid")).toBe(false);
    expect(sameProductVersion("2026-09-30T03:00:01-05:00", currentVersion)).toBe(false);
  });
});
