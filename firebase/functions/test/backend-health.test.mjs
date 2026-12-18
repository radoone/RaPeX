import assert from "node:assert/strict";
import { test } from "node:test";
import { Timestamp } from "firebase-admin/firestore";
import { monitoringIsStale, safetyGateImportNeedsAttention } from "../lib/backend-health.js";

const now = Date.parse("2026-11-18T11:00:00Z");
const hoursAgo = (hours) => Timestamp.fromMillis(now - hours * 3_600_000);
const minutesAgo = (minutes) => Timestamp.fromMillis(now - minutes * 60_000);

test("a running Safety Gate import gets time to finish", () => {
  assert.equal(safetyGateImportNeedsAttention("IN_PROGRESS", minutesAgo(4), hoursAgo(24), now), false);
  assert.equal(safetyGateImportNeedsAttention("IN_PROGRESS", minutesAgo(15), undefined, now), false);
});

test("a stuck Safety Gate import or one with a missing start time needs attention", () => {
  assert.equal(safetyGateImportNeedsAttention("IN_PROGRESS", minutesAgo(16), hoursAgo(24), now), true);
  assert.equal(safetyGateImportNeedsAttention("IN_PROGRESS", undefined, hoursAgo(1), now), true);
});

test("a failed Safety Gate import needs attention even after a recent success", () => {
  assert.equal(safetyGateImportNeedsAttention("FAILURE", minutesAgo(4), hoursAgo(24), now), true);
  assert.equal(safetyGateImportNeedsAttention(undefined, undefined, hoursAgo(1), now), true);
});

test("a completed Safety Gate import keeps the 36-hour freshness threshold", () => {
  assert.equal(safetyGateImportNeedsAttention("SUCCESS", undefined, hoursAgo(36), now), false);
  assert.equal(safetyGateImportNeedsAttention("SUCCESS", undefined, hoursAgo(37), now), true);
  assert.equal(safetyGateImportNeedsAttention("SUCCESS", undefined, undefined, now), true);
});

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
