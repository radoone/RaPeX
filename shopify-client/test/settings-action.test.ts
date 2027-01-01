import { beforeEach, describe, expect, it, vi } from "vitest";
const { upsert, authenticateAdmin } = vi.hoisted(() => ({
  upsert: vi.fn(),
  authenticateAdmin: vi.fn(),
}));
vi.mock("../app/merchant-db.server", () => ({
  default: { safetySetting: { upsert } },
}));
vi.mock("../app/shopify.server", () => ({
  authenticate: { admin: authenticateAdmin },
}));
vi.mock("../app/services/billing.server", () => ({
  getBillingStatus: vi.fn(),
}));
vi.mock("../app/firestore.server", () => ({ firestore: {} }));
vi.mock("../app/services/monitoring-runs.server", () => ({ getRecentMonitoringRuns: vi.fn() }));
import { action } from "../app/routes/app.settings";
function request(email: string, notificationLanguage = "sk") {
  return new Request("https://example.com/app/settings?locale=de-DE", {
    method: "POST",
    body: new URLSearchParams({
      notificationEmail: email,
      immediateAlertEmails: "true",
      weeklySummaryEmails: "true",
      notificationLanguage,
      similarityThreshold: "70",
      autoDraftHighRisk: "false",
      excludeVendors: "Example",
      excludeTypes: "Gift Card",
    }),
  });
}
describe("settings form validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authenticateAdmin.mockResolvedValue({
      session: { shop: "example.myshopify.com" },
    });
  });
  it("does not save any preferences for an invalid notification email", async () => {
    const result: any = await action({ request: request("invalid") } as never);
    expect(result.init.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });
  it("saves the authenticated shop preferences and returns a visible saved state", async () => {
    const result = await action({
      request: request("owner@example.com"),
    } as never);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shop: "example.myshopify.com" },
        update: expect.objectContaining({
          similarityThreshold: 70,
          immediateAlertEmails: true,
          weeklySummaryEmails: true,
          notificationLanguage: "sk",
          notificationLanguageSource: "custom",
          excludeVendors: "Example",
        }),
      }),
    );
    expect((result as Response).headers.get("Location")).toBe(
      "/app/settings?saved=1",
    );
  });
  it("uses Shopify locale when notifications follow the application language", async () => {
    await action({ request: request("owner@example.com", "app") } as never);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({ notificationLanguage: "de", notificationLanguageSource: "app" }),
    }));
  });
  it("rejects oversized exclusion lists without saving settings", async () => {
    const oversized = new Request("https://example.com/app/settings", {
      method: "POST",
      body: new URLSearchParams({
        notificationEmail: "owner@example.com",
        immediateAlertEmails: "true",
        weeklySummaryEmails: "false",
        notificationLanguage: "en",
        similarityThreshold: "70",
        autoDraftHighRisk: "false",
        excludeVendors: "a".repeat(5001),
        excludeTypes: "",
      }),
    });
    const result: any = await action({ request: oversized } as never);
    expect(result.init.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });
});
