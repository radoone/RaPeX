import { useEffect, useState } from "react";
import { isRouteErrorResponse } from "react-router";
import { useTranslation } from "react-i18next";
import { boundary } from "@shopify/shopify-app-react-router/server";

const BOUNCE_RELOAD_KEY = "zerorecall:bounce_reload_ts";

function ShopifyBounceRecovery() {
  const { t } = useTranslation();
  const [reloadBlocked, setReloadBlocked] = useState(false);

  useEffect(() => {
    try {
      const now = Date.now();
      const last = Number(sessionStorage.getItem(BOUNCE_RELOAD_KEY) || "0");
      if (now - last > 10_000) {
        sessionStorage.setItem(BOUNCE_RELOAD_KEY, String(now));
        window.location.reload();
        return;
      }
    } catch {
      // sessionStorage unavailable; show manual retry UI below.
    }
    setReloadBlocked(true);
  }, []);

  return (
    <s-page suppressHydrationWarning>
      <div className="admin-stack" style={{ marginTop: "var(--s-space-400)" }}>
        <s-banner tone={reloadBlocked ? "warning" : "info"} heading={t("errors.pageLoadFailed")}>
          <div style={{ marginTop: "var(--s-space-200)" }}>
            <s-button onClick={() => window.location.reload()} suppressHydrationWarning>
              {t("actions.retry")}
            </s-button>
          </div>
        </s-banner>
      </div>
    </s-page>
  );
}

/**
 * Handles Shopify App Bridge bounce/auth ErrorResponses safely even when
 * production minification renames React Router's internal ErrorResponse class,
 * and avoids rendering unexecuted <script> tags during client-side navigation.
 */
export function renderShopifyBoundaryError(error: unknown) {
  if (
    isRouteErrorResponse(error) &&
    (error.status === 200 || error.status === 401 || !error.statusText) &&
    typeof error.data === "string" &&
    error.data.trim().length > 0
  ) {
    if (typeof document !== "undefined" && (error.status === 200 || error.data.includes("app-bridge"))) {
      return <ShopifyBounceRecovery />;
    }
    try {
      return boundary.error(error);
    } catch {
      if (error.status === 200 || error.data.includes("app-bridge")) {
        return <ShopifyBounceRecovery />;
      }
    }
  }
  return null;
}

export function formatRouteErrorMessage(error: unknown, fallback: string): string {
  if (isRouteErrorResponse(error)) {
    return `${error.status} ${error.statusText || ""}`.trim() || fallback;
  }
  if (error instanceof Response) {
    return `${error.status} ${error.statusText || ""}`.trim() || fallback;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}
