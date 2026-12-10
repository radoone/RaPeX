import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vitest";

const { authenticateAdmin } = vi.hoisted(() => ({
  authenticateAdmin: vi.fn(),
}));

vi.mock("../app/shopify.server", () => ({
  authenticate: { admin: authenticateAdmin },
}));

import IndexRoute, {
  loader as indexLoader,
  meta as indexMeta,
} from "../app/routes/_index/route";
import AuthLoginRoute, {
  ErrorBoundary as AuthLoginErrorBoundary,
  action as authLoginAction,
  loader as authLoginLoader,
  meta as authLoginMeta,
} from "../app/routes/auth.login/route";
import { loader as authSplatLoader } from "../app/routes/auth.$";
import { loader as rootLoader, meta as rootMeta } from "../app/root";

describe("Shopify 2.3.1 installation entry compliance", () => {
  describe("public root route /", () => {
    it("does not redirect on direct GET / and renders guidance without a shop domain form", async () => {
      const result = await indexLoader({
        request: new Request("https://example.test/"),
      } as LoaderFunctionArgs);
      expect(result).toBeNull();

      const Stub = createRoutesStub([
        {
          id: "index",
          path: "/",
          Component: IndexRoute,
        },
      ]);
      const html = renderToStaticMarkup(
        createElement(Stub, {
          initialEntries: ["/"],
          hydrationData: { loaderData: { index: result } },
        }),
      );
      expect(html).not.toContain("<form");
      expect(html).not.toContain('name="shop"');
      expect(html).not.toContain("/auth/login");
      expect(html).toContain("Shopify Admin");
      expect(html).toContain("Shopify App Store");
    });

    it("does not redirect on manual GET /?shop=example.myshopify.com without Shopify launch params", async () => {
      const result = await indexLoader({
        request: new Request("https://example.test/?shop=example.myshopify.com"),
      } as LoaderFunctionArgs);
      expect(result).toBeNull();
    });

    it("redirects legitimate Shopify launch params on / to /app", async () => {
      const query =
        "shop=example.myshopify.com&host=YWRtaW4uc2hvcGlmeS5jb20&embedded=1&hmac=abc";
      let thrown: unknown;
      try {
        await indexLoader({
          request: new Request(`https://example.test/?${query}`),
        } as LoaderFunctionArgs);
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(Response);
      const response = thrown as Response;
      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe(`/app?${query}`);
    });
  });

  describe("/auth/login route", () => {
    it("does not redirect on direct GET /auth/login and renders guidance without a login form", async () => {
      const result = await authLoginLoader({
        request: new Request("https://example.test/auth/login"),
      } as LoaderFunctionArgs);
      expect(result).toEqual({ shopifyManagedOnly: true });

      const Stub = createRoutesStub([
        {
          id: "auth-login",
          path: "/auth/login",
          Component: AuthLoginRoute,
        },
      ]);
      const html = renderToStaticMarkup(
        createElement(Stub, {
          initialEntries: ["/auth/login"],
          hydrationData: { loaderData: { "auth-login": result } },
        }),
      );
      expect(html).not.toContain("<form");
      expect(html).not.toContain('name="shop"');
      expect(html).toContain("Shopify Admin");
    });

    it("does not redirect or initiate install on manual GET /auth/login?shop=example.myshopify.com", async () => {
      const result = await authLoginLoader({
        request: new Request(
          "https://example.test/auth/login?shop=example.myshopify.com",
        ),
      } as LoaderFunctionArgs);
      expect(result).toEqual({ shopifyManagedOnly: true });
    });

    it("rejects manual POST /auth/login with 405 and does not redirect to install", async () => {
      const formData = new FormData();
      formData.set("shop", "example.myshopify.com");

      const result = (await authLoginAction({
        request: new Request("https://example.test/auth/login", {
          method: "POST",
          body: formData,
        }),
      } as ActionFunctionArgs)) as {
        init?: { status?: number; headers?: Record<string, string> };
        data?: { error?: string };
      };

      expect(result.init?.status).toBe(405);
      expect(result.init?.headers?.Allow).toBe("GET");
      expect(result.data?.error).toContain("Shopify Admin");
    });

    it("preserves legitimate Shopify launch redirect with id_token/host from /auth/login to /app", async () => {
      const query =
        "shop=example.myshopify.com&host=YWRtaW4uc2hvcGlmeS5jb20&id_token=tok";
      let thrown: unknown;
      try {
        await authLoginLoader({
          request: new Request(`https://example.test/auth/login?${query}`),
        } as LoaderFunctionArgs);
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(Response);
      const response = thrown as Response;
      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe(`/app?${query}`);
    });

    it("does not send users back to /auth/login from the ErrorBoundary", () => {
      const Stub = createRoutesStub([
        {
          id: "auth-login",
          path: "/auth/login",
          Component: AuthLoginRoute,
          ErrorBoundary: AuthLoginErrorBoundary,
        },
      ]);
      const html = renderToStaticMarkup(
        createElement(Stub, {
          initialEntries: ["/auth/login"],
          hydrationData: {
            errors: { "auth-login": new Error("Sample auth failure") },
          },
        }),
      );
      expect(html).not.toContain("<form");
      expect(html).not.toContain("/auth/login");
      expect(html).toContain("Shopify Admin");
      expect(html).toContain("Sample auth failure");
    });
  });

  describe("/auth/* Shopify-managed auth route", () => {
    it("continues to delegate valid Shopify auth requests and wrap App Bridge bootstrap responses", async () => {
      const bootstrapResponse = new Response(
        "<script>shopify.idToken()</script>",
        {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        },
      );
      authenticateAdmin.mockRejectedValueOnce(bootstrapResponse);

      const url = new URL(
        "https://example.test/auth/session-token?shop=example.myshopify.com&host=abc&locale=en",
      );
      const response = await authSplatLoader({
        request: new Request(url),
        url,
      } as unknown as LoaderFunctionArgs);

      expect(authenticateAdmin).toHaveBeenCalledTimes(1);
      expect(response).toBeInstanceOf(Response);
      const body = await (response as Response).text();
      expect(body).toContain("Opening ZeroRecall");
      expect(body).toContain("<script>shopify.idToken()</script>");
    });
  });

  describe("shopify.server.ts exports", () => {
    it("does not export shopify.login", () => {
      const source = fs.readFileSync(
        path.resolve(__dirname, "../app/shopify.server.ts"),
        "utf8",
      );
      expect(source).not.toMatch(/export\s+const\s+login\b/);
    });
  });

  describe("public entry metadata and App Bridge loading", () => {
    it("sets ZeroRecall document title on root, /, and /auth/login", () => {
      expect(rootMeta()).toEqual([{ title: "ZeroRecall" }]);
      expect(indexMeta()).toEqual([{ title: "ZeroRecall" }]);
      expect(authLoginMeta()).toEqual([{ title: "ZeroRecall" }]);
    });

    it("skips App Bridge loading on public entry routes and keeps it enabled on embedded routes", async () => {
      await expect(
        rootLoader({
          request: new Request("https://example.test/"),
        } as LoaderFunctionArgs),
      ).resolves.toMatchObject({ isPublicEntryRoute: true });

      await expect(
        rootLoader({
          request: new Request("https://example.test/auth/login"),
        } as LoaderFunctionArgs),
      ).resolves.toMatchObject({ isPublicEntryRoute: true });

      await expect(
        rootLoader({
          request: new Request("https://example.test/app"),
        } as LoaderFunctionArgs),
      ).resolves.toMatchObject({ isPublicEntryRoute: false });

      await expect(
        rootLoader({
          request: new Request("https://example.test/app/alerts"),
        } as LoaderFunctionArgs),
      ).resolves.toMatchObject({ isPublicEntryRoute: false });
    });
  });
});
