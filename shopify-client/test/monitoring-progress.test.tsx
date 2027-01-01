import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { MonitoringProgress } from "../app/components/MonitoringProgress";
import { summarizeMonitoringRun } from "../app/services/monitoring-runs";
import { loader } from "../app/routes/api.monitoring-status";

const { recent, root } = vi.hoisted(() => ({ recent: vi.fn(), root: vi.fn() }));
vi.mock("../app/shopify.server", () => ({
  authenticate: { admin: async () => ({ session: { shop: "demo.myshopify.com" } }) },
}));
vi.mock("../app/services/monitoring-runs.server", () => ({ getRecentMonitoringRuns: recent }));
vi.mock("../app/firestore.server", () => ({
  firestore: { collection: () => ({ doc: () => ({ get: async () => ({ get: root }) }) }) },
}));
vi.mock("react-router", async importOriginal => ({
  ...await importOriginal<typeof import("react-router")>(),
  useFetcher: () => ({}), useRevalidator: () => ({}),
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({
  t: (key: string, values?: {checked:string;total:string}) =>
    values ? values.checked + " z " + values.total : key,
}) }));

function render(fields: Record<string, unknown>) {
  const initial = summarizeMonitoringRun("run", {
    phase: "analyzing", status: "processing", productsScanned: 30,
    candidateProducts: 52, rapexAlertsScanned: 56, ...fields,
  });
  return renderToStaticMarkup(<MonitoringProgress initial={initial} language="sk" />);
}
it("reports only the current batch and counts zero as measured progress", () => {
  expect(render({})).toContain("30 z 52");
  expect(render({})).toContain('aria-valuenow="30"');
  expect(render({})).toContain("56");
  expect(render({productsScanned: 0})).toContain('aria-valuenow="0"');
  expect(render({status: "retrying"})).toContain("30 z 52");
});
it("avoids invented progress while waiting, between batches or on malformed counters", () => {
  for (const fields of [{status:"queued"}, {status:"completed"}, {phase:null},
    {candidateProducts:0}, {productsScanned:53}, {productsScanned:null}]) {
    expect(render(fields)).not.toContain("aria-valuenow");
  }
});
it("polls the authenticated shop only and waits through batch transitions", async () => {
  const read = async () => (await loader({
    request: new Request("https://example.test/?shop=other"), params:{}, context:{},
  } as Parameters<typeof loader>[0])).data;
  recent.mockResolvedValue([{status:"processing"}]);
  expect((await read()).finished).toBe(false);
  expect(recent).toHaveBeenCalledWith("demo.myshopify.com", 1);
  recent.mockResolvedValue([{status:"completed"}]);
  root.mockReturnValueOnce("IN_PROGRESS").mockReturnValueOnce("SUCCESS");
  expect((await read()).finished).toBe(false);
  expect((await read()).finished).toBe(true);
  recent.mockRejectedValueOnce(new Error("private"));
  expect(await read()).toEqual({run:null,finished:false});
});
