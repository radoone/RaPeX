import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  webhook: vi.fn(),
  retire: vi.fn(),
  deleteRecord: vi.fn(),
  commit: vi.fn(),
  recursiveDelete: vi.fn(),
  readSharedRecords: vi.fn(),
}));

vi.mock("firebase-admin/firestore", () => ({
  FieldPath: {},
  FieldValue: { serverTimestamp: () => "server-timestamp" },
  Timestamp: class {},
}));
vi.mock("../app/shopify.server", () => ({
  authenticate: { webhook: mocks.webhook },
  invalidateWebhookRegistrationCache: vi.fn(),
}));
vi.mock("../app/services/catalog-products-cache.server", () => ({
  invalidateCatalogProductsCache: vi.fn(),
}));
vi.mock("../app/firestore.server", () => ({
  firestore: {
    collection: (collection: string) => ({
      doc: (id: string) => ({ path: `${collection}/${id}` }),
      where: (field: string, operator: string, value: string) => ({
        get: () => mocks.readSharedRecords(collection, field, operator, value),
      }),
    }),
    runTransaction: (operation: (transaction: unknown) => unknown) => operation({
      get: async () => ({ exists: true, get: () => undefined }),
      update: mocks.retire,
    }),
    batch: () => ({ delete: mocks.deleteRecord, commit: mocks.commit }),
    recursiveDelete: mocks.recursiveDelete,
  },
}));

const { purgeMerchantShopData } = await import("../app/merchant-db.server");
const { action: redact } = await import("../app/routes/webhooks.shop.redact");
const { action: uninstall } = await import("../app/routes/webhooks.app.uninstalled");
const shop = "example.myshopify.com";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.webhook.mockResolvedValue({ shop, topic: "SHOP_REDACT" });
  mocks.readSharedRecords.mockImplementation(async (collection: string) => ({
    docs: [{ ref: { path: `${collection}/shop-record` } }],
  }));
  mocks.commit.mockResolvedValue(undefined);
});

describe("Shopify merchant privacy cleanup", () => {
  it("retires the tenant before deleting its sessions, shared records and catalog", async () => {
    await purgeMerchantShopData(shop);
    expect(mocks.retire).toHaveBeenCalledWith(
      { path: `merchants/${shop}` },
      expect.objectContaining({ monitoringEntitled: false, subscriptionStatus: "inactive" }),
    );
    expect(mocks.readSharedRecords.mock.calls).toEqual([
      ["shopify_sessions", "shop", "==", shop],
      ["merchant_match_cache", "shop", "==", shop],
      ["email_notification_index", "shop", "==", shop],
    ]);
    expect(mocks.retire.mock.invocationCallOrder[0]).toBeLessThan(mocks.deleteRecord.mock.invocationCallOrder[0]);
    expect(mocks.commit.mock.invocationCallOrder[2]).toBeLessThan(mocks.recursiveDelete.mock.invocationCallOrder[0]);
    expect(mocks.recursiveDelete).toHaveBeenCalledWith({ path: `merchants/${shop}` });
  });

  it.each([redact, uninstall])("keeps the tenant retired and requests a retry on failed cleanup", async action => {
    mocks.commit.mockRejectedValueOnce(new Error("Temporary database failure"));
    const request = new Request("https://app.example/webhooks", { method: "POST" });
    const args = { request } as Parameters<typeof action>[0];

    expect((await action(args)).status).toBe(500);
    expect(mocks.retire).toHaveBeenCalledOnce();
    expect(mocks.recursiveDelete).not.toHaveBeenCalled();

    expect((await action(args)).status).toBe(200);
    expect(mocks.recursiveDelete).toHaveBeenCalledOnce();
  });
});
