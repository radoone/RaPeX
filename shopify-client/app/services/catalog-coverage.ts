export type ProductCheckVersion = {
  sourceUpdatedAt?: string | null;
  checkedAt?: Date | string | null;
};

export function sameProductVersion(left: unknown, right: unknown): boolean {
  const first = typeof left === "string" ? Date.parse(left) : NaN;
  const second = typeof right === "string" ? Date.parse(right) : NaN;
  return Number.isFinite(first) && first === second;
}

function parseTimestamp(
  value: Date | string | null | undefined,
): number | null {
  if (value instanceof Date) {
    const parsed = value.getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/** A saved result covers the product until a subsequent scan replaces it. */
export function checkCoversCurrentProductVersion(
  check: ProductCheckVersion | undefined,
  _productUpdatedAt?: string | null,
): boolean {
  if (!check) return false;
  return (
    parseTimestamp(check.sourceUpdatedAt) !== null ||
    parseTimestamp(check.checkedAt) !== null
  );
}
