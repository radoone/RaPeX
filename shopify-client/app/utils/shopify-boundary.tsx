import { isRouteErrorResponse } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

/**
 * Handles Shopify App Bridge bounce/auth ErrorResponses safely even when
 * production minification renames React Router's internal ErrorResponse class.
 */
export function renderShopifyBoundaryError(error: unknown) {
  if (
    isRouteErrorResponse(error) &&
    (error.status === 200 || error.status === 401 || !error.statusText) &&
    typeof error.data === "string" &&
    error.data.trim().length > 0
  ) {
    try {
      return boundary.error(error);
    } catch {
      if (error.status === 200 || error.data.includes("app-bridge")) {
        return <div dangerouslySetInnerHTML={{ __html: error.data }} />;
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
