import { mergeSafetyResults } from "../lib/product-pair-cache.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createUnavailableAnalysisResult, parseAnalysisMatches, buildSafetyCheckResult } from '../lib/safety-gate-checker-results.js';
import { recallWithinThreshold } from '../lib/vector-recall.js';
import { selectMonitoringImages, prioritizeMonitoringImages } from '../lib/monitoring-images.js';
import { mapBounded, memoizeBounded } from '../lib/matching-work.js';
import { prepareMonitoringShortlist, processMonitoringProducts } from '../lib/monitoring-work.js';
import { loadSmallMonitoringCatalog } from '../lib/monitoring-small-catalog.js';
import { productSafetyFingerprint } from '../lib/product-safety-coverage.js';
import { createMonitoringProductCache, MONITORING_PRODUCT_FIELDS } from '../lib/monitoring-product-cache.js';
import { canApplyProductVersion, installationKey, isProductChangeSupersededByDeletion } from '../lib/product-lifecycle.js';
import { sourceFunction as fn, database, Timestamp, FieldValue, collections, logger } from './helpers/isolated-source.mjs';

const analysis = { mode: 'text-only', scoringMode: 'text-only', productImagesProvided: 0, productImagesUsed: 0, alertImagesUsed: 0, candidateAlertsConsidered: 1 };
const shop = 'example.myshopify.com', merchantPath = `merchants/${shop}`, productPath = `${merchantPath}/products/1`;
function fixture() {
  const db = database();
  db.rows.set(merchantPath, { shop, createdAt: Timestamp.fromMillis(1), subscriptionStatus: 'active', monitoringEntitled: true, subscriptionValidUntil: Timestamp.fromMillis(Date.now() + 3600000) });
  db.rows.set(productPath, { productId: '1', name: 'Example', sourceUpdatedAt: '2026-10-23T10:00:00Z', vector_text: FieldValue.vector([.1]) });
  return db;
}
const deps = db => ({ loadPublicMonitoringDocuments: async docs => docs.map(doc => { if (!doc.exists) throw Error("Source missing"); return { id: doc.id, data: doc.data() }; }), db, logger, FieldValue, Timestamp, FIRESTORE_COLLECTIONS: collections, createHash, installationKey, canApplyProductVersion,
  createMonitoringProductLoader: fn('merchant-monitoring', 'createMonitoringProductLoader', { db, FIRESTORE_COLLECTIONS: collections, createMonitoringProductCache, MONITORING_PRODUCT_FIELDS }),
});
const writer = (db, embedText = async () => [.2]) => fn('merchant-monitoring', 'upsertMerchantProduct', {
  ...deps(db), buildEmbeddingText: () => 'changed product', asVectorArray: value => value?.toArray(), embedText, embedImage: async () => undefined,
});
const input = { shop, productId: '1', productTitle: 'Changed', sourceUpdatedAt: '2026-10-23T10:01:00Z', product: { name: 'Changed', category: 'toys', description: 'Changed' } };

test('model unavailability and malformed output fail closed; a valid empty list remains valid', () => {
  assert.throws(() => createUnavailableAnalysisResult(analysis), /unavailable/);
  for (const text of ['broken', 'null', 'false', '[{}]', '[{"alertId":"A","overallSimilarity":"90"}]']) assert.throws(() => parseAnalysisMatches({ text }), /Invalid/);
  assert.deepEqual(parseAnalysisMatches({ text: '[]' }), []);
  assert.deepEqual(parseAnalysisMatches({ output: [], text: '' }), []);
  assert.throws(() => buildSafetyCheckResult([{ alertId: 'invented', overallSimilarity: 90 }], [], analysis), /unknown candidate/);
});

test('13 eligible alerts are all evaluated in batches no larger than 4', async () => {
  const sizes = [];
  let checker;
  checker = fn('safety-gate-checker', 'checkProductAgainstAlerts', {
    mapBounded, memoizeBounded, mergeSafetyResults,
    getProductImageUrls: () => [],
    prepareImageMedia: async () => null, readCachedMatchResult: async () => null,
    db: {}, capturePairCacheInstallation: async () => undefined, writePairMatchResults: async () => {}, readPairMatchResults: async () => [],
    buildComparisonPrompt: (_p, alerts) => { sizes.push(alerts.length); return ''; },
    analyzeProductMatches: async (product, alerts) => { sizes.push(alerts.length); return { warnings: [], isSafe: true, analysis }; },
    parseAnalysisMatches, buildSafetyCheckResult, writeCachedMatchResult: async () => {}, createUnavailableAnalysisResult,
    checkProductAgainstAlerts: (...args) => checker(...args),
  });
  const result = await checker(input.product, Array.from({ length: 13 }, (_, i) => ({ id: String(i) })));
  assert.deepEqual(sizes, [4, 4, 4, 1]);
  assert.equal(result.analysis.candidateAlertsConsidered, 13);
});

test('KNN expands past small caps and refuses success when the 1000 row boundary is saturated', async () => {
  const rows = Array.from({ length: 17 }, (_, i) => ({ distance: i < 16 ? .1 : .9 }));
  const limits = [];
  const result = await recallWithinThreshold({ initialLimit: 8, maxDistance: .38, fetch: async limit => { limits.push(limit); return rows.slice(0, limit); }, distance: row => row.distance });
  assert.equal(result.length, 16); assert.deepEqual(limits, [8, 32]);
  await assert.rejects(recallWithinThreshold({ initialLimit: 8, maxDistance: .38, fetch: async limit => Array.from({ length: limit }, () => .1), distance: n => n }), /saturated/);
});

test('missing vector indexes throw and deleted products never become candidates', async () => {
  const db = fixture();
  const finder = fn('merchant-monitoring', 'findCandidateProductsForAlert', { ...deps(db), recallWithinThreshold, MONITOR_TEXT_CANDIDATE_LIMIT: 8, MONITOR_IMAGE_CANDIDATE_LIMIT: 5, MATCHING_THRESHOLDS: { textDistance: .38, imageDistance: .35 } });
  db.indexFailure = true;
  await assert.rejects(finder(shop, { alert: { id: 'A' }, textVector: [1] }), /Missing vector index/);
  db.indexFailure = false; db.rows.get(productPath).deletedAt = Timestamp.now();
  assert.deepEqual(await finder(shop, { alert: { id: 'A' }, textVector: [1] }), []);
});

test('concurrent repeats create one finding; a new source creates another and preserves decisions', async () => {
  const db = fixture(), upsert = fn('merchant-monitoring', 'upsertAlertForProduct', deps(db));
  const params = { shop, productId: '1', productTitle: 'Example', resultJson: JSON.stringify({ warnings: [{ alertId: 'A', overallSimilarity: 90 }] }), riskLevel: 'Serious' };
  await Promise.all([upsert(params), upsert(params)]);
  let findings = [...db.rows.entries()].filter(([key]) => key.includes('/alerts/'));
  assert.equal(findings.length, 1);
  findings[0][1].status = 'dismissed'; findings[0][1].notes = 'Supplier evidence';
  await upsert(params);
  await upsert({ ...params, resultJson: JSON.stringify({ warnings: [{ alertId: 'B', overallSimilarity: 95 }] }) });
  findings = [...db.rows.values()].filter(row => row.checkResult);
  assert.equal(findings.length, 2);
  assert.equal(findings.find(row => row.sourceAlertId === 'A').status, 'dismissed');
  assert.equal(findings.find(row => row.sourceAlertId === 'A').notes, 'Supplier evidence');
  assert.equal(findings.find(row => row.sourceAlertId === 'B').status, 'active');
});

test('legacy reviewed evidence is preserved without creating a duplicate finding', async () => {
  const db = fixture();
  db.rows.set(`${merchantPath}/alerts/legacy`, { productId: '1', status: 'resolved', checkResult: JSON.stringify({ warnings: [{ alertId: 'A' }] }) });
  const upsert = fn('merchant-monitoring', 'upsertAlertForProduct', deps(db));
  await upsert({ shop, productId: '1', productTitle: 'Example', resultJson: JSON.stringify({ warnings: [{ alertId: 'A' }, { alertId: 'B' }] }), riskLevel: 'Serious' });
  assert.equal([...db.rows.values()].filter(row => row.checkResult).length, 2);
  assert.equal(db.rows.get(`${merchantPath}/alerts/legacy`).status, 'resolved');
});

test('failed embeddings never advance the source version and retry on the next call', async () => {
  const db = fixture(); let attempts = 0;
  const upsert = writer(db, async () => { attempts++; return undefined; });
  await assert.rejects(upsert(input), /embedding unavailable/);
  await assert.rejects(upsert(input), /embedding unavailable/);
  assert.equal(attempts, 2);
  assert.equal(db.rows.get(productPath).sourceUpdatedAt, '2026-10-23T10:00:00Z');
  assert.deepEqual(db.rows.get(productPath).vector_text.toArray(), [.1]);
});

test('a delete during embedding prevents a late product update and removes its image vector on a valid newer update', async () => {
  const db = fixture();
  await writer(db, async () => { db.rows.get(productPath).deletedAt = Timestamp.now(); db.rows.get(productPath).deletedSourceUpdatedAt = '2026-10-23T10:02:00Z'; return [.2]; })(input);
  assert.ok(db.rows.get(productPath).deletedAt);
  assert.equal(db.rows.get(productPath).sourceUpdatedAt, '2026-10-23T10:00:00Z');
  db.rows.get(productPath).vector_image = FieldValue.vector([.3]);
  await writer(db)({ ...input, sourceUpdatedAt: '2026-10-23T10:03:00Z' });
  assert.equal(db.rows.get(productPath).vector_image, undefined);
});

function handler(db, checkProductSafety) {
  return fn('merchant-monitoring', 'handleShopifyProductChangeTask', {
    ...deps(db), AI_CONFIG: { checkHistoryTtlDays: 90 },
    productChangeJobId: payload => `${payload.operation || 'upsert'}-${payload.sourceUpdatedAt}`,
    productChangeJobRef: (_shop, id) => db.doc(`${merchantPath}/product_change_jobs/${id}`),
    currentEntitlement: fn('merchant-monitoring', 'currentEntitlement', { Timestamp }),
    isProductChangeSupersededByDeletion, upsertMerchantProduct: writer(db), checkProductSafety,
    upsertAlertForProduct: fn('merchant-monitoring', 'upsertAlertForProduct', deps(db)),
    markMerchantProductDeleted: fn('product-deletion', 'markMerchantProductDeleted', { FieldValue, FieldPath: { documentId: () => '__name__' }, installationKey, canApplyProductVersion, sameProductVersion: (a,b) => Date.parse(a) === Date.parse(b) }),
  });
}
test('delete during model analysis remains deleted and writes no successful late check', async () => {
  const db = fixture(); let task;
  task = handler(db, async () => {
    await task({ operation: 'delete', shop, productId: '1', sourceUpdatedAt: '2026-10-23T10:02:00Z' });
    assert.ok(db.rows.get(productPath).deletedAt);
    return { isSafe: true, warnings: [], checkedAt: new Date().toISOString() };
  });
  await task({ ...input });
  assert.ok(db.rows.get(productPath).deletedAt);
  assert.equal(db.rows.get(productPath).vector_text, undefined);
  assert.equal([...db.rows.keys()].filter(key => key.includes('/checks/')).length, 0);
});

test('delete before first import creates a tombstone and blocks delayed updates', async () => {
  const db = fixture(); db.rows.delete(productPath);
  const task = handler(db, async () => { throw new Error('should not analyze'); });
  await task({ operation: 'delete', shop, productId: '1', sourceUpdatedAt: '2026-10-23T10:02:00Z' });
  await task(input);
  assert.ok(db.rows.get(productPath).deletedAt);
});

test('an in-flight product worker cannot recreate a purged tenant or its job', async () => {
  const db = fixture();
  const task = handler(db, async () => { db.rows.clear(); return { isSafe: true, warnings: [], checkedAt: new Date().toISOString() }; });
  await task(input);
  assert.equal(db.rows.size, 0);
});

function monitor(db, dateCandidates = [], check = async () => ({ isSafe: true, warnings: [], checkedAt: new Date().toISOString() })) {
  const normalize = fn('merchant-monitoring', 'normalizeAlertDate', { Timestamp });
  const run = fn('merchant-monitoring', 'runMerchantDeltaMonitoringForShop', {
    ...deps(db), prepareMonitoringShortlist, processMonitoringProducts, productSafetyFingerprint,
    loadSmallMonitoringCatalog,
    createMonitoringWorkStore: fn('monitoring-work', 'createMonitoringWorkStore', { ...deps(db), randomUUID: () => 'generation', Buffer }),
    getMonitorState: async () => db.rows.get(merchantPath), randomUUID: () => 'run',
    resolveMonitoringWindow: ({ currentState }) => ({ mode: 'delta', strategy: 'since-last-check', days: null, checkpointDate: normalize(currentState.lastRapexAlertDate) || new Date('2026-01-01'), checkpointRecordTimestamp: null }),
    loadRapexAlertCandidatesSince: async () => dateCandidates,
    loadMonitoringImages: fn('merchant-monitoring', 'loadMonitoringImages', { ...deps(db), selectMonitoringImages, normalizePictures: fields => fields?.pictures || [], asVectorArray: x => x?.toArray() }),
    prioritizeMonitoringImages,
    findCandidateProductsForAlert: fn('merchant-monitoring', 'findCandidateProductsForAlert', { ...deps(db), recallWithinThreshold, MONITOR_TEXT_CANDIDATE_LIMIT: 8, MONITOR_IMAGE_CANDIDATE_LIMIT: 5, MATCHING_THRESHOLDS: { textDistance: .38, imageDistance: .35 } }),
    toProductInput: x => x, checkProductAgainstAlerts: check, normalizeAlertDate: normalize,
    normalizeRapexAlert: (id, data) => ({ id, ...data }), asVectorArray: x => x?.toArray(),
    AI_CONFIG: { checkHistoryTtlDays: 90 }, monitoringTaskId: (_shop, id) => `check-${id}`,
    coerceString: x => typeof x === 'string' ? x : undefined,
    upsertAlertForProduct: fn('merchant-monitoring', 'upsertAlertForProduct', deps(db)),
    monitoringRunRef: (_shop, id, collection = 'monitoring_runs') => db.doc(`${merchantPath}/${collection}/${id}`),
    FieldPath: { documentId: () => '__name__' },
  });
  // These regression fixtures exercise explicit history/windowed page processing.
  // Current-state baseline/journal-only behavior has its own coverage tests.
  return params => run({ forceFullScan: true, ...params });
}
const candidate = i => ({ alert: { id: `A${i}`, meta: { alert_date: '2026-10-23T00:00:00Z', record_timestamp: String(i) }, fields: { pictures: [] } }, textVector: [1] });

test('monitoring retry reuses its prepared page and skips committed product checks', async () => {
  const db = fixture();
  for (const id of ['2','3']) db.rows.set(`${merchantPath}/products/${id}`, {...db.rows.get(productPath),productId:id});
  let fail=true; const calls=[];
  const check=async product=>{calls.push(product.productId);if(product.productId==='2'&&fail)throw Error('provider unavailable');return {isSafe:true,warnings:[],checkedAt:new Date().toISOString()};};
  await assert.rejects(monitor(db,[candidate(1)],check)({shop,runId:'resume'}),/provider unavailable/);
  assert.equal(db.rows.get(merchantPath).lastRapexAlertDocId,undefined);
  assert.equal([...db.rows.values()].filter(row=>row.completed?.productsScanned===1).length,1);
  fail=false;
  // A later query would return A99. Resume must finish the original A1 page.
  const summary=await monitor(db,[candidate(99)],check)({shop,runId:'resume'});
  assert.deepEqual(calls,['1','2','2','3']);
  assert.equal(summary.productsScanned,3);assert.equal(summary.checkpoint.lastRapexAlertDocId,'A1');
  assert.equal([...db.rows.keys()].filter(key=>key.includes('/checks/')).length,3);
});

test('finding creation before an interrupted product commit retains its original count on retry', async () => {
  const db=fixture(), transact=db.runTransaction;let fail=true;
  db.runTransaction=callback=>transact(transaction=>callback({...transaction,set:(ref,data,...rest)=>{
    if(fail&&ref.path.includes('/monitoring_work_products/')&&data.completed){fail=false;throw Error('interrupted after finding');}
    return transaction.set(ref,data,...rest);
  }}));
  const check=async()=>({isSafe:false,warnings:[{alertId:'A1',overallSimilarity:95}],checkedAt:new Date().toISOString()});
  await assert.rejects(monitor(db,[candidate(1)],check)({shop,runId:'finding-resume'}),/interrupted after finding/);
  const summary=await monitor(db,[],check)({shop,runId:'finding-resume'});
  assert.equal(summary.alertsCreated,1);assert.equal(summary.matchesFound,1);
  assert.equal([...db.rows.keys()].filter(key=>key.includes('/alerts/')).length,1);
});

test('missing index or AI failure cannot advance a monitoring checkpoint or write a successful check', async () => {
  for (const mode of ['index', 'model']) {
    const db = fixture(); db.indexFailure = mode === 'index';
    await assert.rejects(monitor(db, [candidate(1)], async () => { throw new Error('model unavailable'); })({ shop }));
    assert.equal(db.rows.get(merchantPath).lastMonitorStatus, 'FAILURE');
    assert.equal(db.rows.get(merchantPath).lastRapexAlertDocId, undefined);
    assert.equal([...db.rows.keys()].some(key => key.includes('/checks/')), false);
  }
});

test('a failed all-images read cannot advance monitoring or write a completed check', async () => {
  const db = fixture(), collection = db.collection;
  db.collection = path => path === 'rapex_alert_images' ? { where: () => ({ select: () => ({ get: async () => { throw Error('Image collection unavailable'); } }) }) } : collection(path);
  await assert.rejects(monitor(db, [candidate(1)])({ shop }), /Image collection unavailable/);
  assert.equal(db.rows.get(merchantPath).lastMonitorStatus, 'FAILURE');
  assert.equal(db.rows.get(merchantPath).lastRapexAlertDocId, undefined);
  assert.equal([...db.rows.keys()].some(key => key.includes('/checks/')), false);
});

test('monitoring passes every eligible candidate and keeps the page incomplete at its boundary', async () => {
  const db = fixture(); let evaluated = 0;
  const summary = await monitor(db, Array.from({ length: 13 }, (_, i) => candidate(i)), async (_p, alerts) => { evaluated += alerts.length; return { isSafe: true, warnings: [], checkedAt: new Date().toISOString() }; })({ shop, limit: 13 });
  assert.equal(evaluated, 13); assert.equal(summary.hasMore, true);
  assert.equal(db.rows.get(merchantPath).lastMonitorStatus, 'IN_PROGRESS');
});

test('history/windowed audits keep their checkpoint separate from daily monitoring', async () => {
  const db = fixture(), oldCheckpoint = Timestamp.fromDate(new Date('2026-10-20T00:00:00Z'));
  db.rows.get(merchantPath).lastRapexAlertDate = oldCheckpoint;
  await monitor(db, [candidate(1)])({ shop, checkpointScope: 'catalog-test' });
  assert.equal(db.rows.get(merchantPath).lastRapexAlertDate, oldCheckpoint);
  assert.equal(db.rows.get(`${merchantPath}/monitor_checkpoints/catalog-test`).lastRapexAlertDocId, 'A1');
});

test('corrections to old publications are monitored through the change journal', async () => {
  const db = fixture(); let evaluated = 0;
  db.rows.get(merchantPath).monitoringBaselineAt = Timestamp.fromMillis(1);
  db.rows.set('rapex_changes/2026-10-23_revision-A', { alertId: 'old-A', changedAt: Timestamp.now() });
  db.rows.set('rapex_alerts/old-A', { meta: { alert_date: '2020-01-01T00:00:00Z', record_timestamp: '2026-10-23T00:00:00Z' }, fields: {}, vector_text: FieldValue.vector([1]) });
  await monitor(db, [], async (_p, alerts) => { evaluated += alerts.length; return { isSafe: true, warnings: [], checkedAt: new Date().toISOString() }; })({ shop, forceFullScan: false });
  assert.equal(evaluated, 1);
  assert.equal(db.rows.get(merchantPath).lastRapexChangeId, '2026-10-23_revision-A');
  assert.equal(db.rows.get(merchantPath).lastRapexAlertDocId, null);
});

test('delta requires a successful baseline and never silently starts a full history scan', async () => {
  const db = fixture();
  await assert.rejects(monitor(db, [], async () => { throw Error('unexpected model call'); })({ shop, forceFullScan: false }), /baseline/);
  assert.equal([...db.rows.keys()].some(key => key.includes('/checks/')), false);
});

function journalAfter(db) {
  const original = db.collection;
  const starts = [];
  db.collection = path => {
    if (path !== 'rapex_changes') return original(path);
    let after, cap = Infinity;
    const query = { orderBy: () => query, startAfter: (...values) => { after = values; starts.push(values); return query; },
      limit: n => { cap = n; return query; }, get: async () => {
        const all = (await original(path).get()).docs;
        const docs = all.filter(doc => !after || doc.get('changedAt') > after[0] ||
          (doc.get('changedAt').valueOf() === after[0].valueOf() && after.length > 1 && doc.id > after[1])).slice(0, cap);
        return { docs, size: docs.length, empty: !docs.length };
      } };
    return query;
  };
  return starts;
}

test('current-state baseline excludes historical imports even when an old change cursor remains', async () => {
  const db = fixture(); const starts = journalAfter(db);
  Object.assign(db.rows.get(merchantPath), { monitoringBaselineAt: Timestamp.fromMillis(2000), lastRapexChangeAt: Timestamp.fromMillis(1000), lastRapexChangeId: 'old' });
  for (const [id, at] of [['old', 1500], ['new', 2500]]) {
    db.rows.set(`rapex_changes/${id}`, { alertId: id, changedAt: Timestamp.fromMillis(at) });
    db.rows.set(`rapex_alerts/${id}`, { meta: { alert_date: '2010-01-01' }, fields: {}, vector_text: FieldValue.vector([1]) });
  }
  const matched = [];
  const summary = await monitor(db, [candidate('should-not-read-publication-pages')], async (_p, alerts) => {
    matched.push(...alerts.map(a => a.id)); return { isSafe: true, warnings: [], checkedAt: new Date().toISOString() };
  })({ shop, forceFullScan: false });
  assert.equal(starts[0][0].toMillis(), 2000);
  assert.equal(summary.mode, 'delta');
  assert.equal(summary.window.strategy, 'since-last-check');
  assert.equal(summary.window.checkpointDate, Timestamp.fromMillis(2000).toDate().toISOString());
  assert.deepEqual(matched, ['new']);
  assert.equal(db.rows.get(merchantPath).lastRapexChangeId, 'new');
});

test('a product already covering a journal change is not sent to AI again', async () => {
  const db = fixture(); journalAfter(db);
  db.rows.get(merchantPath).monitoringBaselineAt = Timestamp.fromMillis(1000);
  const stored = db.rows.get(productPath);
  stored.safetyCoverage = { fingerprint: productSafetyFingerprint(stored), installation: installationKey(db.rows.get(merchantPath)), coveredThrough: Timestamp.fromMillis(3000) };
  db.rows.set('rapex_changes/new', { alertId: 'A', changedAt: Timestamp.fromMillis(2000) });
  db.rows.set('rapex_alerts/A', { meta: {}, fields: {}, vector_text: FieldValue.vector([1]) });
  const summary = await monitor(db, [], async () => { throw Error('unexpected repeat AI work'); })({ shop, forceFullScan: false });
  assert.equal(summary.productsScanned, 0);
  assert.equal(db.rows.get(merchantPath).lastRapexChangeId, 'new');
});

test('changed Safety Gate facts re-embed and publish a revision; unchanged imports reuse vectors', async () => {
  const db = database(); let embeddings = 0;
  const ingest = fn('safety-gate-weekly-loader', 'ingestWeeklyNotification', {
    ...deps(db), parseReportDate: value => new Date(value),
    buildWeeklyAlertFields: data => ({ name: data.name, pictures: [] }),
    findExistingAlertDocId: async () => db.rows.has('rapex_alerts/A') ? 'A' : undefined,
    buildEmbeddingText: data => data.title, embedText: async () => { embeddings++; return [.2]; },
    embedImage: async () => undefined,
  });
  const notification = { caseNumber: 'A12', name: 'Original', reportDate: '2020-01-01', pictures: [] };
  const actualId = createHash('sha1').update('ec-safety-gate-A12').digest('hex');
  await ingest(notification);
  db.rows.set('rapex_alerts/A', db.rows.get(`rapex_alerts/${actualId}`));
  const unchanged = await ingest(notification);
  assert.equal(unchanged.updated, false); assert.equal(embeddings, 1);
  await ingest({ ...notification, name: 'Corrected model' });
  assert.equal(embeddings, 2);
  assert.equal(db.rows.get('rapex_alerts/A').fields.name, 'Corrected model');
  assert.ok([...db.rows.values()].some(row => row.alertId === 'A'));
});

test('imports require a live installation and cannot recreate a missing tenant', async () => {
  const db = fixture(); db.rows.clear();
  await assert.rejects(writer(db)(input), /missing or retired/);
  assert.equal(db.rows.size, 0);
});

test('retiring an installation fences an in-flight worker before recursive deletion', async () => {
  const db = fixture();
  await handler(db, async () => {
    db.rows.get(merchantPath).installationRetiredAt = Timestamp.now();
    return { isSafe: false, warnings: [{ alertId: 'A' }], checkedAt: new Date().toISOString() };
  })(input);
  assert.equal([...db.rows.keys()].some(key => key.includes('/checks/') || key.includes('/alerts/')), false);
});

test('global source retrieval keeps a bounded shortlist and propagates provider failures', async () => {
  let broken = false, calls = 0;
  const retrieve = fn('safety-gate-checker-retrieval', 'retrieveAlertsWithRag', {
    retrieveAlertsByGtins: async () => [],
    retrieveAlertsFromCachedVectors: async () => null, ensureTextRetriever: () => ({}), ensureImageRetriever: () => null,
    buildEmbeddingText: () => 'Specific model', RAG_TEXT_LIMIT: 12, RAG_IMAGE_LIMIT: 6,
    getProductImageUrls: () => [], MATCHING_THRESHOLDS: { textDistance: .38 },
    normalizeRetrieverDocument: (doc, channel) => ({ ...doc, [`${channel}Distance`]: doc.distance }), hydrateAlertsIfMissing: async rows => rows,
    functionsAi: { retrieve: async ({ options }) => {
      calls++; if (broken) throw new Error('retrieval provider unavailable');
      return Array.from({ length: options.limit }, (_, id) => ({ id: String(id), distance: .1 }));
    } },
  });
  const rows = await retrieve(input.product);
  assert.equal(rows.length, 3); assert.equal(calls, 1);
  broken = true;
  await assert.rejects(retrieve(input.product), /provider unavailable/);
});

test('daily monitoring applies the merchant-root review threshold', async () => {
  const db = fixture(); db.rows.get(merchantPath).similarityThreshold = 90;
  const summary = await monitor(db, [candidate(1)], async () => ({ isSafe: false, warnings: [{ alertId: 'A1', overallSimilarity: 80 }], checkedAt: new Date().toISOString() }))({ shop });
  assert.equal(summary.matchesFound, 0);
  assert.equal([...db.rows.keys()].some(key => key.includes('/alerts/')), false);
});

test('a source photograph alone cannot produce a merchant-image similarity score', () => {
  const alert = { id: 'A', meta: { recordid: 'A', alert_date: '', ingested_at: '' }, fields: { name: 'Example', level: 'High' } };
  const result = buildSafetyCheckResult([{ alertId: 'A', textSimilarity: 90, imageSimilarity: 99 }], [alert], { ...analysis, mode: 'with-image', scoringMode: 'image-first', productImagesUsed: 0, alertImagesUsed: 1 });
  assert.equal(result.warnings[0].overallSimilarity, 90);
  assert.equal(result.warnings[0].imageSimilarity, undefined);
  assert.equal(result.warnings[0].scoreBreakdown.visualWeight, 0);
  assert.equal(result.analysis.scoringMode, 'text-only');
});

test('global retrieval preserves official evidence and source revisions for cache invalidation', () => {
  const normalize = fn('safety-gate-checker-retrieval', 'normalizeRetrieverDocument', { normalizeTimestamp: value => String(value || ''), normalizePictures: fields => fields.pictures || [] });
  const first = normalize({ metadata: { meta: { recordid: 'A', alert_date: '2020-01-01', record_timestamp: '2026-10-22' }, fields: { caseNumber: 'SR/12345/26', category: 'Toys', name: 'Example', type_numberOfModel: 'M1', url: 'https://ec.europa.eu/safety-gate-alerts/record/A' }, distance: .1 } });
  assert.equal(first.fields.caseNumber, 'SR/12345/26');
  assert.equal(first.fields.type_numberOfModel, 'M1');
  assert.equal(first.fields.url, 'https://ec.europa.eu/safety-gate-alerts/record/A');
  const text = normalize({ metadata: { id: 'A', distance: .12 } }, 'text');
  const image = normalize({ metadata: { alertId: 'A', distance: .18, imageUrl: 'https://example.com/A.jpg' } }, 'image');
  assert.equal(text.textDistance, .12);
  assert.equal(text.imageDistance, undefined);
  assert.equal(image.imageDistance, .18);
  assert.equal(image.textDistance, undefined);
  const merge = fn('safety-gate-checker-retrieval', 'mergeImageRecall');
  const merged = [text]; merge(merged, image);
  assert.equal(merged[0].textDistance, .12);
  assert.equal(merged[0].imageDistance, .18);
  const signature = fn('safety-gate-checker', 'buildAlertSignature', { normalizePictures: fields => fields?.pictures || [], hashValue: value => createHash('sha256').update(JSON.stringify(value)).digest('hex') });
  assert.notEqual(signature([first]), signature([{ ...first, meta: { ...first.meta, record_timestamp: '2026-10-23' } }]));
});

test('monitoring progress cannot recreate an orphaned run after the tenant is purged', async () => {
  const db = fixture(), transact = db.runTransaction;
  let purged = false;
  db.runTransaction = async callback => {
    const result = await transact(callback);
    if (!purged && [...db.rows.keys()].some(key => key.includes('/checks/'))) { purged = true; db.rows.clear(); }
    return result;
  };
  await assert.rejects(monitor(db, [candidate(1)])({ shop, runId: 'purged-progress' }), /installation changed/);
  assert.equal(purged, true);
  assert.equal(db.rows.size, 0);
});


test('small-catalog monitoring bypasses KNN indexes but preserves decisions and version-fenced checks', async () => {
  const db = fixture();db.indexFailure = true;
  let calls = 0;
  const summary = await monitor(db, Array.from({ length: 16 }, (_, i) => candidate(i)), async (_product, alerts) => {
    calls++; assert.equal(alerts.length, 16);
    return { isSafe: true, warnings: [], checkedAt: new Date().toISOString() };
  })({ shop, runId: 'small-catalog' });
  assert.equal(calls, 1);assert.equal(summary.productsScanned, 1);
  assert.equal([...db.rows.keys()].filter(key => key.includes('/checks/')).length, 1);
  assert.equal(db.rows.get(merchantPath).lastMonitorStatus, 'SUCCESS');
  // The prepared page must not retain merchant vector copies.
  const saved = [...db.rows.entries()].find(([key]) => key.includes('/monitoring_work_products/'))[1];
  assert.equal(JSON.stringify(saved).includes('vector_text'), false);
});
