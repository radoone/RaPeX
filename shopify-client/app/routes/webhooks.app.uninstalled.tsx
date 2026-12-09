import type { ActionFunctionArgs } from "react-router";
import { authenticate, invalidateWebhookRegistrationCache } from "../shopify.server";
import { purgeMerchantShopData } from "../merchant-db.server";
import { invalidateCatalogProductsCache } from "../services/catalog-products-cache.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);
  invalidateWebhookRegistrationCache(shop);
  invalidateCatalogProductsCache(shop);

  try {
    await purgeMerchantShopData(shop);
  } catch (error) {
    console.error("Failed to purge merchant data on uninstall", { shop, error });
    return new Response(null, { status: 500 });
  }

  return new Response();
};
