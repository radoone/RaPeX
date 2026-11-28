import { initializeFirebaseAdmin, db } from "../firebase-admin.js";
import {
  extractContactEmail,
  fetchStoreCatalog,
  normalizePublicStoreDomain,
  scanPublicCatalogProducts,
} from "../public-store-scanner.js";
import { isVectorSnapshotEnabled } from "../safety-gate-vector-snapshot.js";

initializeFirebaseAdmin();

function printUsage(): void {
  console.log("Použitie:");
  console.log("  npm run scan -- <domena-obchodu.sk> [maxProduktov] [prahZhody] [--no-persist]");
  console.log("Príklad:");
  console.log("  npm run scan -- 4kidspoint.sk 250 80 --no-persist");
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

async function runGenericStoreScan() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    printUsage();
    return;
  }

  let persistLead = true;
  const positional: string[] = [];
  for (const arg of args) {
    if (arg === "--no-persist" || arg === "--dry-run") {
      persistLead = false;
      continue;
    }
    positional.push(arg);
  }

  const rawDomain = positional[0];
  if (!rawDomain) {
    printUsage();
    return;
  }

  const domain = normalizePublicStoreDomain(rawDomain);
  if (!domain) {
    console.error(`Neplatná alebo neverejná doména: ${rawDomain}`);
    process.exitCode = 1;
    return;
  }

  const maxProducts = Math.min(parsePositiveInt(positional[1], 250), 10000);
  const similarityThreshold = Math.min(
    100,
    Math.max(0, Number.isFinite(Number(positional[2])) ? Number(positional[2]) : 80),
  );

  console.log(`\n======================================================`);
  console.log(`🔍 SPUSTENIE RAPEX / SAFETY GATE AUDITU OBCHODU`);
  console.log(`• Doména:               ${domain}`);
  console.log(`• Max produktov:        ${maxProducts}`);
  console.log(`• Prah zhody (AI filter): >= ${similarityThreshold}%`);
  console.log(`• Zápis leadu do DB:    ${persistLead ? "áno (rapex_leads)" : "nie (--no-persist)"}`);
  console.log(`• Vektorový snapshot:   ${isVectorSnapshotEnabled() ? "aktívny (GCS + lokálna disk cache)" : "vypnutý (Firestore KNN)"}`);
  console.log(`======================================================\n`);

  const startTime = Date.now();
  const [rawProducts, contactEmail] = await Promise.all([
    fetchStoreCatalog(domain, maxProducts),
    extractContactEmail(domain),
  ]);
  const lead = await scanPublicCatalogProducts(
    domain,
    rawProducts,
    similarityThreshold,
    persistLead,
    contactEmail,
  );
  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log("\n======================================================");
  console.log(`📊 VÝSLEDOK AUDITU (${durationSec}s)`);
  console.log("======================================================");
  console.log(`• Doména:                 ${lead.domain}`);
  console.log(`• Kontaktný e-mail:       ${lead.contactEmail || "Nenájdený na webe"}`);
  console.log(`• Skontrolované produkty: ${lead.totalProductsScanned}`);
  console.log(`• Počet záchytov RAPEX:   ${lead.flaggedProductsCount}`);
  console.log(`• Závažné riziká (EÚ):    ${lead.seriousRiskCount}`);
  console.log(`• Najvyššia zhoda:        ${lead.highestSimilarity}%`);
  console.log(`• Lead Priority Score:    ${lead.leadScore} / 100 (${lead.priorityLevel})`);
  console.log(`• Zhrnutie:               ${lead.summary}`);

  if (lead.matches?.length > 0) {
    console.log(`\n📋 Nájdené rizikové produkty v obchode (prvých 10):`);
    lead.matches.slice(0, 10).forEach((m: any, idx: number) => {
      const w = m.result?.warnings?.[0] || {};
      console.log(`  ${idx + 1}. [${w.overallSimilarity || 0}% zhoda | ${w.riskLevel || "Riziko"}] ${m.productTitle}`);
      console.log(`     URL:   ${m.productUrl || `https://${domain}/products/${m.productId}`}`);
      console.log(`     RAPEX: ${w.message || w.reason || w.riskLegalProvision || "Porušenie smernice EÚ"}`);
    });
    if (lead.matches.length > 10) {
      console.log(`  ... a ďalších ${lead.matches.length - 10} produktov.`);
    }
  }

  if (persistLead) {
    const docSnap = await db.collection("rapex_leads").doc(encodeURIComponent(domain)).get();
    console.log(`\n• Stav vo Firestore (rapex_leads/${domain}): ${docSnap.exists ? "✅ Uložené" : "❌ Neuložené"}`);
  }
}

runGenericStoreScan().catch((error: unknown) => {
  console.error("Lokálny scan zlyhal:", error);
  process.exitCode = 1;
});
