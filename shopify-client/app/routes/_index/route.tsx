import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>ZeroRecall</h1>
        <p className={styles.text}>
          EU Safety Gate (RAPEX) monitoring for Shopify merchants.
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input
                className={styles.input}
                type="text"
                name="shop"
                placeholder="your-store.myshopify.com"
                required
              />
              <span>e.g. your-store.myshopify.com</span>
            </label>
            <button className={styles.button} type="submit">
              Open in Shopify Admin
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Automatic EU Safety Gate monitoring</strong>. Continuously
            compares your Shopify catalog against new and updated EU Safety Gate
            alerts.
          </li>
          <li>
            <strong>Native Shopify Admin review</strong>. Inspect product photos,
            identifiers, and official alert details directly in Shopify Admin or
            on any product page.
          </li>
          <li>
            <strong>Audit-ready decision history</strong>. Record outcomes and
            export CSV/PDF check and decision reports for compliance records.
          </li>
        </ul>
        <p className={styles.text} style={{ fontSize: "0.95rem", paddingBottom: 0 }}>
          <a href="https://zerorecall.online" target="_blank" rel="noreferrer">
            zerorecall.online
          </a>
          {" · "}
          <a href="mailto:info@zerorecall.online">info@zerorecall.online</a>
        </p>
      </div>
    </div>
  );
}
