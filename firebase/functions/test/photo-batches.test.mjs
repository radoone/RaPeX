import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { database, sourceFunction } from './helpers/isolated-source.mjs';
import * as photos from '../lib/photo-batches.js';
import * as media from '../lib/safety-gate-checker-media.js';
import * as results from '../lib/safety-gate-checker-results.js';
import * as pairs from '../lib/product-pair-cache.js';
import * as attempts from '../lib/analysis-attempts.js';
import * as config from '../lib/safety-gate-config.js';
import { createCandidateAnalysisSchema } from '../lib/safety-gate-checker.schemas.js';
import { withReceipt } from '../lib/comparison-receipts.js';
import { completeShopifyPhotos } from '../lib/shopify-photos.js';

const product = { name:'Lamp', description:'Desk lamp', category:'lighting', productId:'1', sourceUpdatedAt:'2026-01-01', shop:'demo.myshopify.com' };
const alert = (id, pictures) => ({ id, meta:{recordid:id}, fields:{pictures, product:'lamp'} });
const fake = async url => ({url:'data:image/jpeg;base64,'+Buffer.from(url).toString('base64'), contentType:'image/jpeg'});
const seq = (prefix,n) => Array.from({length:n},(_,i)=>prefix+i);
const empty = async () => ({text:'[]',usage:{inputTokens:123,outputTokens:2}});

// Exercise the worker's actual public checker and production batching/cache
// helpers. Replace Firestore, prompt renderer and Vertex only.
function harness(generate=empty) {
  const db = database(), calls = [];
  db.rows.set('merchants/'+product.shop,{createdAt:new Date(1)});
  const deps = { ...photos, ...media, ...results, ...pairs, ...attempts, ...config, createCandidateAnalysisSchema,
    db, withReceipt, createHash, FieldValue:{serverTimestamp:()=>new Date(),increment:()=>1},
    Timestamp:{fromDate:d=>d}, vertexAI:{model:n=>n},
    productMatchAnalysisPrompt:{render: async input=>({messages:[{role:'user',content:[{text:input.comparisonPrompt}]}]})},
    functionsAi:{generate:async options=>{calls.push(options);return generate(options,calls.length);}},
  };
  for (const name of ['hashValue','buildProductFingerprint','buildAlertSignature','buildMatchCacheKey','readCachedMatchResult',
    'writeCachedMatchResult','appendMediaMessages','submitComparison','analyzeProductMatches','checkProductAgainstAlerts']) {
    deps[name] = sourceFunction('safety-gate-checker',name,{...deps,checkProductAgainstAlerts:(...args)=>deps.checkProductAgainstAlerts(...args)});
  }
  return {db,calls,check:deps.checkProductAgainstAlerts};
}
test('missing and failed merchant media never fetch or send source photos',async()=>{
  for (const urls of [[],['broken']]) {
    const {calls,check}=harness();
    const seen=[];
    const result=await check({...product,imageUrls:urls},[alert('a',['ref'])],async url=>{seen.push(url);throw Error('offline');});
    assert.deepEqual(seen,urls);
    assert.equal(calls.length,1);
    assert.equal(calls[0].messages.length,1);
    assert.equal(result.analysis.alertImagesUsed,0);
    assert.equal(result.analysis.photoCoverage,urls.length?'partial':'text-only');
  }
  assert.equal(media.mediaType(Buffer.from('<html>no photo even though the extension is jpg</html>')),undefined);
});
test('4 × 10 unique views cover all 40 pairs, duplicate content/roles sent once, unchanged cache reused',async()=>{
  const {check,calls}=harness();
  const p={...product,imageUrls:[...seq('p',4),'p1','copy']};
  const refs=[alert('a',seq('r',9)),alert('b',['r0','p0'])];
  const load=url=>fake(url==='copy'?'p1':url);
  const result=await check(p,refs,load);
  assert.equal(result.analysis.photoCoverage,'complete');
  assert.equal(result.analysis.photoBatches,4);
  assert.equal(calls.length,4);
  const covered=new Set();
  for(const call of calls){
    const content=call.messages.at(-1).content;
    const images=content.filter(x=>x.media).map(x=>x.media.url);
    assert.equal(new Set(images).size,images.length);
    assert.ok(images.length<=11);
    const roles=content.flatMap((x,i)=>x.media?[{role:content[i-1].text,id:Buffer.from(x.media.url.split(',')[1],'base64').toString()}]:[]);
    for(const l of roles.filter(x=>x.role.includes('Product image')))for(const r of roles.filter(x=>x.role.includes('Alert ')))covered.add(l.id+'/'+r.id);
  }
  assert.equal(covered.size,40);
  assert.match(JSON.stringify(calls[0].messages),/Alert a image \/ Alert b image/);
  await check(p,refs,load);
  assert.equal(calls.length,4);
  await check({...p,sourceUpdatedAt:'2026-01-02'},refs,load);
  assert.equal(calls.length,8);
});
test('partial provider failure resumes successful batches without replaying them',async()=>{
  let failed=true;
  const {check,calls,db}=harness(async (_,i)=>{if(i>1 && failed)throw Object.assign(Error('unavailable'),{status:403});return empty();});
  const p={...product,imageUrls:seq('p',4)}, refs=[alert('a',['r'])];
  await assert.rejects(check(p,refs,fake),/incomplete/);
  assert.deepEqual([...db.rows.values()].map(x=>x.state).filter(Boolean).sort(),['completed','failed']);
  failed=false;
  await check(p,refs,fake);
  assert.equal(calls.length,3);
});
test('only one concurrent worker submits, an abandoned lease expires and stale completion is fenced',async()=>{
  const db=database();
  let resolve;
  const wait=new Promise(r=>{resolve=r;});
  const good=results.createNoAlertsResult(0);
  const first=withReceipt(db,'key',async()=>{await wait;return good;});
  await assert.rejects(withReceipt(db,'key',async()=>good),/in progress/);
  const row=[...db.rows.values()][0];
  row.until={toMillis:()=>0};
  await withReceipt(db,'key',async()=>good);
  resolve();
  await assert.rejects(first,/lease lost/);
  assert.equal([...db.rows.values()][0].state,'completed');
});
test('negative later views cannot discard uncertain evidence',()=>{
  const first=results.createNoAlertsResult(1);
  first.warnings=[{alertId:'one',identityAssessment:'uncertain',overallSimilarity:83}];
  const result=pairs.mergeSafetyResults([first,results.createNoAlertsResult(1)],1);
  assert.equal(result.isSafe,false);
  assert.equal(result.warnings[0].identityAssessment,'uncertain');
});
test('Shopify image pages must belong to the same product version',async()=>{
  const node={id:'a',updatedAt:'v',images:{nodes:seq('image',4),pageInfo:{hasNextPage:true,endCursor:'next'}}};
  const more=async()=>({data:{product:{...node,images:{nodes:['last'],pageInfo:{hasNextPage:false}}}}});
  assert.equal((await completeShopifyPhotos(node,more)).nodes.length,5);
  await assert.rejects(completeShopifyPhotos({...node,updatedAt:'new'},more),/changed/);
});

test('one broken reference keeps a text decision but cannot grant complete visual coverage',async()=>{
  const {check,db,calls}=harness();
  const result=await check({...product,imageUrl:'p'},[alert('a',['dead']),alert('b',['ok'])],
    url=>url==='dead'?Promise.resolve(null):fake(url));
  assert.equal(result.isSafe,false);
  assert.equal(result.analysis.failedPhotos,1);
  assert.equal(result.analysis.photoCoverage,'partial');
  assert.deepEqual(result.analysis.comparedImageAlertIds,['b']);
  assert.equal(calls.length,2);
  assert.equal(calls[0].messages.length,1);
  assert.ok(![...db.rows.keys()].some(path=>path.includes('/product_match_results/')));
});
test('unknown, truncated and malformed output never seals a successful receipt',async()=>{
  for (const response of [{text:'[]',finishReason:'length'},{text:'broken'}, {text:'[{"alertId":"unknown"}]'}]) {
    const {check,db,calls}=harness(async()=>response);
    await assert.rejects(check(product,[alert('a',[])],fake),/incomplete/);
    assert.equal(calls.length,2);
    assert.deepEqual([...db.rows.values()].map(v=>v.state).filter(Boolean),['failed']);
  }
});
test('provider body stays bounded and batch receipts contain hashes, never source URLs',async()=>{
  const {check,db,calls}=harness();
  const big=async url=>({url:'data:image/jpeg;base64,'+url.repeat(4*1024*1024)});
  const result=await check({...product,imageUrls:['x','y']},[alert('a',['z'])],big);
  assert.equal(calls.length,2);
  for(const opts of calls)assert.ok(Buffer.byteLength(JSON.stringify(opts.messages))<=16*1024**2);
  assert.equal(result.analysis.photoBatches,2);
  const receipts=[...db.rows.values()].filter(row=>row.evidence);
  assert.equal(receipts.length,2);
  for(const row of receipts) {
    assert.equal(row.state,'completed');
    assert.match(row.evidence.productPhotos[0],/^[a-f0-9]{64}$/);
    assert.deepEqual(row.evidence.sourcePhotos[0].pairs,row.evidence.pairs);
    assert.ok(!JSON.stringify(row.evidence).includes('data:image'));
  }
});
test('same alert with new photo changes coverage, unchanged other pairs remain cached',async()=>{
  const {check,calls}=harness();
  const p={...product,imageUrl:'p'};
  await check(p,[alert('a',['a1']),alert('b',['b1'])],fake);
  await check(p,[alert('a',['a2']),alert('b',['b1'])],fake);
  assert.equal(calls.length,2);
  assert.ok(!JSON.stringify(calls[1].messages).includes('Alert b image'));
});
test('same URL with changed bytes after failure gets a new batch fingerprint',async()=>{
  const {check,calls,db}=harness();
  const p={...product,imageUrl:'p'}, refs=[alert('a',['r'])];
  await check(p,refs,fake);
  // Only interrupted-work receipts survive, not a completed full-version cache.
  for(const [k,v] of db.rows) if(!v.evidence && v.resultJson || v.result)db.rows.delete(k);
  await check(p,refs,url=>fake('updated-'+url));
  assert.equal(calls.length,2);
});
