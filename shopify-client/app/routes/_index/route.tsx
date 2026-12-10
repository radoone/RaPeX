import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";

import { hasShopifyLaunchParams } from "../../utils/shopify-entry.server";

import styles from "./styles.module.css";

export const meta = () => [{ title: "ZeroRecall" }];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (hasShopifyLaunchParams(url)) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return null;
};

export default function App() {
  return (
    <main className={styles.index}>
      <div className={styles.content}>
        <header className={styles.header}>
          <h1 className={styles.heading}>ZeroRecall</h1>
          <p className={styles.text}>
            EU Safety Gate (RAPEX) monitoring for Shopify merchants.
          </p>
        </header>
        <section className={styles.guidance} aria-labelledby="install-guidance-heading">
          <h2 id="install-guidance-heading" className={styles.guidanceTitle}>
            Open or install ZeroRecall from Shopify
          </h2>
          <p className={styles.guidanceText}>
            To open ZeroRecall in an existing store, go to{" "}
            <strong>Shopify Admin → Apps → ZeroRecall</strong>.
          </p>
          <p className={styles.guidanceText}>
            To install ZeroRecall, start installation directly from an official
            Shopify surface (Shopify Admin or the Shopify App Store).
          </p>
        </section>
        <ul className={styles.list}>
          <li className={styles.listItem}>
            <strong>Automatic EU Safety Gate monitoring</strong>
            Continuously compares your Shopify catalog against new and updated EU
            Safety Gate alerts.
          </li>
          <li className={styles.listItem}>
            <strong>Native Shopify Admin review</strong>
            Inspect product photos, identifiers, and official alert details
            directly in Shopify Admin or on any product page.
          </li>
          <li className={styles.listItem}>
            <strong>Audit-ready decision history</strong>
            Record outcomes and export CSV/PDF check and decision reports for
            compliance records.
          </li>
        </ul>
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
