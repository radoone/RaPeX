import { data, type LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { getRecentMonitoringRuns } from "../services/monitoring-runs.server";
import { firestore } from "../firestore.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const [run] = await getRecentMonitoringRuns(session.shop, 1);
    // Between batches the last run can be complete while the catalog is still processing.
    const active = ["queued", "processing", "retrying", "page_processed"].includes(run?.status);
    const continuing = active || ((!run || run.status === "completed") &&
      (await firestore.collection("merchants").doc(encodeURIComponent(session.shop)).get())
        .get("lastMonitorStatus") === "IN_PROGRESS");
    return data({ run: run ?? null, finished: !continuing }, { headers });
  } catch {
    return data({ run: null, finished: false }, { headers });
  }
}
