import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {reusablePublicResults} from '../lib/public-scan-reuse.js';
import {PUBLIC_SCAN_COVERAGE_POLICY, publicScanCoverageFingerprint} from '../lib/public-scan-coverage.js';
import {createNoAlertsResult} from '../lib/safety-gate-checker-results.js';
const product={productId:'1',name:'Test',category:'Toys',description:'Test',imageUrls:[],barcodes:[]};
function record() {return {productId:'1',expireAt:Timestamp.fromMillis(Date.now()+60000),safetyCoverage:{policy:PUBLIC_SCAN_COVERAGE_POLICY,fingerprint:publicScanCoverageFingerprint(product),coveredThrough:Timestamp.now(),resultJson:JSON.stringify(createNoAlertsResult(0))}};}
test('reuse requires matching product, policy, unexpired valid result and unchanged source journal',async()=>{
 let r=record(); assert.equal((await reusablePublicResults([product],[r],async()=>false)).size,1);
 for (const mutate of [x=>x.productId='2',x=>x.expireAt=Timestamp.fromMillis(1),x=>x.safetyCoverage.policy='old',x=>x.safetyCoverage.fingerprint='wrong',x=>x.safetyCoverage.resultJson='{}']) {
  r=record(); mutate(r); assert.equal((await reusablePublicResults([product],[r],async()=>false)).size,0);
 }
 assert.equal((await reusablePublicResults([product],[record()],async()=>true)).size,0);
 assert.equal((await reusablePublicResults([product],[record()],async()=>{throw Error('offline')})).size,0);
});
test('rejects invalid and changed product coverage and distinguishes journal timestamps within a millisecond', async () => {
  const invalid = record(); invalid.safetyCoverage.resultJson = '{bad';
  assert.equal((await reusablePublicResults([product], [invalid], async () => false)).size, 0);
  const stale = record(); stale.safetyCoverage.policy = 'old';
  assert.equal((await reusablePublicResults([product], [stale], async () => false)).size, 0);
  assert.equal((await reusablePublicResults([{...product,name:'Changed'}], [record()], async () => false)).size, 0);
  const one=record(), two=record(); one.safetyCoverage.coveredThrough=new Timestamp(100, 10); two.safetyCoverage.coveredThrough=new Timestamp(100, 20);
  const second={...product,productId:'2'}; two.productId='2'; two.safetyCoverage.fingerprint=publicScanCoverageFingerprint(second);
  const reused=await reusablePublicResults([product,second],[one,two],async t=>t.nanoseconds===10);
  assert.deepEqual([...reused.keys()], ['2']);
});
