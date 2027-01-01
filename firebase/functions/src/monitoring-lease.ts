import { Timestamp, type DocumentReference, type Transaction, type Firestore } from "firebase-admin/firestore";

type ReadLease = { get(field: string): unknown };
export type MonitoringGuard = (tx: Transaction) => Promise<void>;

// Cloud Tasks first retry is after 60s. A live worker renews independently of model calls.
export const leaseExpiry = () => Timestamp.fromMillis(Date.now() + 55_000);
export function leaseBusy(row: ReadLease) {
  const expiry = row.get("leaseExpiresAt");
  return ["processing", "page_processed"].includes(String(row.get("status"))) &&
    expiry instanceof Timestamp && expiry.toMillis() > Date.now();
}

export function monitoringLease(db: Firestore, ref: DocumentReference, owner: string) {
  const guard: MonitoringGuard = async tx => {
    const row = await tx.get(ref);
    if (row.get("leaseOwner") !== owner || !leaseBusy(row)) throw new Error("Monitoring lease lost");
  };
  const renew = () => db.runTransaction(async tx => {
    await guard(tx);
    tx.update(ref, { leaseExpiresAt: leaseExpiry() });
  });
  // Never keep a timed-out HTTP invocation alive indefinitely.
  const deadline = Date.now() + 1800_000;
  let pending: Promise<void> | undefined;
  const timer = globalThis.setInterval(() => {
    if (Date.now() >= deadline) {
      globalThis.clearInterval(timer);
      return;
    }
    if (!pending) pending = renew().catch(() => {
      console.warn("Monitoring lease renewal failed");
    }).finally(() => { pending = undefined; });
  }, 15_000);
  return { guard, async stop() { globalThis.clearInterval(timer); await pending; } };
}
