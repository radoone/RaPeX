import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase-admin/firestore';
import { leaseBusy, leaseExpiry, monitoringLease } from '../lib/monitoring-lease.js';

function setup(t) {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 100000 });
  const doc = { status: 'processing', leaseOwner: 'worker1', leaseExpiresAt: leaseExpiry() };
  const row = { get: k => doc[k] };
  const tx = { get: async () => row, update: (_, data) => Object.assign(doc, data) };
  const lease = monitoringLease({ runTransaction: fn => fn(tx) }, {}, 'worker1');
  return { doc, row, tx, lease };
}

test('dead worker releases before the first retry and cannot commit after takeover', async t => {
  const { doc, row, tx, lease } = setup(t);
  await lease.stop();
  t.mock.timers.tick(54000);
  assert.ok(leaseBusy(row));
  t.mock.timers.tick(6000);
  assert.equal(leaseBusy(row), false);
  await assert.rejects(lease.guard(tx), /lease lost/);
  doc.leaseOwner = 'worker2';
  doc.leaseExpiresAt = leaseExpiry();
  await assert.rejects(lease.guard(tx), /lease lost/);
});
test('heartbeat protects slow calls and continuation handoff, stops after cleanup', async t => {
  const { doc, row, tx, lease } = setup(t);
  for (let i=0; i<10; i++) {
    t.mock.timers.tick(15000);
    await new Promise(resolve => setImmediate(resolve));
    await lease.guard(tx);
  }
  doc.status = 'page_processed';
  assert.ok(leaseBusy(row));
  await lease.stop();
  t.mock.timers.tick(60000);
  assert.equal(leaseBusy(row), false);
});
test('existing long leases remain valid during rollout, cancelled jobs stop writing', async t => {
  const { doc, row, tx, lease } = setup(t);
  doc.leaseExpiresAt = Timestamp.fromMillis(Date.now() + 33*60000);
  delete doc.leaseOwner;
  assert.ok(leaseBusy(row));
  doc.status = 'cancelled';
  doc.leaseOwner = 'worker1';
  await assert.rejects(lease.guard(tx), /lease lost/);
  await lease.stop();
});
