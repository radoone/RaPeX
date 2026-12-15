import { beforeEach, expect, it, vi } from "vitest";
import { loader } from "../app/routes/api.catalog-audit-status";

const { where, aggregate, state } = vi.hoisted(() => ({
  where: vi.fn(),
  aggregate: vi.fn(),
  state: { phase: "monitor", status: "processing", catalogProductCursor: "sku8", productsScanned: 8 },
}));
vi.mock("../app/shopify.server", () => ({
  authenticate: { admin: async () => ({ session: { shop: "demo.myshopify.com" } }) },
}));
vi.mock("../app/firestore.server", () => {
  const run = { get: (field: keyof typeof state) => state[field] };
  const ref = {
    collection: (name: string) => name === "products"
      ? { where }
      : { doc: () => ({ get: async () => run }) },
  };
  const root = { ref, data: () => ({
    initialScanRunId: "demo", initialScanStatus: "scanning", initialScanProductsImported: 12,
  }) };
  return { firestore: { collection: () => ({ doc: () => ({ get: async () => root }) }) } };
});

const read = async () => (await loader({
  request: new Request("https://example.test/"), params: {}, context: {},
} as Parameters<typeof loader>[0])).data;

beforeEach(() => {
  state.status = "processing";
  where.mockReset().mockReturnValue({ count: () => ({ get: aggregate }) });
  aggregate.mockReset().mockResolvedValue({ data: () => ({ count: 4 }) });
});

it("adds only the active page and leaves completion to the worker", async () => {
  expect(await read()).toMatchObject({ productsScanned: 12, status: "scanning" });
  expect(where).toHaveBeenCalledWith("initialAuditPage", "==", '["demo","sku8"]');
});
it("keeps the previous total if progress is unavailable", async () => {
  aggregate.mockRejectedValueOnce(new Error("offline"));
  expect((await read()).productsScanned).toBe(8);
});
it("never recounts the final page after the worker finishes", async () => {
  state.status = "completed";
  expect((await read()).productsScanned).toBe(8);
  expect(where).not.toHaveBeenCalled();
});
