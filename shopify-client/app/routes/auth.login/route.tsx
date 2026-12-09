import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect, useRouteError } from "react-router";

import { hasShopifyLaunchParams } from "../../utils/shopify-entry.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (hasShopifyLaunchParams(url)) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { shopifyManagedOnly: true };
};

export const action = async (_args: ActionFunctionArgs) => {
  return data(
    {
      error:
        "ZeroRecall cannot be installed or signed into by entering a shop domain. Open ZeroRecall from Shopify Admin or install it from an official Shopify surface.",
    },
    {
      status: 405,
      headers: { Allow: "GET" },
    },
  );
};

export default function Auth() {
  return (
    <s-page inlineSize="small" heading="ZeroRecall">
      <s-section padding="base">
        <s-box
          padding="large"
          borderRadius="base"
          background="base"
          border="base"
          style={{ maxWidth: "520px", margin: "0 auto" }}
        >
          <s-stack gap="base">
            <s-stack gap="small">
              <s-heading>Open ZeroRecall from Shopify Admin</s-heading>
              <s-text tone="subdued">
                ZeroRecall uses Shopify-managed installation and authentication
                and cannot be opened or installed by entering a shop domain.
              </s-text>
            </s-stack>

            <s-stack gap="small">
              <s-text>
                <strong>Already installed:</strong> Open{" "}
                <strong>Shopify Admin → Apps → ZeroRecall</strong>.
              </s-text>
              <s-text>
                <strong>New installation:</strong> Install ZeroRecall directly
                from an official Shopify surface (Shopify Admin or the Shopify
                App Store).
              </s-text>
            </s-stack>

            <s-text tone="subdued">
              <a
                href="https://zerorecall.online"
                target="_blank"
                rel="noreferrer"
              >
                zerorecall.online
              </a>
              {" · "}
              <a href="mailto:info@zerorecall.online">info@zerorecall.online</a>
            </s-text>
          </s-stack>
        </s-box>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const message =
    (error as any)?.data?.message ||
    (error as any)?.message ||
    "Something went wrong while opening ZeroRecall.";

  return (
    <s-page inlineSize="small" heading="ZeroRecall">
      <s-section padding="base">
        <s-box
          padding="large"
          borderRadius="base"
          background="base"
          border="base"
          style={{ maxWidth: "520px", margin: "0 auto" }}
        >
          <s-stack gap="base">
            <s-heading>Unable to open ZeroRecall</s-heading>
            <s-text tone="subdued">{message}</s-text>
            <s-text>
              Reopen ZeroRecall from{" "}
              <strong>Shopify Admin → Apps → ZeroRecall</strong>. If the issue
              persists, contact{" "}
              <a href="mailto:info@zerorecall.online">info@zerorecall.online</a>
              .
            </s-text>
          </s-stack>
        </s-box>
      </s-section>
    </s-page>
  );
}
