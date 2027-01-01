import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  DeliveryMethod,
  shopifyApp,
} from "@shopify/shopify-app-react-router/server";
import { POLARIS_URL } from "./polaris";
import { FirestoreSessionStorage } from "./firestore-session-storage.server";
import { firestore } from "./firestore.server";
import { FieldValue } from "firebase-admin/firestore";

const configuredSessionStorage = new FirestoreSessionStorage(firestore, true);
const SHOP_WEBHOOK_PATHS = {
  PRODUCTS_CREATE: "/webhooks/products/create",
  PRODUCTS_UPDATE: "/webhooks/products/update",
  PRODUCTS_DELETE: "/webhooks/products/delete",
  APP_UNINSTALLED: "/webhooks/app/uninstalled",
  APP_SCOPES_UPDATE: "/webhooks/app/scopes_update",
} as const;

export const SHOPIFY_BILLING_TEST = process.env.SHOPIFY_BILLING_TEST !== "false";
export const SHOPIFY_APP_HANDLE = process.env.SHOPIFY_APP_HANDLE || "";
export const SHOPIFY_BILLING_MODE = process.env.SHOPIFY_BILLING_MODE || "app-pricing";
export const SHOPIFY_PARTNER_ORG_ID = process.env.SHOPIFY_PARTNER_ORG_ID || "";
export const SHOPIFY_PARTNER_API_TOKEN = process.env.SHOPIFY_PARTNER_API_TOKEN || "";
export const SHOPIFY_APP_GID = process.env.SHOPIFY_APP_GID || "";
export const SHOPIFY_PARTNER_API_VERSION = process.env.SHOPIFY_PARTNER_API_VERSION || "2026-07";
export const SHOPIFY_BILLING_BYPASS =
  process.env.NODE_ENV !== "production" && process.env.SHOPIFY_BILLING_BYPASS === "true";

const shopify = shopifyApp({
  polarisUrl: POLARIS_URL,
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.July26,
  scopes: process.env.SCOPES?.split(","),
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage: configuredSessionStorage,
  distribution: AppDistribution.AppStore,
  future: { expiringOfflineAccessTokens: true },
  hooks: {
    afterAuth: async ({ session }) => {
      await ensureShopifyWebhooksRegistered(session);
    },
  },
  webhooks: {
    PRODUCTS_CREATE: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: SHOP_WEBHOOK_PATHS.PRODUCTS_CREATE,
    },
    PRODUCTS_UPDATE: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: SHOP_WEBHOOK_PATHS.PRODUCTS_UPDATE,
    },
    PRODUCTS_DELETE: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: SHOP_WEBHOOK_PATHS.PRODUCTS_DELETE,
    },
    APP_UNINSTALLED: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: SHOP_WEBHOOK_PATHS.APP_UNINSTALLED,
    },
    APP_SCOPES_UPDATE: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: SHOP_WEBHOOK_PATHS.APP_SCOPES_UPDATE,
    },
    // GDPR mandatory webhooks
    CUSTOMERS_DATA_REQUEST: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/webhooks/customers/data_request",
    },
    CUSTOMERS_REDACT: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/webhooks/customers/redact",
    },
    SHOP_REDACT: {
      deliveryMethod: DeliveryMethod.Http,
      callbackUrl: "/webhooks/shop/redact",
    },
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
});

const WEBHOOK_REGISTRATION_VERSION = "product-events-2026-07-v2";
const MAX_VERIFIED_WEBHOOK_SHOPS = 1000;
const pendingWebhookRegistrations = new Map<string, Promise<void>>();
const verifiedWebhookShops = new Set<string>();

function markWebhookShopVerified(shop: string): void {
  verifiedWebhookShops.delete(shop);
  verifiedWebhookShops.add(shop);
  while (verifiedWebhookShops.size > MAX_VERIFIED_WEBHOOK_SHOPS) {
    const oldest = verifiedWebhookShops.values().next().value;
    if (oldest === undefined) break;
    verifiedWebhookShops.delete(oldest);
  }
}

export function invalidateWebhookRegistrationCache(shop?: string): void {
  if (shop) verifiedWebhookShops.delete(shop);
  else verifiedWebhookShops.clear();
}

/** Register app-managed subscriptions after OAuth and restore them on existing sessions. */
export async function ensureShopifyWebhooksRegistered(
  session: Parameters<typeof shopify.registerWebhooks>[0]["session"],
): Promise<void> {
  if (verifiedWebhookShops.has(session.shop)) return;
  const pending = pendingWebhookRegistrations.get(session.shop);
  if (pending) return pending;

  const registration = registerShopWebhooks(session);
  pendingWebhookRegistrations.set(session.shop, registration);
  try {
    await registration;
  } finally {
    pendingWebhookRegistrations.delete(session.shop);
  }
}

async function registerShopWebhooks(
  session: Parameters<typeof shopify.registerWebhooks>[0]["session"],
) {
  const merchantRef = firestore.collection("merchants").doc(encodeURIComponent(session.shop));
  const merchantSnapshot = await merchantRef.get();
  if (merchantSnapshot.get("webhookRegistrationVersion") === WEBHOOK_REGISTRATION_VERSION) {
    markWebhookShopVerified(session.shop);
    return;
  }

  const registrations = await shopify.registerWebhooks({ session });
  if (!registrations) throw new Error("Shopify did not confirm webhook registration");
  const failures = Object.values(registrations || {}).flat().filter((result) => !result.success);
  if (failures.length > 0) {
    // Another instance can register the same shop's topics concurrently.
    // Confirm the destinations in Shopify before recording successful setup.
    const { admin } = await shopify.unauthenticated.admin(session.shop);
    const response = await admin.graphql(`query VerifyShopWebhooks {
      webhookSubscriptions(first: 100, topics: [PRODUCTS_CREATE, PRODUCTS_UPDATE, PRODUCTS_DELETE, APP_UNINSTALLED, APP_SCOPES_UPDATE]) {
        nodes { topic uri }
      }
    }`);
    const payload = await response.json() as {
      errors?: unknown[];
      data?: { webhookSubscriptions?: { nodes?: Array<{ topic: string; uri: string }> } };
    };
    const nodes = payload.data?.webhookSubscriptions?.nodes ?? [];
    const matches = Object.entries(SHOP_WEBHOOK_PATHS).every(([topic, path]) =>
      nodes.some((node) => node.topic === topic && node.uri === new URL(path, process.env.SHOPIFY_APP_URL).href),
    );
    if (!response.ok || payload.errors?.length || !matches) {
      throw new Error(`Shopify webhook registration failed for ${failures.length} subscription(s)`);
    }
  }
  await merchantRef.set({
    shop: session.shop,
    webhookRegistrationVersion: WEBHOOK_REGISTRATION_VERSION,
    webhooksRegisteredAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  markWebhookShopVerified(session.shop);
}

const requestAdminAuth = new WeakMap<
  Request,
  ReturnType<typeof shopify.authenticate.admin>
>();

export default shopify;
export const apiVersion = ApiVersion.July26;
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate = {
  ...shopify.authenticate,
  admin: (async (request: Request) => {
    let pending = requestAdminAuth.get(request);
    if (!pending) {
      pending = shopify.authenticate.admin(request);
      requestAdminAuth.set(request, pending);
    }
    try {
      return await pending;
    } catch (error) {
      if (error instanceof Response) {
        throw error.clone();
      }
      throw error;
    }
  }) as typeof shopify.authenticate.admin,
};
export const unauthenticated = shopify.unauthenticated;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;
