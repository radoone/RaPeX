import assert from "node:assert/strict";
import { test } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { entitlementIsExpired, monitoringIsStale } from "../lib/backend-health.js";

const now = Date.parse("2026-11-18T11:00:00Z");
const hoursAgo = (hours) => Timestamp.fromMillis(now - hours * 3_600_000);

test("shops without a monitoring baseline are not flagged as stale", () => {
  assert.equal(monitoringIsStale(null, hoursAgo(48), hoursAgo(48), now, null), false);
  assert.equal(monitoringIsStale(hoursAgo(72), hoursAgo(72), hoursAgo(1), now, undefined), false);
});

test("a first monitoring run has time to reach the daily schedule", () => {
  assert.equal(monitoringIsStale(null, null, hoursAgo(1), now, hoursAgo(48)), false);
  assert.equal(monitoringIsStale(null, hoursAgo(25), hoursAgo(1), now, hoursAgo(48)), false);
  assert.equal(monitoringIsStale(null, hoursAgo(120), hoursAgo(1), now, hoursAgo(10)), false);
});

test("hourly billing verification does not perpetually defer the first run alert", () => {
  assert.equal(monitoringIsStale(null, hoursAgo(37), hoursAgo(1), now, hoursAgo(48)), true);
  assert.equal(monitoringIsStale(null, hoursAgo(120), hoursAgo(1), now, hoursAgo(37)), true);
  assert.equal(monitoringIsStale(null, null, null, now, hoursAgo(48)), true);
});

test("completed runs retain the normal freshness threshold", () => {
  assert.equal(monitoringIsStale(hoursAgo(37), hoursAgo(1), hoursAgo(1), now, hoursAgo(48)), true);
  assert.equal(monitoringIsStale(hoursAgo(1), null, null, now, hoursAgo(48)), false);
});

test("entitlement expiration allows a 2-hour grace window for billing cycle rollover", () => {
  assert.equal(entitlementIsExpired(null, now), true);
  assert.equal(entitlementIsExpired(undefined, now), true);
  assert.equal(entitlementIsExpired(Timestamp.fromMillis(now + 60_000), now), false);
  assert.equal(entitlementIsExpired(hoursAgo(1), now), false);
  assert.equal(entitlementIsExpired(Timestamp.fromMillis(now - 119 * 60_000), now), false);
  assert.equal(entitlementIsExpired(Timestamp.fromMillis(now - 2 * 3_600_000 - 1), now), true);
  assert.equal(entitlementIsExpired(hoursAgo(3), now), true);
});
