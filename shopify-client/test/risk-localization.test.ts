import { createInstance } from "i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localizedResources } from "../app/locales";
import { loadCompleteLocale } from "../app/locales/complete-loader";
import { localizeRisk } from "../app/components/AlertBadge";

const { db, authenticate } = vi.hoisted(() => ({
  db: {
    safetyAlert: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      recordDecisions: vi.fn(),
      listDecisionEvents: vi.fn(),
    },
    safetyCheck: { findMany: vi.fn() },
    safetySetting: { findUnique: vi.fn() },
  },
  authenticate: { admin: vi.fn() },
}));

vi.mock("../app/merchant-db.server", () => ({ default: db }));
vi.mock("../app/shopify.server", () => ({ authenticate }));
vi.mock("../app/services/catalog-audit-session.server", () => ({
  mirrorOfflineSessionForCatalogAudit: vi.fn(),
}));
vi.mock("../app/services/review-evidence.server", () => ({
  withOfficialReferences: async (records: any[]) => records,
}));
vi.mock("../app/components", () => ({
  AlertTable: () => null,
  AlertDetailModal: () => null,
}));

import { getProductSafetyStatus } from "../app/services/product-safety-admin.server";
import { loader as alertsLoader } from "../app/routes/app.alerts";

async function createTranslator(language: string) {
  const i18n = createInstance();
  await i18n.init({
    resources: structuredClone(localizedResources),
    lng: language,
    fallbackLng: false,
  });
  const complete = await loadCompleteLocale(language);
  if (complete) {
    i18n.addResourceBundle(language, "translation", complete, true, true);
  }
  return i18n.t.bind(i18n);
}

describe("risk level localization and status resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("localizes Other risk levels and hazard types across Slovak, English, German, Czech and all 24 EU languages", async () => {
    const tSk = await createTranslator("sk");
    expect(localizeRisk("Other risk levels", tSk)).toBe("Iné riziko");
    expect(localizeRisk("other risk", tSk)).toBe("Iné riziko");
    expect(localizeRisk("Burns, Fire", tSk)).toBe("Popáleniny, Požiar");
    expect(localizeRisk("Health risk / other", tSk)).toBe("Zdravotné riziko");
    expect(localizeRisk("Unknown", tSk)).toBe("Riziko uvedené v Safety Gate");

    const tEn = await createTranslator("en");
    expect(localizeRisk("Other risk levels", tEn)).toBe("Other risk");
    expect(localizeRisk("other risk", tEn)).toBe("Other risk");

    const tDe = await createTranslator("de");
    expect(localizeRisk("Other risk levels", tDe)).toBe("Sonstiges Risiko");
    expect(localizeRisk("other risk", tDe)).toBe("Sonstiges Risiko");

    const tCs = await createTranslator("cs");
    expect(localizeRisk("Other risk levels", tCs)).toBe("Jiné riziko");
    expect(localizeRisk("other risk", tCs)).toBe("Jiné riziko");

    for (const language of Object.keys(localizedResources)) {
      const t = await createTranslator(language);
      const rendered = localizeRisk("Other risk levels", t);
      expect(rendered, language).toBeTruthy();
      expect(rendered, language).not.toContain("Safety risk levels");
    }
  });

  it("prefers checkResult risk level over unknown activeAlert.riskLevel in getProductSafetyStatus", async () => {
    db.safetyAlert.findFirst.mockResolvedValue({
      id: "alert-1",
      status: "active",
      reviewState: "needs_review",
      riskLevel: "unknown",
      warningsCount: 1,
      updatedAt: new Date("2026-12-16T08:00:00Z"),
      checkResult: JSON.stringify({
        warnings: [
          {
            riskLevel: "unknown",
            alertDetails: {
              fields: {
                level: "Other risk levels",
              },
            },
          },
        ],
      }),
    });
    db.safetyAlert.findMany.mockResolvedValue([]);
    db.safetyCheck.findMany.mockResolvedValue([]);

    const status = await getProductSafetyStatus("fixture.myshopify.com", "123");
    expect(status.riskLevel).toBe("Other risk levels");
  });

  it("expands ?riskLevel=other+risk in app.alerts loader to include Other risk levels", async () => {
    authenticate.admin.mockResolvedValue({
      session: { shop: "example.myshopify.com" },
      admin: {
        graphql: async () => ({ json: async () => ({ data: { nodes: [] } }) }),
      },
    });
    db.safetyAlert.findMany.mockResolvedValue([]);
    db.safetyAlert.count.mockResolvedValue(0);

    const url = new URL("https://example.com/app/alerts?riskLevel=other+risk");
    await (await alertsLoader({ request: new Request(url), url } as never)).data;

    expect(db.safetyAlert.findMany.mock.calls[0][0].where.riskLevel.in).toEqual(
      expect.arrayContaining(["other risk", "Other risk", "Other risk levels"]),
    );
  });
});
