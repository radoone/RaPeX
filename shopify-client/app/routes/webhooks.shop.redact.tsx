import type { ActionFunctionArgs } from "react-router";
import { authenticate, invalidateWebhookRegistrationCache } from "../shopify.server";
import { purgeMerchantShopData } from "../merchant-db.server";
import { invalidateCatalogProductsCache } from "../services/catalog-products-cache.server";

/**
 * GDPR webhook: shop/redact
 * Shopify sends this 48 hours after a store uninstalls the app.
 * We must delete all data associated with this shop.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);
  invalidateWebhookRegistrationCache(shop);
  invalidateCatalogProductsCache(shop);

  try {
    await purgeMerchantShopData(shop);
  } catch (error) {
    console.error(`Error during shop redact for ${shop}:`, error);
    // Return a retryable response so Shopify does not treat failed deletion as complete.
    return new Response(null, { status: 500 });
  }

  return new Response(null, { status: 200 });
};
