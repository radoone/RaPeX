// Read-only acceptance check for a freshly installed dev store, before plan selection.
// Usage: node scripts/verify-first-install.mjs project-id zerorecall-install-qa.myshopify.com
import { Firestore } from "@google-cloud/firestore";
import assert from "node:assert/strict";

const [projectId, shop] = process.argv.slice(2);
assert.ok(projectId && /^zerorecall-[a-z0-9-]*qa[a-z0-9-]*\.myshopify\.com$/.test(shop), "Specify a project and a ZeroRecall QA shop");
const db = new Firestore({ projectId });
try {
  const ref = db.collection("merchants").doc(shop);
  const merchant = await ref.get();
  assert.ok(merchant.exists && !merchant.get("installationRetiredAt"), "Expected an installed QA merchant");
  assert.equal(merchant.get("initialScanStatus"), "completed");
  const count = async query => (await query.count().get()).data().count;
  const [runs, mail, coverage, pairs, checks] = await Promise.all([
    ref.collection("initial_catalog_runs").select("productsScanned", "productsImported", "status", "notifyFirstResult").limit(2).get(),
    ref.collection("email_notifications").where("type", "==", "first_catalog_result").select("attempts", "status").limit(2).get(),
    count(ref.collection("product_safety_coverage")),
    count(ref.collection("product_match_results")),
    count(ref.collection("checks")),
  ]);
  assert.equal(runs.size, 1, "Expected exactly one audit");
  const run = runs.docs[0];
  assert.equal(run.id, merchant.get("initialScanRunId"));
  assert.equal(run.get("status"), "completed");
  const products = run.get("productsImported");
  assert.ok(Number.isSafeInteger(products) && products > 0);
  assert.equal(run.get("productsScanned"), products);
  assert.equal(merchant.get("initialScanProductsScanned"), products);
  assert.equal(merchant.get("initialScanProductsImported"), products);
  assert.equal(merchant.get("freeScanUsed"), true);
  assert.equal(coverage, products);
  assert.equal(checks, products);
  assert.equal(merchant.get("subscriptionStatus"), "inactive");
  assert.equal(merchant.get("weeklySummaryEmails"), false);
  assert.equal(run.get("notifyFirstResult"), true);
  assert.equal(mail.size, 1, "Expected exactly one first-result notification");
  assert.equal(mail.docs[0].id, "first_catalog_result__" + run.id);
  assert.equal(mail.docs[0].get("status"), "delivered");
  assert.equal(mail.docs[0].get("attempts"), 1);
  const elapsedMs = merchant.get("initialScanCompletedAt").toMillis() - merchant.get("initialScanStartedAt").toMillis();
  assert.ok(elapsedMs >= 0);
  console.log(JSON.stringify({ audits: runs.size, products, coverage, checks, pairs, elapsedMs, delivered: mail.size }));
} finally {
  await db.terminate();
}
