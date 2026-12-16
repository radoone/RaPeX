/** @jsxImportSource preact */
import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

export default async function () {
  render(<Extension />, document.body);
}

function translate(key) {
  return shopify.i18n.translate(key);
}

function Extension() {
  const { data, close } = shopify;
  const productId = data?.selected?.[0]?.id;
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [pricingUrl, setPricingUrl] = useState(null);
  const [excluded, setExcluded] = useState(false);

  const [reading, setReading] = useState(Boolean(productId));
  const request = useRef(0);

  // Opening the action is read-only. Only a deliberate click runs a new check.
  useEffect(() => {
    const current = ++request.current;
    setResult(null);
    setError("");
    setPricingUrl(null);
    setExcluded(false);
    setRunning(false);
    setReading(Boolean(productId));
    if (!productId) return;
    const timeout = setTimeout(() => {
      if (current !== request.current) return;
      request.current++;
      setError(translate("loadFailed"));
      setReading(false);
    }, 10000);
    fetch(`/api/product-safety-status?productId=${encodeURIComponent(productId)}`)
      .then(async response => {
        if (!response.ok) throw new Error();
        const status = await response.json();
        if (typeof status?.state !== "string") throw new Error();
        if (current !== request.current || status.state === "unchecked") return;
        setResult({ status, reviewUrl: status.alertId ? status.reviewUrl : null });
      })
      .catch(() => {
        if (current === request.current) setError(translate("loadFailed"));
      })
      .finally(() => {
        clearTimeout(timeout);
        if (current === request.current) setReading(false);
      });
    return () => { clearTimeout(timeout); request.current++; };
  }, [productId]);

  const notifyUpdate = useCallback(() => {
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("safety-gate-product-status");
        channel.postMessage({ productId, timestamp: Date.now() });
        channel.close();
      }
    } catch {
      // ignore
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("safety-gate-status-updated", `${productId}:${Date.now()}`);
      }
    } catch {
      // ignore
    }
  }, [productId]);

  const runCheck = useCallback(async () => {
    if (!productId || running || reading) return;
    const current = ++request.current;

    try {
      setRunning(true);
      setError("");
      setResult(null);
      setPricingUrl(null);
      setExcluded(false);

      const response = await fetch("/api/product-safety-check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ productId }),
      });
      const contentType = response.headers.get("content-type") || "";
      const payload = contentType.includes("application/json")
        ? await response.json().catch(() => null)
        : null;

      if (current !== request.current) return;
      if (!response.ok) {
        if (payload?.excluded) {
          setExcluded(true);
          return;
        }
        if (payload?.pricingPlansUrl) {
          setPricingUrl(payload.pricingPlansUrl);
          return;
        }
        throw new Error(translate("checkFailed"));
      }

      if (!payload || !payload.status) {
        throw new Error(translate("checkFailed"));
      }

      setResult(payload);
      notifyUpdate();
    } catch {
      if (current === request.current) setError(translate("checkFailed"));
    } finally {
      if (current === request.current) setRunning(false);
    }
  }, [productId, running, reading, notifyUpdate]);

  const hasResult = Boolean(result);
  const alertId = result?.status?.alertId || result?.alertId;
  const reviewHref = result?.reviewUrl || (alertId ? `app:/alerts?open=${encodeURIComponent(alertId)}` : null);
  const pricingHref = pricingUrl ? "shopify:admin/charges/safety-gate-monitor-eu/pricing_plans" : null;

  return (
    <s-admin-action heading={translate("name")} loading={running}>
      {hasResult ? (
        reviewHref ? (
          <>
            <s-button
              slot="primary-action"
              variant="primary"
              href={reviewHref}
              target={result?.reviewUrl ? "_blank" : undefined}
            >
              {translate("openReview")}
            </s-button>
            <s-button slot="secondary-actions" variant="secondary" onClick={runCheck} disabled={running} loading={running}>
              {translate("again")}
            </s-button>
            <s-button slot="secondary-actions" onClick={close}>
              {translate("close")}
            </s-button>
          </>
        ) : (
          <>
            <s-button slot="primary-action" variant="primary" onClick={close}>
              {translate("done")}
            </s-button>
            <s-button slot="secondary-actions" variant="secondary" onClick={runCheck} disabled={running} loading={running}>
              {translate("again")}
            </s-button>
          </>
        )
      ) : excluded ? (
        <s-button slot="primary-action" variant="primary" onClick={close}>{translate("close")}</s-button>
      ) : pricingHref ? (
        <>
          <s-button slot="primary-action" variant="primary" href={pricingHref}>
            {translate("viewPlans")}
          </s-button>
          <s-button slot="secondary-actions" onClick={close}>{translate("close")}</s-button>
        </>
      ) : (
        <>
          <s-button
            slot="primary-action"
            variant="primary"
            disabled={running || reading || !productId}
            loading={running}
            onClick={runCheck}
          >
            {reading ? translate("loading") : running ? translate("checking") : error === translate("checkFailed") ? translate("retry") : translate("runCheck")}
          </s-button>
          <s-button slot="secondary-actions" onClick={close}>{translate("close")}</s-button>
        </>
      )}
      <s-box padding="base">
        <s-stack direction="block" gap="base">
          <s-text>
            {translate("description")}
          </s-text>
          {error ? <s-banner tone="critical">{error}</s-banner> : null}
          {excluded ? <s-banner tone="info">{translate("excluded")}</s-banner> : null}
          {pricingUrl ? <s-banner tone="warning">{translate("planRequired")}</s-banner> : null}
          {result ? <ResultDetails result={result} /> : null}
        </s-stack>
      </s-box>
    </s-admin-action>
  );
}

function formatRiskLevel(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || ["unknown", "not specified", "n/a"].includes(trimmed.toLowerCase())) {
    return null;
  }
  if (/serious/i.test(trimmed)) return translate("seriousRisk");
  if (/other risk|^other$/i.test(trimmed)) return translate("otherRisk");
  return trimmed;
}

function ResultDetails({ result }) {
  const status = result.status || {};
  const firstWarning = result.result?.warnings?.[0];
  const rawRiskLevel = [
    status.riskLevel,
    firstWarning?.riskLevel,
    firstWarning?.alertDetails?.fields?.level,
    firstWarning?.alertDetails?.fields?.alert_level,
    firstWarning?.alertDetails?.fields?.risk_level,
  ].find((value) => {
    if (typeof value !== "string" || !value.trim()) return false;
    return !["unknown", "not specified", "n/a"].includes(value.trim().toLowerCase());
  });
  const riskLevel = formatRiskLevel(rawRiskLevel);

  const stateTone = status.state === "unsafe" || status.state === "needs-review"
    ? "warning"
    : status.state === "resolved"
      ? "success"
      : "info";

  return (
    <s-stack direction="block" gap="small-200">
      <s-stack direction="inline" gap="small" alignItems="center">
        <s-badge tone={stateTone}>{labelForState(status.state)}</s-badge>
        {riskLevel ? <s-badge tone={"warning"}>{`${translate("risk")}: ${riskLevel}`}</s-badge> : null}
      </s-stack>
      {status.checkedAt ? (
        <s-text color="subdued" fontSize="small">
          {translate("checked")}: {shopify.i18n.formatDate(new Date(status.checkedAt), { dateStyle: "medium", timeStyle: "short" })}
        </s-text>
      ) : null}
      {status.state === "safe" ? <s-text>{translate("noMatchHelp")}</s-text> : null}
    </s-stack>
  );
}

function labelForState(state) {
  switch (state) {
    case "changed":
      return translate("changed");
    case "unsafe":
    case "needs-review":
      return translate("needsReview");
    case "waiting-for-supplier":
      return translate("waiting");
    case "safe":
      return translate("noMatch");
    case "resolved":
      return translate("resolved");
    default:
      return translate("unchecked");
  }
}
