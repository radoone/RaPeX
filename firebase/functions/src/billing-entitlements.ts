import { FieldValue, Timestamp } from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";
import { db } from "./firebase-admin.js";

const REFRESH_INTERVAL_MS = 50 * 60_000;

type Subscription = { shop?: { id?: string }; currentBillingCycle?: { endTime?: string }; trialEndsAt?: string; cancelAtEndOfCycle?: boolean; items?: Array<{ handle?: string }> };
export function parsePartnerEntitlement(subscription: Subscription | null, shopId: string, now = Date.now()) {
  if (subscription && subscription.shop?.id !== shopId) throw new Error("Subscription tenant mismatch");
  const planHandle = subscription?.items?.find(item => item.handle?.trim())?.handle || null;
  const end = Date.parse(subscription?.currentBillingCycle?.endTime || subscription?.trialEndsAt || "");
  const active = Boolean(subscription && planHandle && Number.isFinite(end) && end > now);
  return {
    subscriptionStatus: active ? "active" : "inactive", monitoringEntitled: active,
    planHandle: active ? planHandle : null,
    subscriptionPeriodEnd: active ? Timestamp.fromMillis(end) : null,
    subscriptionValidUntil: active ? Timestamp.fromMillis(Math.min(end, now + 24 * 60 * 60_000)) : null,
    cancelAtEndOfCycle: Boolean(subscription?.cancelAtEndOfCycle),
  };
}

/** Renew the finite access cache while Shopify Admin is closed. Bounded oldest-due work. */
export async function refreshShopifyEntitlements(): Promise<{ verified: number; failed: number }> {
  const org = process.env.SHOPIFY_PARTNER_ORG_ID;
  const token = process.env.SHOPIFY_PARTNER_API_TOKEN;
  const appId = process.env.SHOPIFY_APP_GID;
  if (!org || !token || !appId) throw new Error("Partner billing verification is not configured");
  const startedAt = Date.now();
  const cutoff = Timestamp.fromMillis(startedAt);
  let verified = 0, failed = 0;
  for (;;) {
  const due = await db.collection("merchants").where("billingRefreshAfter", "<=", cutoff).orderBy("billingRefreshAfter").limit(100).get();
  if (!due.size) break;
  for (let index = 0; index < due.docs.length; index += 5) {
    if (Date.now() - startedAt > 7 * 60_000) {
      logger.error("Subscription verification capacity exceeded; oldest-due work remains for the next run");
      return { verified, failed };
    }
    await Promise.all(due.docs.slice(index, index + 5).map(async merchant => {
      const shopId = merchant.get("shopifyShopId");
      try {
        if (typeof shopId !== "string" || !/^gid:\/\/shopify\/Shop\/\d+$/.test(shopId)) throw new Error("Missing verified shop identity");
        const response = await fetch(`https://partners.shopify.com/${encodeURIComponent(org)}/api/${encodeURIComponent(process.env.SHOPIFY_PARTNER_API_VERSION || "2026-07")}/graphql.json`, {
          method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
          body: JSON.stringify({ query: "query($appId: ID!, $shopId: ID!) { activeSubscription(appId:$appId, shopId:$shopId) { shop { id } cancelAtEndOfCycle trialEndsAt currentBillingCycle { endTime } items { handle } } }", variables: { appId, shopId } }),
          signal: globalThis.AbortSignal.timeout(10_000),
        });
        const payload = await response.json() as { data?: { activeSubscription?: Subscription | null }; errors?: Array<{ message?: unknown }> };
        const errorMessages = Array.isArray(payload.errors)
          ? payload.errors.map(entry => (typeof entry?.message === "string" ? entry.message.trim() : "")).filter(Boolean)
          : [];
        const shopPurged = Boolean(
          response.ok &&
          errorMessages.length > 0 &&
          errorMessages.every(msg => msg === "Shop has been purged") &&
          (!payload.data || payload.data.activeSubscription == null),
        );
        if (shopPurged) {
          await db.runTransaction(async transaction => {
            const current = await transaction.get(merchant.ref);
            if (!current.exists || current.get("shopifyShopId") !== shopId) return;
            transaction.update(merchant.ref, {
              ...parsePartnerEntitlement(null, shopId),
              billingMonitoringFirstVerifiedAt: FieldValue.delete(),
              billingVerifiedAt: FieldValue.serverTimestamp(),
              billingRefreshAfter: FieldValue.delete(),
              billingRefreshErrorCode: "shop_purged",
            });
          });
          logger.warn("Scheduled subscription verification stopped: shop has been purged", { merchantId: merchant.id });
          verified++;
          return;
        }
        if (!response.ok || payload.errors?.length || !payload.data || !("activeSubscription" in payload.data)) {
          throw new Error(`Subscription verification failed (HTTP ${response.status}${errorMessages.length ? `: ${errorMessages.join("; ").slice(0, 200)}` : ""})`);
        }
        const entitlement = parsePartnerEntitlement(payload.data.activeSubscription || null, shopId);
        await db.runTransaction(async transaction => {
          const current = await transaction.get(merchant.ref);
          if (!current.exists || current.get("shopifyShopId") !== shopId) return;
          const firstVerifiedAt = current.get("billingMonitoringFirstVerifiedAt");
          const previousVerification = current.get("billingVerifiedAt");
          const firstMonitoringVerification = current.get("monitoringEntitled") === true && firstVerifiedAt instanceof Timestamp
            ? firstVerifiedAt
            : current.get("monitoringEntitled") === true && previousVerification instanceof Timestamp
              ? previousVerification
              : FieldValue.serverTimestamp();
          transaction.update(merchant.ref, {
            ...entitlement,
            billingMonitoringFirstVerifiedAt: entitlement.monitoringEntitled ? firstMonitoringVerification : FieldValue.delete(),
            billingVerifiedAt: FieldValue.serverTimestamp(),
            billingRefreshAfter: Timestamp.fromMillis(Date.now() + REFRESH_INTERVAL_MS),
            billingRefreshErrorCode: FieldValue.delete(),
          });
        });
        verified++;
      } catch (error) {
        failed++;
        // Keep an already verified, finite cache during a temporary provider outage.
        // Move failures behind other due shops so they cannot starve verification.
        await db.runTransaction(async transaction => {
          const current = await transaction.get(merchant.ref);
          if (current.exists) transaction.update(merchant.ref, { billingRefreshAfter: Timestamp.fromMillis(Date.now() + 5 * 60_000), billingRefreshErrorCode: "verification_failed" });
        });
        const reason = error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200);
        logger.error("Scheduled subscription verification failed", { merchantId: merchant.id, reason });
      }
    }));
  }
  if (due.size < 100) break;
  if (Date.now() - startedAt > 7 * 60_000) {
    logger.error("Subscription verification capacity exceeded; oldest-due work remains for the next run");
    break;
  }
  }
  return { verified, failed };
}
