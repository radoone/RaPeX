import type { LoaderFunctionArgs } from "react-router";
import { data as json } from "react-router";
import { authenticate } from "../shopify.server";
import { firestore } from "../firestore.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const snapshot = await firestore
    .collection("merchants")
    .doc(encodeURIComponent(session.shop))
    .get();
  const data = snapshot.data() || {};
  const runId =
    typeof data.initialScanRunId === "string" &&
    !data.initialScanRunId.includes("/")
      ? data.initialScanRunId
      : null;
  const run = runId
    ? await snapshot.ref.collection("initial_catalog_runs").doc(runId).get()
    : null;
  const phase = run?.get("phase");
  let productsScanned = Number(run?.get("productsScanned") ?? data.initialScanProductsScanned ?? 0);
  // Only count receipts on the active page. A completed page atomically advances
  // both the cursor and the durable total. Never infer completion from this count.
  if (runId && run && data.initialScanStatus === "scanning" && phase === "monitor" &&
      ["processing", "retrying", "queued"].includes(run.get("status"))) {
    const cursor = run.get("catalogProductCursor");
    try {
      const page = await snapshot.ref.collection("products")
        .where("initialAuditPage", "==", JSON.stringify([runId, cursor || null]))
        .count().get();
      productsScanned += page.data().count;
    } catch {
      // An unavailable aggregate must not interrupt status polling.
      console.warn("Catalog progress using last committed page");
    }
  }
  const started = run?.get(phase === "monitor" ? "baselineAt" : "createdAt")?.toMillis?.();
  return json({
    phaseElapsed: typeof started === "number" ? Math.floor((Date.now() - started) / 1000) : null,
    phase: phase === "import" || phase === "monitor" ? phase : null,
    runStatus: typeof run?.get("status") === "string" ? run.get("status") : null,
    status:
      typeof data.initialScanStatus === "string"
        ? data.initialScanStatus
        : null,
    productsFetched: Number(data.initialScanProductsFetched || 0),
    productsImported: Number(data.initialScanProductsImported || 0),
    productsScanned,
    alertsScanned: Number(data.initialScanAlertsScanned || 0),
    failureCode:
      typeof data.initialScanFailureCode === "string"
        ? data.initialScanFailureCode
        : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
};
