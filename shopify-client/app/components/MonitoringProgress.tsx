import { useEffect, useRef } from "react";
import { useFetcher, useRevalidator } from "react-router";
import { useTranslation } from "react-i18next";
import type { MonitoringRunSummary } from "../services/monitoring-runs";
import type { loader } from "../routes/api.monitoring-status";

export function MonitoringProgress({ initial, language }: {
  initial?: MonitoringRunSummary;
  language: string;
}) {
  const { t } = useTranslation(undefined, { lng: language });
  const { data, load, state } = useFetcher<typeof loader>();
  const { revalidate } = useRevalidator();
  const refreshed = useRef(false);
  useEffect(() => {
    if (state !== "idle") return;
    if (data?.finished) {
      if (!refreshed.current) void revalidate();
      refreshed.current = true;
      return;
    }
    refreshed.current = false;
    const poll = () => {
      if (!document.hidden) void load("/api/monitoring-status");
    };
    const timer = window.setInterval(poll, 8000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [data, load, state, revalidate]);

  const run = data?.run ?? initial;
  const total = run?.candidateProducts;
  const checked = run?.productsScanned;
  const label = t("dashboard.liveScan.checkingLabel");
  const measurable = total && checked != null && checked <= total;
  const count = measurable ? t("catalogOverview.coverage", {
    checked: checked.toLocaleString(language), total: total.toLocaleString(language),
  }) : undefined;
  return (
    <div className="monitoring-progress">
      <p>{run?.status === "queued" ? t("dashboard.admin.monitoringRunStatus.queued")
        : run?.status === "retrying" ? t("dashboard.liveScan.retrying")
        : t("catalogOverview.monitoringHelp.processing")}</p>
      <div role="status" className="live-scan-progress-heading">
        {run && run.rapexAlertsScanned > 0 && total &&
          <span>{t("catalogOverview.activityRecords")} · {run.rapexAlertsScanned.toLocaleString(language)}</span>}
        {count && <strong>{label} · {count}</strong>}
      </div>
      <div className="live-scan-progress-bar" role="progressbar" aria-label={label}
        aria-valuemin={0} aria-valuemax={measurable ? total : undefined}
        aria-valuenow={measurable ? checked : undefined} aria-valuetext={count}>
        {measurable && <span style={{ width: `${100 * checked / total}%` }} />}
      </div>
    </div>
  );
}
