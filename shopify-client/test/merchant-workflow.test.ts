import { describe, expect, it } from "vitest";
import { catalogCheckStates, pendingAutomaticProductIds } from "../app/services/catalog-state";
import { monitoringState } from "../app/services/monitoring-state";
import {
  officialRiskDetails,
  officialSource,
  parseEvidence,
  isWaitingForSupplier,
  decisionKey,
  formatActorId,
} from "../app/services/review-evidence";
import {
  reviewFilters,
  matchesReviewFilters,
  summarizeReviewStatuses,
} from "../app/services/review-records";
import { exclusionPreview } from "../app/services/exclusion-preview";
import { getAlertDecisionTransition } from "../app/services/alert-decision";
import { localizedResources } from "../app/locales";

describe("one current-version rule across the merchant catalog", () => {
  const version = "2026-10-23T08:00:00Z";
  it("partitions current, changed and never checked products without counting a stale success as current", () => {
    const products = ["1", "2", "3"].map((id) => ({
      id: `gid://shopify/Product/${id}`,
      updatedAt: version,
    }));
    const states = catalogCheckStates(products, [
      { productId: "1", sourceUpdatedAt: version, isSafe: false },
      { productId: "2", checkedAt: "2026-10-20T08:00:00Z", isSafe: true },
    ]);
    expect(
      Object.values(states).filter((item) => item.state !== "current"),
    ).toHaveLength(2);
    expect(states["2"].state).toBe("changed");
    expect(states["3"].state).toBe("unchecked");
    expect(states["1"].current?.isSafe).toBe(false);
  });
  it("normalizes Shopify IDs and excludes checks for deleted catalog products", () => {
    const states = catalogCheckStates(
      [{ id: "1", updatedAt: version }],
      [
        { productId: "gid://shopify/Product/1", sourceUpdatedAt: version },
        { productId: "deleted", sourceUpdatedAt: version },
      ],
    );
    expect(Object.keys(states)).toEqual(["1"]);
    expect(states["1"].state).toBe("current");
  });
});

describe("truthful monitoring status", () => {
  const billing = {
    developmentBypass: false,
    billingVerified: true,
    hasActivePayment: true,
  };
  it.each(["SUCCESS", "completed", "IN_PROGRESS", "FAILURE"])(
    "never announces active monitoring when billing is unverified, even after %s",
    (status) => {
      expect(
        monitoringState({ ...billing, billingVerified: false }, status),
      ).toBe("unverified");
    },
  );
  it("distinguishes development preview, expired access and queued work", () => {
    expect(
      monitoringState({ ...billing, developmentBypass: true }, "SUCCESS"),
    ).toBe("preview");
    expect(
      monitoringState(
        { ...billing, validUntil: "2026-10-20" },
        "SUCCESS",
        Date.parse("2026-10-23"),
      ),
    ).toBe("paused");
    expect(monitoringState(billing, "queued")).toBe("processing");
    expect(monitoringState(billing, "FAILURE")).toBe("failed");
    expect(monitoringState(billing, "SUCCESS")).toBe("enabled");
    expect(monitoringState(billing, null, Date.now(), null)).toBe("unknown");
  });
  it("flags stale completed monitoring without masking billing or live work", () => {
    const now = Date.parse("2026-10-26T10:00:00Z");
    const old = "2026-10-21T01:18:49Z";
    expect(monitoringState(billing, "completed", now, old)).toBe("delayed");
    expect(
      monitoringState(billing, "SUCCESS", now, "2026-10-24T10:00:00Z"),
    ).toBe("enabled");
    expect(monitoringState(billing, "processing", now, old)).toBe("processing");
    expect(
      monitoringState(
        { ...billing, hasActivePayment: false },
        "completed",
        now,
        old,
      ),
    ).toBe("paused");
    expect(
      monitoringState(
        { ...billing, developmentBypass: true },
        "completed",
        now,
        old,
      ),
    ).toBe("preview");
    expect(monitoringState(billing, "FAILURE", now, old)).toBe("failed");
    expect(monitoringState(billing, "SUCCESS", now, "invalid")).toBe("enabled");
  });
  it("treats recently activated subscriptions as starting until first scheduled run or after reactivation", () => {
    const now = Date.parse("2026-11-25T22:00:00Z");
    const activatedRecently = "2026-11-25T21:50:00Z";
    const activatedLongAgo = "2026-11-20T10:00:00Z";
    const oldAudit = "2026-11-01T10:00:00Z";
    const oldRun = "2026-11-15T02:47:00Z";
    expect(
      monitoringState(
        { ...billing, subscriptionActivatedAt: activatedRecently },
        null,
        now,
        null,
        oldAudit,
      ),
    ).toBe("starting");
    expect(
      monitoringState(
        { ...billing, subscriptionActivatedAt: activatedLongAgo },
        null,
        now,
        null,
        oldAudit,
      ),
    ).toBe("unknown");
    expect(
      monitoringState(
        { ...billing, subscriptionActivatedAt: activatedRecently },
        "completed",
        now,
        oldRun,
      ),
    ).toBe("starting");
  });
});

describe("official source evidence", () => {
  it("does not turn internal IDs or untrusted URLs into an official reference", () => {
    expect(
      officialSource({
        alert_number: "abcdef12-1234-4567-abcd-123456789012",
        url: "https://ec.europa.eu.evil.example/alert",
        reference: "javascript:alert(1)",
      }),
    ).toEqual({ caseNumber: null, url: null });
  });
  it("uses actual case numbers and validated Commission URLs", () => {
    expect(
      officialSource({
        caseNumber: "SR/00665/26",
        url: "https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10098073",
      }).caseNumber,
    ).toBe("SR/00665/26");
    expect(officialSource({ url: "http://ec.europa.eu/alert" }).url).toBeNull();
    expect(parseEvidence("broken").caseNumber).toBeNull();
    expect(
      officialSource({
        alert_number: "29e15f96041ca7c4614319be88a3c24c99873ea0",
      }).caseNumber,
    ).toBeNull();
  });
});

describe("decision history preserves meaning", () => {
  it("keeps supplier follow-up open and recognizes legacy pending records", () => {
    const transition = getAlertDecisionTransition({
      action: "resolve",
      resolutionType: "contacted_supplier",
      actorId: "test",
    });
    expect(transition.status).toBe("active");
    expect(isWaitingForSupplier(transition)).toBe(true);
    expect(
      isWaitingForSupplier({
        status: "active",
        resolutionType: "contacted_supplier",
      }),
    ).toBe(true);
    expect(
      isWaitingForSupplier({
        status: "resolved",
        resolutionType: "contacted_supplier",
      }),
    ).toBe(false);
  });
  it("distinguishes new match-not-confirmed outcomes from historical safety assertions", () => {
    expect(decisionKey("verified_safe")).toBe("resolveActions.verifiedSafe");
    expect(decisionKey("match_not_confirmed")).toBe(
      "workspace.matchNotConfirmed",
    );
    expect(
      getAlertDecisionTransition({
        action: "resolve",
        resolutionType: "match_not_confirmed",
        actorId: "test",
      }).resolutionType,
    ).toBe("match_not_confirmed");
    expect(decisionKey(null)).toBe("workspace.notRecorded");
  });
});

describe("report scope and exclusions", () => {
  it("rejects invalid dates and applies an inclusive end day to preview and export", () => {
    expect(
      reviewFilters(
        new URL("https://example.com/?from=2026-02-31&status=other"),
      ),
    ).toMatchObject({ from: "", to: "", status: "", dateBasis: "findings" });
    const filters = reviewFilters(
      new URL(
        "https://example.com/?from=2026-10-01&to=2026-10-23&status=active&timeZone=UTC",
      ),
    );
    expect(
      matchesReviewFilters(
        { status: "active", createdAt: "2026-10-23T23:59:59Z" },
        filters,
      ),
    ).toBe(true);
    expect(
      matchesReviewFilters(
        { status: "resolved", createdAt: "2026-10-23T12:00:00Z" },
        filters,
      ),
    ).toBe(false);
    expect(
      matchesReviewFilters(
        { status: "active", createdAt: "2026-10-24T00:00:00Z" },
        filters,
      ),
    ).toBe(false);
  });
  it("counts each excluded product once and requires complete case-insensitive vendor/type equality", () => {
    const products = [
      { id: "1", vendor: " ACME ", productType: "Toys" },
      { id: "2", vendor: "Acme Europe", productType: "Other" },
    ];
    expect(
      exclusionPreview(products, "acme", "toys").map((item) => item.id),
    ).toEqual(["1"]);
  });
  it("keeps all 24 EU languages with translated primary workflow actions", () => {
    expect(Object.keys(localizedResources)).toHaveLength(24);
    for (const resource of Object.values(localizedResources)) {
      const workspace = resource.translation.workspace as Record<
        string,
        unknown
      >;
      expect(workspace.compare).toBeTruthy();
      expect(workspace.changed).toBeTruthy();
      expect(workspace.saveChanges).toBeTruthy();
    }
  });
  it("strips session prefixes from actor IDs for merchant-facing history and audit exports", () => {
    expect(formatActorId("offline_rozlicnytovar.myshopify.com")).toBe(
      "rozlicnytovar.myshopify.com",
    );
    expect(formatActorId("online_rozlicnytovar.myshopify.com")).toBe(
      "rozlicnytovar.myshopify.com",
    );
    expect(formatActorId(undefined, "merchant")).toBe("merchant");
  });
});

it("keeps a legacy market withdrawal out of the official risk description", () => {
  const danger = "Category of measure(s): Withdrawal of the product from the market";
  const risk = "The phthalate may harm the health of children.";
  expect(officialRiskDetails({ danger, risk_legal_provision: risk + "\r\n\r\nAccording to the REACH Regulation..." }))
    .toEqual({ danger: risk, measures: danger });
  expect(officialRiskDetails({ danger, risk_legal_provision: "The product does not comply with the regulation." }))
    .toEqual({ danger: "", measures: danger });
  expect(officialRiskDetails({ danger: risk, measures: "Withdrawal" }))
    .toEqual({ danger: risk, measures: "Withdrawal" });
});

it("removes a legacy null prefix while retaining official risk text", () => {
  const risk = "The product poses a chemical risk.";
  expect(officialRiskDetails({ danger: `null ${risk}`, measures: "Withdrawal" }))
    .toEqual({ danger: risk, measures: "Withdrawal" });
  expect(officialRiskDetails({ danger: "null", alert_description: risk }).danger).toBe(risk);
  expect(officialRiskDetails({ danger: "Nullification of the test result." }).danger)
    .toBe("Nullification of the test result.");
});

it("recognizes only a live automatic job for the current product version and installation", () => {
  const now = Date.parse("2026-11-18T10:00:00Z");
  const version = "2026-11-18T09:30:00Z";
  const products = ["queued", "changed", "old-installation", "exhausted", "stalled", "completed"].map(id => ({ id, updatedAt: version }));
  const job = { sourceUpdatedAt: version, createdAt: now - 60_000, updatedAt: now - 60_000 };
  expect(pendingAutomaticProductIds(products, [
    { ...job, productId: "queued", status: "queued" },
    { ...job, productId: "changed", status: "processing", sourceUpdatedAt: "2026-11-18T08:00:00Z" },
    { ...job, productId: "old-installation", status: "queued", createdAt: now - 120_000 },
    { ...job, productId: "exhausted", status: "retrying", attemptCount: 8 },
    { ...job, productId: "stalled", status: "processing", updatedAt: now - 34 * 60_000 },
    { ...job, productId: "completed", status: "completed" },
  ], now, now - 90_000)).toEqual(["queued"]);
});

it("keeps supplier waits separate and filters both kinds of closed findings", () => {
  const records = [
    { status: "active" },
    { status: "active", resolutionType: "contacted_supplier" },
    { status: "resolved" },
    { status: "dismissed" },
  ];
  expect(summarizeReviewStatuses(records)).toEqual({ needsReview: 1, waiting: 1, closed: 2 });
  const filters = { from: "", to: "", status: "" };
  expect(records.filter(record => matchesReviewFilters(record, { ...filters, status: "active" }))).toHaveLength(2);
  expect(records.filter(record => matchesReviewFilters(record, { ...filters, status: "needs_review" }))).toEqual([records[0]]);
  expect(records.filter(record => matchesReviewFilters(record, { ...filters, status: "waiting_for_supplier" }))).toEqual([records[1]]);
  expect(records.filter(record => matchesReviewFilters(record, { ...filters, status: "closed" }))).toEqual(records.slice(2));
});

it("keeps unsubstantiated historical photo claims and repeated risk text out of evidence", async () => {
  const { photoReviewClues, distinctLegalProvision } = await import("../app/services/review-evidence");
  const saved = "The model scored similarity between the supplied product and alert photographs at 95%. Model-reported details to verify in both photographs: blue seam; square clip. Verify the actual product identifiers and affected batch against the official notice.";
  expect(photoReviewClues(saved, false)).toEqual([]);
  expect(photoReviewClues("Visuals confirm the product and packaging identity.", true)).toEqual([]);
  expect(photoReviewClues(saved, true)).toEqual(["blue seam", "square clip"]);
  expect(distinctLegalProvision("null Risk text", "Risk text")).toBe("");
  expect(distinctLegalProvision("null Risk text\nDirective", "Risk text")).toBe("Directive");
});
