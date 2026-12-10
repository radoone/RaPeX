import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect, useRouteError } from "react-router";

import { hasShopifyLaunchParams } from "../../utils/shopify-entry.server";
import styles from "../_index/styles.module.css";

export const meta = () => [{ title: "ZeroRecall" }];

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
    <main className={styles.index}>
      <div className={styles.content}>
        <header className={styles.header}>
          <h1 className={styles.heading}>ZeroRecall</h1>
          <p className={styles.text}>
            EU Safety Gate (RAPEX) monitoring for Shopify merchants.
          </p>
        </header>
        <section
          className={`${styles.guidance} ${styles.guidanceNarrow}`}
          aria-labelledby="auth-guidance-heading"
        >
          <h2 id="auth-guidance-heading" className={styles.guidanceTitle}>
            Open ZeroRecall from Shopify Admin
          </h2>
          <p className={styles.guidanceText}>
            ZeroRecall uses Shopify-managed installation and authentication and
            cannot be opened or installed by entering a shop domain.
          </p>
          <p className={styles.guidanceText}>
            <strong>Already installed:</strong> Open{" "}
            <strong>Shopify Admin → Apps → ZeroRecall</strong>.
          </p>
          <p className={styles.guidanceText}>
            <strong>New installation:</strong> Install ZeroRecall directly from
            an official Shopify surface (Shopify Admin or the Shopify App Store).
          </p>
        </section>
        <footer className={styles.footer}>
          <a
            className={styles.footerLink}
            href="https://zerorecall.online"
            target="_blank"
            rel="noreferrer"
          >
            zerorecall.online
          </a>
          <span aria-hidden="true">·</span>
          <a className={styles.footerLink} href="mailto:info@zerorecall.online">
            info@zerorecall.online
          </a>
        </footer>
      </div>
    </main>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const message =
    (error as any)?.data?.message ||
    (error as any)?.message ||
    "Something went wrong while opening ZeroRecall.";

  return (
    <main className={styles.index}>
      <div className={styles.content}>
        <header className={styles.header}>
          <h1 className={styles.heading}>ZeroRecall</h1>
        </header>
        <section
          className={`${styles.guidance} ${styles.guidanceNarrow}`}
          aria-labelledby="auth-error-heading"
        >
          <h2 id="auth-error-heading" className={styles.guidanceTitle}>
            Unable to open ZeroRecall
          </h2>
          <p className={styles.guidanceText}>{message}</p>
          <p className={styles.guidanceText}>
            Reopen ZeroRecall from{" "}
            <strong>Shopify Admin → Apps → ZeroRecall</strong>. If the issue
            persists, contact{" "}
            <a className={styles.footerLink} href="mailto:info@zerorecall.online">
              info@zerorecall.online
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
