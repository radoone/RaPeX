# Project Memory

## Shopify App Store UX release — 20 November 2026

The app backend is active at Cloud Run revision `zerorecall-app-store-ux-20261120-v3` (100%, Cloud Build `0dc09c91-fcf9-4d81-a763-2ef38680225f`) and both Shopify Admin extensions are active in Shopify version `zerorecall-app-store-ux-20261120`. The Shopify URL, scopes, webhooks, extension IDs and Cloud Run runtime spec were verified unchanged. The deployed dashboard shows recorded 30-day activity, and the review summary uses saved scoring mode to explain image-led or text-only evidence. The product check resource route must export a loader for OPTIONS. React Router routes preflight there, and Shopify Admin authentication handles it before session loading. The release test returned 204 for OPTIONS and 200 for the actual authenticated POST. Dashboard, manual check, changed-product block and exact finding links from the block and action were verified in Shopify Admin. The beta shop's immediate-email setting was temporarily muted for scoped product checks and verified restored afterwards, with no new findings. No mass audit or Shopify review submission was performed. A paid checkout/return/cancellation was not available with the private Review test plan. Evidence is in `outputs/shopify-app-store-ux-release-2026-11-20/RELEASE.md`.

## Offline session repair and Firestore-only unification — 19 November 2026

On 19 November 2026 at `01:17–02:02 UTC`, `merchantCatalogReconciliationTask` failed across all 8 attempts for `rapex-beta-01.myshopify.com` (`Error: Shopify offline token rotation failed (401)`) because local testing against SQLite rotated the offline token for the same app/shop pair on 18 November and invalidated the older refresh token stored in production Firestore. The live Firestore document `shopify_sessions/offline_rapex-beta-01.myshopify.com` was repaired from the newer local SQLite credential, immediately rotated via `ensureOfflineSession` to a fresh encrypted token pair, and verified with a read-only Admin GraphQL query (`HTTP 200`). To prevent future split-brain token invalidation, Prisma/SQLite was removed completely so local dev, hosted Cloud Run, and Firebase workers share `FirestoreSessionStorage` unconditionally (`webhooks.app.scopes_update.tsx` also updates only `scope`/`updatedAt` transactionally in Firestore), and `FirestoreSessionStorage.loadSession` now catches `ShopifyOfflineReauthError` (HTTP 400/401/403 or expired refresh token) and returns `undefined` so Shopify Admin token exchange can self-heal while background workers continue to fail closed. Cloud Run revision `zerorecall-firestore-sessions-20261119` (Cloud Build `ab3e47a5-4bd5-4938-9b68-4e416ed38566`, image digest `sha256:b97c576fb99ff22339e0744e20464526503d548af0350ece450db48a57651200`) was staged/smoke-verified and promoted to 100% traffic on `zerorecall` with runtime configuration preserved, `/auth/login` HTTP 200, and zero ERROR logs.

## Owner-requested matcher verification — 6 November 2026

Shopify CLI 4.9.4 lists five stores in RadOOne organization `182115011`: dev stores `rapex-beta-01.myshopify.com` (50 products), `rapex-beta-02.myshopify.com` (200), `rapex-beta-03.myshopify.com` (500), `rozlicnytovar.myshopify.com` (84), and client-transfer store `rapex2.myshopify.com`. The four dev catalogs were completely read through Admin GraphQL; this app's CLI execution could not access rapex2 and it has no merchant root. The three beta catalogs have no merchant photos or GTINs, all products are DRAFT, and the same three copied-source positive fixtures recur in each store. Their descriptions disclose the official case numbers, so these catalogs test operations and basic detection rather than independent matcher accuracy.

Read-only Firestore coverage verified 50/200/500 completed products and 3/3/6 findings respectively. Beta 03 has three genuine erroneous uncertain warnings: `ZR-0030` train versus OFKPO barcode suffix (`A12/00075/24`), `ZR-0414` blocks versus TOINSA `03-1414` (`A12/1073/18`), and kitchen bowl versus timer (`A12/00079/24`). Existing local prompt/identity/evidence fixes reject all three in deterministic replay, but the downloaded deployed `checkProductSafetyAPI` revision `checkproductsafetyapi-00071-sur` lacks those fixes. That deployed source configures primary `gemini-3.1-flash-lite`, fallback `gemini-3.5-flash-lite`; worker log windows corroborate 3.1 for the blocks/bowl findings, not the earlier train finding. Do not attribute every historical finding to the current model or assume all consumers share this deployment.

Fresh, cache-free regression used 21 prelabelled pairs / 17 distinct inputs, one batch of 15 text embeddings and actual GTIN/KNN retrieval. It passed 20/21 with zero unavailable final results: the remaining negative laser pair ZK-9110 versus CP (`A12/01083/21`) became uncertain despite conflicting dimensions/construction, confirmed against current official photos. Two negative targets were filtered by retrieval, not rejected by AI. The raw 3.1 model still proposed the blocks numeric coincidence; the local server rule rejected it. All 55 provider attempts used 3.1 (54 successful, one malformed-image failure recovered by text fallback); 3.5 quality was not tested. These tuning/regression results are not independent accuracy estimates. All 31 focused tests and `tsc --noEmit` passed. Evidence and the Slovak dataset proposal are private `outputs/matcher-audit-2026-11-06-*` artifacts. No products, findings, decisions, emails or deployments were changed. Merchant full-product, pair and short-lived caches do not automatically invalidate on a model/prompt change; portable public coverage separately has a policy hash. Preserve baseline/history and use explicit policy/versioning for future controlled reevaluation.

The owner clarified that optimization must retain merchant/source photographs and official risk context, and must allow the same physical product to have a different brand/name/model code across countries. The subsequent local patch selects globally up to three text plus three image candidates after source-ID deduplication across all photos, preserving independent modality distances and exact GTIN results outside the AI budget. No brand equality gate is allowed in candidate selection. Different local codes can pass visual identity with this source's actual compared photo, ≥90 visual score, two distinct structured visual details, and no reported physical contradiction. Do not treat model-authored details as independent proof or invent shared OEM/batch applicability. Generic visual uncertainty and numeric coincidences are rejected by the server.

The corrected 22-pair live regression passed 22/22 with zero unavailable results; all labelled positives survived actual GTIN/KNN selection, including one synthetic local relisting using the original product photos. On the same original 17 inputs, pairs fell 210→60, provider attempts 55→19 and successful-request input tokens 484,949→167,623. The full 18-input run used 21 primary-3.1 calls. Six negative targets were absent from the shortlist, not rejected by AI. These are tuning/regression measurements, not held-out accuracy or production savings guarantees. An initial provider-400 run is preserved separately: the corrected request-specific output schema caps results to the actual distinct candidate count instead of twelve; a live diagnostic accepted four candidates with maxItems=4 and rejected the same fields with maxItems=12. Build, 227 backend tests and focused lint were verified. See `docs/matcher-candidate-budget.md` and private `outputs/matcher-fix-2026-11-06/` evidence.

Matcher policy 7 versions full-product, pair and short-lived caches; portable public coverage also includes budgets/prompt hash. Preserve baselines, findings, decisions and history; this local change enqueues no mass replay. The global shortlist budget must not truncate novel journal delta pairs. No deployment, stored beta-finding cleanup, merchant product changes or emails were performed by these verification runs. This local rebranding policy supersedes older blanket brand/model-mismatch rejection guidance below; deployed consumers have not been verified to contain it.

The owner authorized production deployment on 9 November. The scoped matcher release is now ACTIVE in all seven direct consumers: `checkproductsafetyapi-00072-vov`, `shopifyproductchangetask-00022-xuq`, `merchantmonitoringtask-00025-dok`, `runmerchantdeltamonitoringapi-00041-gel`, `merchantcatalogaudittask-00024-zos`, `scanpublicshopifystoreapi-00030-top`, `freescancatalogtask-00019-faf`. All seven staged bundles built with their preserved production locks; runtime configuration, secrets and triggers were verified unchanged. The helper `scripts/scoped-matcher-budget-release.py` preserves each deployed consumer's existing onboarding/pair-cache flow instead of spreading those features to other consumers. Staged applicable tests passed (31 manual, 31 audit, 20 scanner); the live stateless endpoint smoke passed 6/6, including the three beta negatives, photos, local rebranding and GTIN. Evidence is private `outputs/matcher-production-2026-11-09/`; full release notes are in `docs/matcher-candidate-budget.md`. No full-catalog replay, merchant smoke writes, emails, cache deletion, historical-finding cleanup or baseline resets occurred. The owner explicitly prioritizes minimizing costs: preserve embedding, pair and full-result reuse; never repeat a full catalog just because deployment completed. Older-policy results require reevaluation only when subsequently checked, not a mass replay. This deployment note supersedes the earlier local-only status above.

The owner's subsequent legal question was checked against official GPSR/DSA OJ PDFs and the 29 May 2026 consolidated GPSR text (EUR-Lex through the Jina reader after direct consolidated-PDF retrieval failed). Do not claim EU law expressly mandates an exhaustive historical AI scan of every product: GPSR Articles 5/12/14 impose safety/process/corrective duties; marketplace-specific Article 22(6)/(7) addresses Safety Gate and refers to DSA Article 31(3)'s reasonable-efforts random database checks. Own-catalog sellers and third-party marketplace intermediaries have different roles. Old applicable notices cannot be disregarded just for age; no Safety Gate match is not a safety certificate. All-history indexed initial retrieval plus stored results and new/corrected-source deltas is our engineering choice, not a statutory certification. See `docs/safety-gate-legal-scope.md` and `outputs/gpsr-research-2026-11-09/` for sources and scope.

## Owner-requested public-store rescan — 3 November 2026

During the rescan, 4kidspoint stopped at 2,500 completed products because Gemini repeatedly misspelled source ID `70963128ec44510d9bc5b0b3e49d2b2d20abfdad` as `70963128ec45510d9bc5b0b3e49d2b2d20abfdad` for an Inkari alpaca. Unknown-ID responses remained rejected. A local matcher fix adds `createCandidateAnalysisSchema`: generate with a request-specific enum of actual candidate IDs while preserving all score/reason constraints and server-side validation. Build and 42 focused reliability/schema/coverage tests passed. The fix is active in newly started local scan workers, not yet deployed to Firebase functions. Current 4kidspoint execution session is 73278, resumed from the same saved run/pages. At 21:22:49 UTC the fixed local worker successfully committed the previously failing page: 2,600/9,693 products checked and six flagged products. The response used the exact authoritative candidate ID. It then continued to the next page. Raw embedding-cache log sums now include retried page-25 attempts; do not label those sums unique products or completed checks. Use page/product receipts for durable progress.

The owner subsequently authorized refreshing all other saved public stores too. Batch `owner-public-refresh-9b5f2b30-98bd-4732-a5d6-74df87c541f7` is actively running the remaining 22 stores sequentially, excluding the already active 4kidspoint run. Its durable status is `rapex_meta/{batchId}`; per-store runs and completed 100-product receipts are in each lead's `owner_scan_runs`. Local resumable coordinator and worker copies are in `outputs/public-store-refresh-2026-11-03/` with `batch.json` and per-domain logs. Active execution session is 65319. Do not launch a duplicate coordinator; its PID lock checks the existing worker. On resumption skip already completed stores and reuse completed catalog/check pages. mojetrdlo.sk completed with 109 current products and zero shortlisted matches; The owner then explicitly confirmed babyboutiqueshop.nl no longer exists and requested deletion: its lead subtree and cached products were removed, and `rapex_meta/owner_public_scan_exclusions.domains` excludes it from future/resumed owner refreshes. The coordinator/worker scripts read these exclusions; its earlier failed attempt may remain in the currently running coordinator's historical batch metadata, but it must not be re-enqueued. Later queue entries can continue after such a failure. No prospect emails are authorized or sent as part of these updates.

The owner authorized a new current-state scan of `4kidspoint.sk` using existing cached product embeddings. Browser access to `/products.json` worked while Node fetch received HTTP 429. On the same computer, curl with HTTP/2 returned HTTP 200 for both the exact URL and `?limit=250&page=1`; the underlying transport/session cause is not proven. A paged operational runner is active as `owner-http2-046d2eed-4c96-46df-a41b-f740a12d1ba7` under `rapex_leads/4kidspoint.sk/owner_scan_runs`, using the existing compiled `scanPublicCatalogProducts` engine at threshold 80, batch text embeddings and 16-way vector prefiltering. It fetches the complete public catalog via curl HTTP/2, respects Retry-After on 429, persists completed 100-product check pages and per-product coverage in the run, and replaces the old lead result only after all pages succeed. This is a full current-state scan, not a claimed complete historical delta. Old results were 9,700 products / 47 flagged products. Operational script, snapshot, catalog pages and private logs are in `outputs/4kidspoint-current-scan-2026-11-03/http2-paged/`; `runner.mjs` can resume completed check pages. Do not launch a duplicate run: read the run status and active process first. No permanent scanner deployment or prospect emails were made. The public scanner still lacks an automatic delta consumer for this new coverage.


## Owner-requested monitoring stop and new baseline contract — 3 November 2026

On 3 November at approximately 21:06 Bratislava, the owner explicitly authorized resuming checks and real notification emails in the test store. Fresh run `baseline-c1101d33-1e25-4408-b1ab-e4c9bf87d8e2` completed all 84 imported Shopify products, stored 84 full-product coverage documents and 1,029 pair results, and published the real baseline. It took about 21m48s from worker start; one final-page invalid candidate-ID model response was rejected, then recovered through automatic retry using completed coverage. One new finding produced one webhook-confirmed delivered email. Both subsequent delta checks returned zero sources/products/findings and `hasMore: false`. All five checking queues, the four previously paused import/check/reconciliation/summary schedulers and Vertex AI are restored. Do not resume the cancelled historical task chain. Existing `ownerTestAccess` remains authorized and must not be revoked. Original stop evidence is in `outputs/alert-spend-investigation-2026-11-03/`; resumption evidence is in `outputs/resumed-monitoring-2026-11-03/`. The owner requested optimization proposals only: no proposed concurrency/database optimization was implemented. Query Explain measured ~1.99s text and ~2.01s image server execution, scanning 47,568/103,364 vector entries; do not promise millisecond Firestore KNN latency or charge only returned-document reads.

The owner requires one current-state check per product version followed only by Safety Gate deltas. The source replaces initial 500-alert history pages with bounded product pages doing global indexed GTIN/vector retrieval, stores durable full-check coverage and positive/negative per-pair outcomes, and starts regular journal-only delta monitoring after a completed baseline. This was deployed to seven scoped consumers on 3 November; a follow-up fixes delta report metadata in the monitoring task and manual monitoring API. A controlled production test cloned one real test product into a private temporary QA tenant: 17 candidates / 2 model calls in 47.3s; repeat 1.55s / zero model calls; known-pair delta 6.5s / zero model calls; unseen-pair delta 12.9s / one model call; empty delta 1.1–1.2s / zero model calls. Controlled journal entries referenced existing official records; no public RAPEX record was altered. QA data was deleted and no emails were sent during that isolated QA test. Vertex was disabled afterwards, then restored under the owner's subsequent explicit instruction to resume the real test store. This supersedes older initial-audit paging/cache notes below. See `docs/product-baseline-and-delta.md` for evidence, migration and scoped-release requirements; never fabricate baseline coverage for existing stores or resume cancelled historical tasks. The owner subsequently authorized the real 84-product catalog audit; its progress and final operational status are recorded above and in the linked document.

## What this project is

This repository is a Safety Gate / RAPEX checker for Shopify merchants.

The practical goal is simple:
- take products sold in Shopify
- compare them against the EU Safety Gate database of dangerous non-food products
- create alerts when a Shopify product looks like a product already flagged in Safety Gate

If you only remember one sentence, remember this:

> This project checks whether products sold in a Shopify store appear in, or are similar to, products listed in the EU Safety Gate (formerly RAPEX) database.

## Naming

- The public marketing brand is **ZeroRecall**, with canonical URL `https://zerorecall.online`; Safety Gate remains the name of the official EU data source.
- The Shopify app local display brand is **ZeroRecall** too. Keep the existing technical app handle `safety-gate-monitor-eu` and client ID so installed-app URLs, billing links and email deep links stay valid. On 20 October 2026, Shopify release `zerorecall-api-2026-07-20261020` upgraded both product extensions to supported API `2026-07` and completed the public rename; the ZeroRecall Shopify sidebar and heading were browser-verified. The release used scoped sources under `outputs/shopify-api-release-2026-10-20/source`: committed extension logic plus the supported SDK/config and explicit Preact JSX pragma, preserving other uncommitted extension UX changes locally. The hosted web app and Firebase backend were not redeployed.
- Marketing sources live in `marketing-site/`; build with `npm run marketing:build` and deploy only Firebase Hosting for website-only releases. The Firebase site ID remains `rapex-99a2c`.
- ZeroRecall application email uses the authenticated Brevo sender `info@zerorecall.online` (`BREVO_SENDER_EMAIL`) with `BREVO_SENDER_NAME=ZeroRecall`. Cloudflare Email Routing forwards incoming `info@` mail to `radoone@gmail.com`; keep Cloudflare MX/SPF and Brevo DKIM records together. Public marketing contact links use `info@zerorecall.online`, including localized privacy and About pages. Custom-domain DNS and HTTPS provisioning must be verified separately from a successful Hosting deployment.

- `RAPEX` is the older name used across the codebase and Firestore collection names.
- `Safety Gate` is the current public name of the EU system.
- In practice, both names refer to the same project context in this repository.

## High-level architecture

### 1. Firebase backend

The Firebase Functions project does four jobs:

- imports Safety Gate alerts into Firestore
- exposes an API that checks a product against those alerts
- upserts merchant Shopify products (including vectors) to Firestore
- runs per-shop RAPEX delta monitoring based on checkpoints
- runs first-time full-catalog imports and all-history Safety Gate audits through durable Cloud Tasks

Main files:
- `firebase/functions/src/index.ts`
- `firebase/functions/src/safety-gate-loader.ts`
- `firebase/functions/src/safety-gate-http.ts`
- `firebase/functions/src/merchant-monitoring.ts`
- `firebase/functions/src/merchant-catalog-audit.ts`
- `firebase/functions/src/safety-gate-config.ts`
- `firebase/functions/src/safety-gate-checker.ts`
- `firebase/functions/src/safety-gate-checker-retrieval.ts`
- `firebase/functions/src/safety-gate-checker-results.ts`
- `firebase/functions/src/safety-gate-checker-media.ts`
- `firebase/functions/src/safety-gate-checker.schemas.ts`
- `firebase/functions/prompts/productMatchAnalysis.prompt`

### 2. Firestore database

Firestore is both the RAPEX knowledge base and the merchant app datastore.

Main collections:
- `rapex_alerts`: imported Safety Gate records
- `rapex_alert_images`: per-image embedding documents across Safety Gate history (lightweight, stores only image metadata + vector without duplicated alert fields)
- `rapex_meta/loader_state`: loader checkpoint and run status
- `merchant_match_cache`: short-lived cache for AI match determinations with a 30-day Firestore TTL (`expireAt`)
- `merchants`: tenant root documents storing per-shop settings and monitor state
- `merchants/{shop}/products`: per-shop Shopify product snapshots with vector embeddings
- `merchants/{shop}/alerts`: per-shop alert records for matched Shopify products
- `merchants/{shop}/alerts/{alertId}/decision_events`: immutable merchant decisions with actor, timestamp, outcome, and workflow state
- `merchants/{shop}/checks`: per-shop check history with a 90-day Firestore TTL (`expireAt`)
- `merchants/{shop}/activity_logs`: per-shop activity audit trail
- `merchants/{shop}/webhook_errors`: per-shop webhook error log
- `shopify_sessions`: private Shopify OAuth sessions when the hosted Firestore session adapter is enabled; uninstall and `shop/redact` webhooks must delete these documents

Imported alert documents store:
- raw Safety Gate fields
- metadata such as `recordid`, `alert_date`, `record_timestamp`
- text embeddings for similarity search; picture embeddings live only in `rapex_alert_images`
- available picture embeddings are stored in `rapex_alert_images`, so vector image recall is not limited to a single primary picture

### 3. Shopify app

The Shopify app is the merchant-facing UI and workflow layer.

It:
- listens to Shopify product create/update/delete webhooks and queues durable processing in Firebase
- allows manual checks from the UI
- exposes Shopify Admin UI extensions on product details pages
- allows user-triggered RAPEX delta monitoring runs
- stores merchant-facing business data in Firestore
- stores encrypted Shopify OAuth sessions exclusively in Firestore (`shopify_sessions`) via `FirestoreSessionStorage` for both local development and hosted Cloud Run runtimes so web requests and Firebase task workers share one canonical rotating token pair
- runs on React Router 7 through `@shopify/shopify-app-react-router`

Main files:
- `shopify-client/app/services/safety-gate-checker.server.ts`
- `shopify-client/app/services/product-safety-admin.server.ts`
- `shopify-client/app/merchant-db.server.ts`
- `shopify-client/app/firestore.server.ts`
- `shopify-client/app/firestore-session-storage.server.ts`
- `shopify-client/app/routes/app._index.tsx`
- `shopify-client/app/routes/app.manual-check.tsx`
- `shopify-client/app/routes/app.alerts.tsx`
- `shopify-client/app/routes/api.product-safety-status.ts`
- `shopify-client/app/routes/api.product-safety-check.ts`
- `shopify-client/app/routes/webhooks.products.create.tsx`
- `shopify-client/app/routes/webhooks.products.update.tsx`
- `shopify-client/app/routes/webhooks.products.delete.tsx`
- `shopify-client/extensions/safety-gate-product-block/shopify.extension.toml`
- `shopify-client/extensions/safety-gate-product-action/shopify.extension.toml`

### 4. Marketing site

There is also a standalone marketing landing page in:
- `marketing-site/`

It is intentionally separate from the embedded Shopify app so sales/marketing pages
can be worked on without changing Shopify auth or app routes.

## Real workflow

1. The primary loader (`safety-gate-weekly-loader.ts` via `dailyRapexDeltaLoader`) fetches weekly reports directly from the European Commission's official Safety Gate XML feed (`ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/...`), which publishes every Friday. (OpenDataSoft was used for historical backfill but retired for ongoing delta syncs to eliminate 1-month lag).
2. Records are upserted into Firestore collection `rapex_alerts` using official `ec.europa.eu` schema fields (`caseNumber`, `brand`, `name`, `product`, `type_numberOfModel`, `category`, `danger`, `measures`, `description`, `level`, `riskType`, `notifyingCountry`, `countryOfOrigin`, `batchNumber`, `barcode`, `pictures`, `url`) while maintaining legacy aliases (`alert_number`, `product_brand`, `product_category`, etc.) for seamless backward compatibility.
3. Every alert picture is embedded via Vertex AI multimodal embeddings (`vertexai/multimodalembedding@001`) into `rapex_alert_images`, and text is embedded into `rapex_alerts.vector_text`, allowing vector retrieval over 100% of the entire database without arbitrary date cutoff limits.
4. The loader stores a checkpoint in `rapex_meta/loader_state` (`last_report_year`, `last_report_week`, `last_alert_date`) so subsequent runs only process newly published weekly reports.
5. Manual and bulk product checks send normalized product data to Firebase endpoint `checkProductSafetyAPI`. Shopify create/update webhooks enqueue version-keyed background checks through `startShopifyProductChangeAPI`; delete webhooks enqueue lifecycle cleanup through the same authenticated ingress.
6. The backend compares the product against recent/imported Safety Gate alerts, using AI plus Firestore retrieval/embeddings.
7. The Shopify app upserts checked Shopify products to Firestore `merchants/{shop}/products` through Firebase endpoint `upsertMerchantProductAPI`.
8. Merchant-facing alerts/checks/settings are stored in Firestore under tenant documents (`merchants/{shop}` and subcollections `alerts`, `checks`, `activity_logs`, `webhook_errors`).
9. Shopify Admin product detail extensions show the latest Safety Gate state inline and can trigger a fresh check from the product page.
10. The public Shopify app configuration currently uses `read_products`; high-risk automation creates merchant alerts and priority-review activity entries, but does not mutate Shopify product status. Do not reintroduce `write_products` unless product status updates are intentionally restored and justified for Shopify App Store review.
11. Shopify App Pricing is mandatory in the Shopify app UI: pricing, trial days, public/private plans, and test plans are configured in the Shopify Partner Dashboard. Production subscription checks use Partner API `activeSubscription` with `SHOPIFY_PARTNER_ORG_ID`, `SHOPIFY_PARTNER_API_TOKEN`, `SHOPIFY_APP_GID`, and the shop GID fetched from Admin GraphQL. Store the Partner token in the host's secret manager; grant only the required Manage apps permission. `SHOPIFY_BILLING_MODE=legacy` is an explicit compatibility path only for a confirmed legacy app. The app redirects merchants without a verified active plan to `https://admin.shopify.com/store/:store_handle/charges/:app_handle/pricing_plans`; set `SHOPIFY_APP_HANDLE` in the Shopify app environment and in Firebase only when Firebase email links are enabled. A local bypass is enabled only when `NODE_ENV !== "production"` and `SHOPIFY_BILLING_BYPASS` is not `false`; never rely on it for production or App Store review. Verified entitlement is cached on the merchant root with its plan, verification time, and billing-period end, and scheduled monitoring plus product create/update checks fail closed when it is absent or expired. Product deletion cleanup always runs so stale products do not remain after entitlement ends.
12. Daily monitoring defaults to "since last check", while manual/user-triggered monitoring can also run against explicit recent windows such as the last 7 days by passing `monitoringMode` / `days` to the Firebase monitoring API.
13. Monitoring compares only RAPEX records newer than the chosen checkpoint/window in `merchants/{shop}.monitorState`, queries registered tenants directly from `merchants`, then uses vector retrieval over `merchants/{shop}/products` to shortlist likely merchant products before running the Gemini 2.5 Flash matcher. Daily per-shop runs enqueue `merchantMonitoringTask` through Firebase Task Queue and persist run status/progress in `merchants/{shop}/monitoring_runs/{runId}`; retries use a stable run ID and stable check document IDs so replay does not duplicate checks. The Firebase runtime service account needs `roles/cloudtasks.enqueuer` to schedule the queue.
14. The Shopify dashboard reads only the current shop's latest documents from `merchants/{shop}/monitoring_runs`, shows a bounded status/progress summary, and never exposes backend error text. Missing or unreadable run history must not break the rest of the dashboard.
15. Product create/update/delete webhooks enqueue Firebase Cloud Tasks through the authenticated ingress; webhook requests never perform model work inline. Create/update ingress and workers require a current entitlement. Product deletion is lifecycle cleanup and remains enqueueable after entitlement ends: mark the product and its alerts as deleted while retaining checks, decisions, and audit history. Delayed update tasks at or before the recorded deletion version must not resurrect a product; a newer version may reactivate it. These webhook and scheduled flows work while Shopify Admin is closed, provided the app has a stable, publicly reachable host and Shopify has registered the subscriptions. Product create/update tasks use stable version-keyed task IDs. Shopify delivery must receive a retryable error when enqueueing fails. Newly imported or updated Safety Gate alerts trigger merchant delta tasks after the scheduled XML load succeeds. Daily catalog reconciliation now recovers missed product webhooks; see `docs/catalog-reconciliation.md`.
16. The first dashboard audit is enqueued to `merchantCatalogAuditTask`. Each retryable task imports one Shopify page (up to 100 products), reuses unchanged Firestore embeddings, batches text embeddings in groups of 50, and advances the cursor only after the whole page is persisted. It then checks all indexed Safety Gate history in 500-alert pages, using the merchant monitoring vector shortlist before Gemini. Run state and safe progress counts live under `merchants/{shop}/initial_catalog_runs/{runId}` and on the merchant root; task payloads never include access tokens. The app mirrors its offline Shopify session into private `shopify_sessions` when starting the job, and uninstall / `shop/redact` delete that copy. Product import does not set `lastCheckedAt` or count as a completed safety check.
17. Prisma remains only for Shopify sessions.

## ZeroRecall domain and application email

### Ownership and traffic flow

- Domain registration stays at Websupport. Authoritative DNS is hosted by Cloudflare using `arturo.ns.cloudflare.com` and `tessa.ns.cloudflare.com`.
- `https://zerorecall.online` serves Firebase Hosting site `rapex-99a2c`. Its root A record is `199.36.158.100`; root TXT is `hosting-site=rapex-99a2c`. Keep the old Websupport root A/AAAA records removed. HTTP redirects to HTTPS.
- `www.zerorecall.online` has a DNS-only CNAME to `rapex-99a2c.web.app` and a Firebase custom-domain redirect to `zerorecall.online`. Its certificate provisioning is separate from the root domain; verify its current TLS status before claiming it works.
- Incoming email: `info@zerorecall.online` → Cloudflare Email Routing → `radoone@gmail.com`. The `info@` routing rule is enabled and the destination is verified. Catch-all is disabled.
- Outgoing application email: Firebase Functions → Brevo transactional API → recipient. The verified Brevo sender is `ZeroRecall <info@zerorecall.online>` (sender ID `2`). This does not configure Gmail's “Send as” feature. Replies to `info@` follow the Cloudflare incoming route.

### DNS records for email

Keep Cloudflare's incoming-mail records and Brevo's outgoing authentication records together. They serve different purposes. Do not restore Websupport MX records, proxy DKIM CNAMEs, create a second SPF record, or weaken DMARC to `p=none` merely because a provider example uses it.

| Type | Name | Value / purpose |
| --- | --- | --- |
| MX | `@` | Cloudflare-managed `route1.mx.cloudflare.net` (43), `route2.mx.cloudflare.net` (72), `route3.mx.cloudflare.net` (62) |
| TXT | `@` | `v=spf1 include:_spf.mx.cloudflare.net ~all` |
| TXT | `cf2024-1._domainkey` | Cloudflare-managed DKIM public key; retain it |
| TXT | `_dmarc` | `v=DMARC1; p=quarantine` |
| TXT | `@` | Brevo ownership code supplied in Brevo's domain settings; retain it |
| CNAME | `brevo1._domainkey` | `b1.zerorecall-online.dkim.brevo.com` — DNS only |
| CNAME | `brevo2._domainkey` | `b2.zerorecall-online.dkim.brevo.com` — DNS only |

Brevo verified `zerorecall.online` and both DKIM records on 19 October 2026. Brevo uses its own envelope/return-path domain for the shared sending pool; the visible From domain authenticates through aligned DKIM. Do not add another root SPF record to match the visible From address.

### Firebase runtime configuration

The following non-secret values are set on all four production functions in project `rapex-99a2c`, region `europe-west1`:

```text
BREVO_SENDER_EMAIL=info@zerorecall.online
BREVO_SENDER_NAME=ZeroRecall
MARKETING_SITE_URL=https://zerorecall.online
```

- `freeScanRequestAPI`: free-scan confirmation email.
- `processFreeScanRequestJob`: free-scan report email.
- `sendImmediateSafetyGateAlertEmail`: newly created merchant alert email.
- `weeklyClearSafetyGateSummary`: scheduled merchant summary email.

The 19 October change updated only `serviceConfig.environmentVariables` through the Cloud Functions v2 API with an explicit update mask, merging existing environment variables. It preserved deployed code and secret bindings, and all four update operations completed successfully. Do not redeploy unrelated uncommitted backend changes to change an email sender.

A local `firebase/functions/.env.rapex-99a2c` contains the same three non-secret values for subsequent Firebase CLI deployments. Keep this deployment-local file untracked; do not assume it is ignored without checking. Existing `BREVO_API_KEY` and `BREVO_WEBHOOK_SECRET` remain in Google Secret Manager. Never commit, print, or put their values in browser-facing/Vite configuration. Merchant delivery audit state is still updated only by the authenticated Brevo webhook; a test API response must not fabricate merchant notification records.

Relevant implementation: `firebase/functions/src/email-notifications.ts`, `firebase/functions/src/free-scan.ts`, function bindings in `firebase/functions/src/index.ts`, and operational notes in `firebase/functions/EMAIL_NOTIFICATIONS.md`. The visible sender name in the free-scan source was still hardcoded as `Safety Gate Monitor` at this configuration-only change; its From email uses `BREVO_SENDER_EMAIL`. Merchant notifications read `BREVO_SENDER_NAME`.

The subsequent 19 October email-template implementation moves alert, weekly-summary, free-scan confirmation and scan-report content into the pure renderers in `firebase/functions/src/email-templates.ts`. All four support Slovak/English HTML and plain text, the chosen ivory/forest-green design, real dynamic facts and clear next actions. Both send paths now read `BREVO_SENDER_NAME` (default `ZeroRecall`) and set Reply-To. Optional alert imagery is from the actual Safety Gate record, never the fictional preview asset. Generate examples with `firebase/functions/scripts/render-email-previews.mjs` after building Functions; the output under `outputs/email-templates/` is explicitly illustrative and never sends mail. Keep incomplete-monitoring and no-new-findings states distinct, preserve confirmation tokens, and restrict free-scan product links to the requested shop. See `EMAIL_NOTIFICATIONS.md` and the root `design-qa.md` for validation and deployment limits. The email templates and EU localization were deployed on 19 October 2026; see the scoped-release note below.

Weekly email previews include up to five individual findings with actual Safety Gate images when available, matcher reasons, current decision states and authenticated detail links. Fetch at most five new and five active alert documents from the current merchant's own subcollection, deduplicate and prioritise new entries; older open findings can still appear during a week with zero new findings. Never label a resolved/dismissed finding as needing review, and never insert the fictional preview photograph into real messages.

Public ZeroRecall home/about/privacy pages and all four email types now have local-source support for the 24 official EU languages. `localization/catalogs/{code}.json` is canonical; run root `npm run localization:build` and `npm run localization:check` after changes. Generated outputs are `marketing-site/locales/*.json` and `firebase/functions/src/email-locales.ts`. The website lazy-loads the selected language, preserves `lang` across public pages and passes it to free-scan requests. `normalizeEmailLanguage` accepts supported base/regional locales and falls back to English. Merchant email still follows `notificationLanguage`. Do not translate product identifiers or rewrite stored source/matcher facts during delivery. The internal scanner is excluded. See `localization/README.md` for provenance, authority references, tests and the distinction between local source readiness and production deployment.

### Verification and limits of the evidence

- A transactional test sent through the same Brevo API integration from `ZeroRecall <info@zerorecall.online>` was received in the destination Gmail inbox on 19 October 2026. Gmail headers showed `spf=pass`, `dkim=pass` for `zerorecall.online`, and `dmarc=pass`. Brevo reported `delivered` for both authorized test recipients.
- A separate incoming test to `info@zerorecall.online` was recorded as `Forwarded` to `radoone@gmail.com` by Cloudflare. Testing a forwarding alias from its own destination Gmail account may suppress a separate inbox copy; use another sending address for a clean incoming-mail test.
- These checks prove the sender integration and routing configuration. They do not prove a complete merchant-alert trigger, weekly scheduler, or free-scan confirmation/worker/report flow. The marketing free-scan form still needs a production Turnstile site key in its build; do not claim it is operational merely because email delivery works.

## Important product behavior

- The app is not a generic Safety Gate browser. It is a checker for the merchant's own Shopify catalog.
- The core question is not "what alerts exist?" but "does this Shopify product match a dangerous product in Safety Gate?"
- Matching is similarity-based, not exact-ID matching only.
- Similarity can use product title, description, brand, model, category, and sometimes image data.
- Similarity can use product title, description, brand, model, category, and multiple product images when available.
- Merchant product checks persist per-shop Shopify products into `merchants/{shop}/products` early enough that repeated checks can reuse cached `vector_text` / `vector_image` instead of always re-embedding the product, as long as the same `shop`, `productId`, and `sourceUpdatedAt` are provided.
- Alert image retrieval and merchant monitoring use `rapex_alert_images` for all available current pictures. On 24 October 2026 the owner authorized removal of inline `rapex_alerts.vector_image` copies and their obsolete source-only index. Do not recreate those copies or a primary-vector fallback in source documents; Shopify product vectors are separate and remain in product documents. Weekly, historical and maintenance writers must write picture vectors only to `rapex_alert_images`. See `docs/alert-image-storage.md`.
- Safety check responses now distinguish between `overallSimilarity` (final review score) and `imageSimilarity` (visual packaging similarity).
- Candidate alert retrieval and merchant product monitoring use Cosine Distance threshold pre-filtering (`textDistance <= 0.38` and `imageDistance <= 0.35` in `safety-gate-config.ts`) to immediately classify products as safe, bypassing the expensive Gemini LLM matcher when no high-similarity vector matches are found.
- **Batch Vectorization for Store Scanning & Large Catalogs:** Whenever scanning public Shopify store sortiments or performing bulk catalog audits, **ALWAYS use batch vectorization (`embedTexts` in batches of 50–100) and fast Firestore KNN vector search (`retrieveAlertsForVector`)** to pre-filter candidate alerts before invoking Gemini LLM models. Never run isolated per-item LLM checks in a loop over large product catalogs. Multimodal LLM analysis (Gemini 2.5 Flash `checkProductAgainstAlerts`) must strictly serve as a targeted arbiter only on the shortlist of candidate pairs that passed the vector similarity threshold.
- **Store Scanner Embedding Persistence:** The store scanner persists all vectorized products into Firestore subcollection `rapex_leads/{domain}/products/{productId}` with `vector_text: FieldValue.vector(...)`. On subsequent scans or re-runs of the same domain, existing embeddings are batch-loaded directly from Firestore and reused with zero Vertex AI embedding cost and minimal latency.
- **Lead Generation & Public Store Scanner Isolation:** The public store scanner (`firebase/functions/src/public-store-scanner.ts` / `scanPublicShopifyStoreAPI`) and its Firestore collection `rapex_leads` are internal prospecting and lead-generation tools for the app owner. They run exclusively on Firebase (Cloud Functions + Firestore / Firebase Hosting) and must never be exposed in the merchant-facing Shopify Admin app menu (`shopify-client`).
- The product matching Gemini prompt (`firebase/functions/prompts/productMatchAnalysis.prompt`) uses specific heuristics to ensure accurate results: exact brand & model matches are scored 90+, explicit brand or model mismatches are rejected as non-matches, unknown/unbranded alerts are matched based on visual and category similarity, and generic broad category-only matches are discarded to minimize false positives.
- The old single `similarity` score is no longer part of the current checker response contract; use `overallSimilarity` in backend and UI code.
- The matcher prompt uses the bounded internal `SafetyGateAnalysisMatches` schema (candidate ID, similarity scores and concise reason only). Never use the full enriched `SafetyGateMatch` warning schema as model output: reproducing source records caused hallucinated URLs and a real synchronous timeout during owner testing. The server enriches results from authoritative Safety Gate records and validated variant evidence. A successful empty cached-vector shortlist is final; only absent reusable vectors trigger fresh embedding, while retrieval failures remain errors.
- There is a per-shop similarity threshold in Firestore collection `merchant_settings`.
- If the external/API check fails, the app now uses a robust **ErrorBoundary** system to inform the merchant and allow retry, rather than silently failing open with a "safe" result.
- The UI uses **Shopify Polaris Web Components** (with `s-` prefix) to ensure a native look and feel within the Shopify Admin.
- The Shopify app UI should follow a Shopify Admin merchant workflow: **review match → compare product → choose action → keep an audit trail**. Prefer clear merchant actions such as "Needs review", "Check one product", "Review alerts", "Resolve", and "Dismiss" over internal implementation language such as "active", "unsafe", "candidate alerts", or raw monitoring modes.
- "Needs review" is reserved for active unresolved merchant decisions across the dashboard, Review Queue, and manual product checks. Historical resolved/dismissed matches must be labelled as reviewed history, not counted as current flagged products. Cached catalog refresh actions should describe the merchant outcome (for example, "Refresh catalog coverage") instead of implying every unchanged product is rechecked from scratch.
- The **Alert Table** supports **Bulk Actions** (Resolve/Dismiss) for efficient management of multiple findings.
- Merchant alert decisions are written transactionally to the alert and an immutable `decision_events` subcollection. The Alert Detail modal shows the ten latest events. `reviewState` distinguishes `needs_review`, `waiting_for_supplier`, `resolved`, and `dismissed`; `waiting_for_supplier` remains an open alert (`status: active`) so existing open-alert queries continue to include it. Legacy `contacted_supplier` alerts are normalized to `waiting_for_supplier` when read.
- `shopify_sessions` contains encrypted Shopify OAuth access and refresh tokens in Firestore and must remain server-only. GDPR `shop/redact` and uninstall handlers delete sessions through `sessionStorage`. Failed merchant-data deletion must return a retryable webhook error and never acknowledge completion.
- High-risk alerts ("Serious" or "High") are visually prioritized in the UI with critical color coding and borders.
- The **Alert Detail Modal** should prioritize merchant decision-making first: show the Shopify product, the likely Safety Gate match, why it matched, and the recommended action before exposing deeper technical scoring/debug details.
- The review outcome **Other** requires a non-empty audit note. Enforce this in the modal and in both Review Queue and manual-check server actions; show the outcome in decision history and audit reports.
- Manual checks now include **Skeleton loading states** and product search so merchants can find a specific Shopify product instead of scanning a fixed recent-products list.
- The dashboard primary action should describe the actual monitoring behavior. "Check all products" implies a full catalog scan; use clearer wording when the action checks new Safety Gate alerts or runs delta monitoring.
- The Shopify app should sell its value inside the product UI: onboarding is value-first, dashboard shows subscription proof metrics, and empty alert queues show a demo Safety Gate match workflow so new merchants understand the paid outcome before real alerts exist.
- Slack notifications and webhook inputs are completely removed from the app and backend (without backward compatibility shims) to keep the app focused exclusively on Shopify-native review workflows and compliance audit trails.
- The merchant UI exposes language selection for the 24 official EU languages: English, Bulgarian, Czech, Danish, German, Greek, Spanish, Estonian, Finnish, French, Irish, Croatian, Hungarian, Italian, Lithuanian, Latvian, Maltese, Dutch, Polish, Portuguese, Romanian, Slovak, Slovenian, and Swedish.
- Merchant safety email is sent through Brevo from Firebase only. A newly created `merchants/{shop}/alerts/{alertId}` document triggers one immediate email; updates do not resend it. A Monday 08:00 `Europe/Bratislava` job sends an all-clear summary only when the preceding seven-day window contains no new merchant alert.
- Merchant email preferences live on `merchants/{shop}` as `emailNotifications`, `immediateAlertEmails`, `weeklySummaryEmails`, `notificationEmail`, `notificationLanguage`, and `notificationEmailSource`. Legacy `emailNotifications` migrates to both new preferences. They default to enabled with the Shopify contact email when the authenticated app can retrieve it, and remain editable/disableable in Settings. Delivery lifecycle is stored in `merchants/{shop}/email_notifications`; Brevo delivery webhooks, authenticated with a bearer secret, are the only source that marks an email delivered in the audit trail. Immediate and weekly email sends require a current cached monitoring entitlement.
- On first dashboard visit, begin the catalog import and full Safety Gate monitoring automatically when coverage is incomplete. While it runs, show only the progress state; after it completes, show either the action queue or an all-clear status. Do not mark an initial scan as consumed when Shopify returns zero catalog products, so a later visit can retry it.
- The first catalog audit runs as a Firebase Cloud Task rather than fire-and-forget work in the Shopify request process. Keep its import and alert cursors durable and idempotent, show progress from Firestore, and mark the free scan consumed only after a non-empty catalog has completed all-history monitoring. If Shopify returns zero products, leave the free scan available for a later retry.
- The marketing-site free scan accepts only public `*.myshopify.com` domains through the Firebase Hosting `/api/free-scan` rewrite. `freeScanRequestAPI` requires a server-verified Cloudflare Turnstile token, rate limits by IP/domain/email plus a global daily budget, and sends a single-use 30-minute email confirmation link through Brevo. A confirmed request is preflighted for a nonempty public JSON catalog before its Firestore `free_scan_requests` status changes to `queued`; `processFreeScanRequestJob` triggers on that status update, scans the entire available public catalog through durable `freeScanCatalogTask` pages using the shared scanner engine, then submits a report through Brevo. The page polls status while open, but email delivery is the primary result path. Never enable Cloudflare's test keys in production, and do not claim a scan succeeded before the worker finishes or Brevo accepts the report. This one-off free scan is separate from the installed app's ongoing monitoring and Monday all-clear emails.
- Free scan request records expire after 30 days; free-scan rate-limit records expire after 2 days. Public scan lead documents and product snapshots/search vectors expire 90 days after the latest scan. Merchant check history and AI match cache expire after 90 and 30 days respectively. These Firestore TTL policies use `expireAt`; deletion can occur after, not exactly at, the expiration timestamp. Merchant alerts, decisions, and audit history remain until the store's Shopify `shop/redact` purge runs after uninstall.

## Technical Standards & Lessons Learned

- **Shopify product extension review links:** Translate extension-to-extension navigation via `extension:` only for the product block's action launcher. For a finding, return an absolute Shopify Admin app URL with the authenticated shop and the exact `open` finding ID. A relative `/app/alerts` from a product extension resolved outside App Home.
- **Dashboard monitoring evidence:** Show the rolling 30-day count only from recorded completed monitoring runs since the current baseline. Counts of Safety Gate records are per-run work, so a record considered again is counted again. Missing counts or a truncated history must not display as verified zero. An excluded manual check must not create a check receipt or appear as no match.
- **Audit CSV downloads:** File downloads must bypass React Router data navigation. Keep CSV responses in an authenticated resource route and trigger a real download; navigating a page loader to a CSV response can leave `useLoaderData` without `records` and crash the report. Verify the actual downloaded file in the embedded Shopify flow, not only report preview.
- **Coverage semantics:** A merchant product snapshot, `sourceUpdatedAt`, or embedding proves catalog registration, not completed Safety Gate retrieval. Count a saved Safety Gate result as coverage only for the current Shopify product version: persist the checked product's `sourceUpdatedAt` on new check records; for legacy records without it, count only when `checkedAt` is at or after the current Shopify `updatedAt`. Keep imported/monitored products distinct from completed checks and possible matches, and use the same state semantics in dashboard totals, catalog rows, filters, and emails.
- **Monitoring cursor compatibility:** Firestore queries ordered by alert date, record timestamp, and `FieldPath.documentId()` must never call `startAfter` with an empty document ID. Legacy monitor checkpoints may have a timestamp without `lastRapexAlertDocId`; resume them with an inclusive boundary and idempotent deduplication. Verify the actual delta run: local catalog refresh can fail with a query-boundary HTTP 500 while the UI still displays full protection.
- **Billing preview evidence:** Local billing bypass is not proof of an active Shopify subscription. Verify the hosted pricing page and subscription return flow with bypass disabled; a correctly shaped pricing URL can still return Shopify 404 if the app/plan is unavailable for the test store.

- **Dependency Management:** Prefer internal types (e.g., `app/types/product.ts`) over heavy external libraries (like `@shopify/hydrogen`) just for type definitions to avoid version conflicts with React Router/Vite.
- **UI Framework:** The `s-` prefix is mandatory for Polaris Web Components as they are registered as Custom Elements. Do not attempt to remove them.
- **Preact UI extensions:** Every `.jsx` file built with `@shopify/ui-extensions/preact` must begin with `/** @jsxImportSource preact */`. Without the JSX import source pragma, the extension can fail inside Shopify's remote DOM worker with `Cannot add property __, object is not extensible`, leaving Admin action modals blank or stuck.
- **Error Handling:** In the React Router-based Shopify app, use `useRouteError` and `isRouteErrorResponse` in per-route `ErrorBoundary` components to handle API failures gracefully without breaking the entire Admin UI.
- **i18n:** All merchant-facing strings, including error messages, status labels, modal headings, table labels, and bulk action labels, must be localized through `shopify-client/app/locales/`. `shopify-client/app/i18n.ts` should stay as the small i18next initialization file. The language selector exposes the 24 official EU languages via `EU_LANGUAGES` in `shopify-client/app/locales/languages.ts`; English and Slovak are the most complete locales, while other EU languages may provide core workflow translations with English fallback for longer explanatory text.
- **Translation coverage:** When adding or changing primary merchant workflow text, update at least `shopify-client/app/locales/en.ts` and `shopify-client/app/locales/sk.ts` fully, then add/update the per-language core workflow locale files for the other EU languages in `shopify-client/app/locales/{bg,cs,da,de,el,es,et,fi,fr,ga,hr,hu,it,lt,lv,mt,nl,pl,pt,ro,sl,sv}.ts`. Those per-language files include both short UI labels and a `long` block for longer merchant-facing explanatory copy used by dashboard cards, alert queues, manual checks, settings, and match analysis. Do not hardcode merchant-facing English in React components or Shopify UI extensions unless the string is developer-only/debug-only.
- **Country-Specific Regulatory & Legal Localization:** Whenever adding or expanding marketing pages or locale resources for additional EU countries/languages (e.g. Czech Republic, Germany, France, Poland, etc.):
  - **Always look up and reference the specific national market surveillance authority** for that country (e.g., 🇸🇰 SOI for Slovakia, 🇨🇿 ČOI for Czechia, 🇩🇪 BAuA / Gewerbeaufsicht for Germany, 🇫🇷 DGCCRF for France, 🇵🇱 UOKiK / Inspekcja Handlowa for Poland, etc.).
  - **Identify specific national sanctions and recall refund rules** under that country's consumer protection laws and GPSR enforcement framework (e.g., local currency/euro fine ceilings, mandatory customer reimbursement timelines).
  - **Provide direct authoritative links** to both the EU GPSR (Regulation EU 2023/988 on EUR-Lex) and the local national inspection/market surveillance portal.
- **Validation:** Before handing off Shopify client changes, run `npx tsc --noEmit`, `npm run lint`, and `npm run build` from `shopify-client/`. ESLint intentionally ignores generated `extensions/*/dist/**` bundles.
- **Firestore adapter:** `shopify-client/app/merchant-db.server.ts` is a Firestore-backed Prisma-like adapter, not Prisma itself. If app routes use Prisma-style methods such as `updateMany`, they must exist on this adapter. Always scope merchant alert mutations by `shop` as well as alert/product id.
- **Package compatibility:** The Shopify client uses `@shopify/shopify-app-react-router@4` with React Router 7.x and React 19. Pin the React Router family at `7.18.2`: `7.18.3` tightened action-origin validation and breaks POST actions in Shopify dev and TLS-terminating proxy setups. Do not upgrade to React Router 8 until Shopify's app package supports that peer set. Adapter v4 supports React >=18; the unused deprecated Polaris React package has been removed, allowing React 19.3.1. Shopify app React Router v4 requires Node 22 or newer and Shopify API v15; its v3 breaking change removes `eventId` and `resourceId` from Events webhook contexts, so do not read these fields if Events webhooks are introduced. `@react-router/dev@7.18.2` passes Vite's deprecated `envFile: false` in its internal compilers; `patches/@react-router+dev+7.18.2.patch` converts it to `envDir: false`, and the root `postinstall` applies that patch with `patch-package`. Keep this patch while the app stays on Router 7.18.2/Vite 8. Shopify client ESLint uses flat config with ESLint 9.x because `eslint-plugin-import@2.32.0` does not support ESLint 10.
- **React Router future flags:** Shopify client opts in to the React Router v8 future flags while staying on v7. When `v8_passThroughRequests` is enabled, route path/query decisions should use the loader/action `url` argument for normalized URLs; `request.url` may include Router data-request suffixes.
- **Firebase TypeScript library:** Firebase Functions deploys to Node 22 and uses `Array.at`; keep the `ES2022` TypeScript library enabled even while emitted JavaScript targets ES2021. `firebase/functions/package.json` pins its engine to Node 22, so use Node 22 for that package's install, checks, and deploys; the root `.nvmrc` targets Shopify development separately.
- **Hosted Shopify app:** The stable embedded app and product-webhook receiver run as Cloud Run service `zerorecall` (previously `safety-gate-shopify`) in `europe-west1`, built from the repository root `Dockerfile` so the root React Router patch is applied. Keep Node 22 (Docker pins 22.23.4) and the stable Cloud Run URL synchronized with the Shopify app config's application and redirect URLs. Store Shopify API secret and Firebase API keys in Secret Manager; never copy `.env` files into the image. Shopify Partner billing credentials are still required for production entitlement verification.
- **Node version:** Use the repo `.nvmrc` Node version for installs and Shopify development.
- **Shopify app config:** Webhook definitions in `shopify-client/app/shopify.server.ts` should use `DeliveryMethod.Http` from `@shopify/shopify-app-react-router/server`; do not use the string `"http"`. Do not add unsupported future flags such as `removeRest` or old Remix-only embedded auth flags.

## Data source

Primary external source:
- European Commission official weekly Safety Gate XML feed for ongoing ingestion
- OpenDataSoft dataset `healthref-europe-rapex-en` for historical backfill only

Relevant facts:
- this is the EU rapid alert system for dangerous non-food products
- the codebase still uses `rapex` in names for historical reasons

## Source of truth inside the repo

When explaining or changing behavior, prefer these files as the source of truth:

- ingestion and API surface: `firebase/functions/src/index.ts`
- weekly XML ingestion and loader internals: `firebase/functions/src/safety-gate-weekly-loader.ts` and `firebase/functions/src/safety-gate-loader.ts`
- recent embedding backfill trigger: `firebase/functions/src/index.ts`
- HTTP parsing/auth/CORS for product checks: `firebase/functions/src/safety-gate-http.ts`
- merchant product upsert + delta monitoring: `firebase/functions/src/merchant-monitoring.ts`
- delayed product-event ordering guard: `firebase/functions/src/product-lifecycle.ts`
- durable first catalog audit: `firebase/functions/src/merchant-catalog-audit.ts`
- shared Firebase config/constants: `firebase/functions/src/safety-gate-config.ts`
- main product matching logic: `firebase/functions/src/safety-gate-checker.ts`
- alert retrieval and Firestore/RAG lookup: `firebase/functions/src/safety-gate-checker-retrieval.ts`
- result shaping, recommendations, and response parsing: `firebase/functions/src/safety-gate-checker-results.ts`
- image/media normalization for matcher inputs: `firebase/functions/src/safety-gate-checker-media.ts`
- Genkit prompt asset for product matching text instructions: `firebase/functions/prompts/productMatchAnalysis.prompt`
- Shopify-to-checker integration: `shopify-client/app/services/safety-gate-checker.server.ts`
- Shopify Firestore business data adapter: `shopify-client/app/merchant-db.server.ts`
- Shopify Firestore Admin init: `shopify-client/app/firestore.server.ts`
- Prisma datasource config and migrations path: `shopify-client/prisma.config.ts`
- Prisma runtime client and SQLite adapter wiring (sessions only): `shopify-client/app/db.server.ts`
- product normalization: `shopify-client/app/services/safety-gate-checker.client.ts`
- Prisma schema: `shopify-client/prisma/schema.prisma` (contains only `Session` in current architecture)

## Maintenance rule

Merchant UX review (26 October 2026): `MonitoringStatus` must explain the next action for paused/unverified monitoring and explicitly distinguish development preview from background monitoring. An active entitlement with a completed run older than 48 hours displays a monitoring warning; queued/processing work and billing failures take precedence. This warning is a UI freshness signal, not a claim that a scheduled task failed. The dashboard's ongoing-value counts are saved current-version checks, total checks and closed findings, never invented time savings or a safety guarantee. Shared merchant guidance is translated for all 24 EU languages in `app/locales/experience.ts`. Keep full product titles wrapping in the review queue with actions visible, and scope bulk decisions to visible selected findings after filtering.

Use `AdminCard` for merchant cards so Polaris `s-section` owns their surface; keep inner layout in app CSS. Shopify Admin alignment uses Inter, compact headings, native banners and native settings checkboxes. Keep the pinned Polaris 1 runtime contract and do not style shadow-DOM internals. See `DESIGN.md` for the captured reference.

When the project purpose, architecture, workflow, or important conventions change, update this `AGENTS.md` too.

## Commit convention

Use Conventional Commits for all repository commits. The format is:

```text
type(scope): short imperative summary
```

Preferred types:
- `feat`: user-visible feature or workflow addition
- `fix`: bug fix or behavioral correction
- `docs`: documentation-only change
- `chore`: dependency, tooling, lockfile, or repository maintenance
- `refactor`: internal code change without intended behavior change
- `test`: test-only change

Use a concrete scope such as `shopify-client`, `firebase`, `i18n`, `deps`, `ui`, `marketing`, `repo`, or `agents`. Examples:
- `feat(shopify-client): improve alert review workflow`
- `fix(firebase): normalize axios content type headers`
- `chore(deps): update project dependencies`

Also update `AGENTS.md` whenever you learn something project-specific that is both important and likely to be reused in future work, even if it came from debugging rather than planned feature work.

Typical cases when `AGENTS.md` should be updated:
- the main user-facing purpose of the repo changes
- a new important workflow is added
- a new integration becomes part of the core architecture
- naming or terminology changes in a way that could confuse other LLMs or agents
- a debugging session reveals a non-obvious project rule, compatibility constraint, or implementation detail that future agents are likely to hit again

## What to avoid misunderstanding

- This is not a store compliance rules engine for all regulations.
- This is not a marketplace scraper.
- This is not only an AI chatbot over Safety Gate data.
- This is not only a Firestore data loader.

Those pieces exist, but the user-facing purpose is:

Shopify product safety monitoring against the EU Safety Gate / RAPEX database.

## Short summary for other LLMs

Use this summary if you need a compact mental model:

"`rapex` is a monorepo where Firebase imports EU Safety Gate alerts into Firestore, and a Shopify app checks merchant products against that dataset, then records and displays product safety alerts."

## EU localization release, 19 October 2026

Firebase Hosting and the four email functions are deployed with all 24 languages. Because production backend sources differed from the repository, release archives were based on each function’s existing deployed source and replaced only `email-notifications`, `email-templates`, `email-localization`, `email-locales` and `free-scan` TypeScript/compiled modules. Cloud Functions v2 updates used the explicit `buildConfig.source` mask; package locks, unrelated code, triggers and runtime settings were preserved. The overlay passed 20 tests against the production dependency lock; repository Functions tests passed 28 tests. The two merchant-email functions also receive `SHOPIFY_APP_HANDLE=safety-gate-monitor-eu`, verified against the hosted app and Shopify configuration. Future CLI releases must preserve this value along with sender settings and secrets. The public production selector was verified in all 24 languages, with French navigation across all three pages. Full live email-trigger/scheduler and free-scan flows remain separate verification boundaries; the public free-scan form is still unavailable without a production Turnstile build key. Sanitized deployment evidence is in `outputs/localization-release-2026-10-19/`.

## Full public catalog scans

Free marketing scans now traverse the entire available public Shopify catalog, with no 100-product or 10,000-product ceiling. Confirmation/rate limits remain in `free-scan.ts`. `processFreeScanRequestJob` only enqueues a stable request/page task and retries enqueue failures. `freeScanCatalogTask` processes 50-product pages through the existing batch-embedding/cache → KNN → targeted matcher engine exported as `scanPublicCatalogProducts`; it never invokes isolated model checks for every product. Root `nextPage`, cumulative counts, `catalogComplete`, and per-product receipts under `free_scan_requests/{id}/products` are committed transactionally. A retry after a committed page repairs the continuation enqueue without repeating counts. Receipt `expireAt` follows the request's 30-day expiry; shared lead/product vectors retain their 90-day expiry. Completion requires an actual empty catalog page, successful checks for every fetched unseen product, and Brevo report acceptance. Fetch/embedding/matcher failures never count as clear or completed. Reports preview up to five findings while counts cover the full catalog; request product receipts retain matched-product references. The internal protected scanner keeps its existing explicit limits and stays separate from the public flow.

The queue permits two concurrent tasks, eight attempts and a 30-minute dispatch deadline. Payloads contain only request ID and page index, never email addresses, confirmation secrets or API keys. The runtime service account needs Cloud Tasks enqueue permission; task invocation remains authenticated. Public form availability still depends on a real Turnstile build key; deploying the full-catalog worker does not configure that key.


## Temporary owner E2E access, 20 October 2026

The owner explicitly authorized testing the full flow without a paid subscription. Only `merchants/rozlicnytovar.myshopify.com` has a temporary cached access grant (`planHandle=temporary-owner-e2e-test`, `testAccessGrant.paidSubscription=false`) expiring **21 October 2026 at 07:07:49 UTC / 09:07:49 Europe/Bratislava**. It is not proof of a Shopify subscription; `billingVerifiedAt` was not fabricated. Backend entitlement guards enforce `subscriptionValidUntil`. Original fields and a guarded rollback script are under `outputs/e2e-test-2026-10-20/`; do not extend access or apply it to other merchants without owner authorization.

Draft product `12362851549448` (MOXY / ZeroRecall E2E TEST) triggered the real Shopify create webhook, Cloud Task, matcher (98% overall, 100% image), alert `y9FElVwv7Pqhzh0JwRfy`, and automatic immediate email. Gmail inbox receipt was verified at 09:10; notification audit status was `accepted`, not webhook-confirmed `delivered`. The product remains draft and the finding remains needs review for owner workflow testing.

## Turnstile activation and owner notices, 21 October 2026

The existing Managed Cloudflare widget now allows `zerorecall.online` in addition to its earlier hosts. The matching production `TURNSTILE_SECRET_KEY` version 1 was verified against the widget without rotation. The public site key is retained in tracked `marketing-site/.env.production`; it is public browser configuration, not a secret. Production builds must retain it. Submit stays disabled until the widget callback supplies verification and is disabled again on expiry/reset. Cloudflare's test keys remain prohibited in production.

`notifyFreeScanOwner` is a separate retrying Firestore creation trigger for valid `free_scan_requests/{requestId}` documents. It sends to `FREE_SCAN_OWNER_EMAIL=radoone@gmail.com` from the existing authenticated ZeroRecall sender, including domain, applicant email and request time in Slovak. It reports receipt of a request before customer confirmation, not a completed scan. A transaction lease plus accepted-state check and provider idempotency key avoid normal duplicate sends; a failed owner notice retries independently of the visitor's confirmation/scan. The request's `ownerNotification` contains acceptance/message ID, never a fabricated delivered state. Confirmation tokens and hashes must never appear in owner mail. No Shopify application or other existing Functions code was redeployed for this addition.

The owner-notification-only production fixture was accepted by the new trigger and Brevo reported it delivered on 21 October. The public form was rendered with the real site key; automated Chrome verification returned Cloudflare 300030 and requires manual browser verification. Do not claim an accepted public request or complete confirmation/scan/report journey from the independent owner-mail test. See `outputs/turnstile-owner-release-2026-10-21/`.


## Marketing conversion paths, 22 October 2026

The marketing home page keeps two visible entry points: a primary one-off free catalog check (`#free-scan`) and a secondary outlined Shopify installation button. Installation also remains prominent in the navigation (including mobile), in the paid monitoring section (`#pricing`), and at the final CTA. Preserve `https://apps.shopify.com/safety-gate-checker` while its listing is being prepared; do not hide installation merely because the listing is not yet public. `#example` now targets the single illustrative comparison in the hero. Keep one request form and its existing confirmation, Turnstile and status API behavior. The widget uses the supported compact size so the form fits narrow screens. Only errors after a visitor attempts a request scroll into view; background widget failures must not jump away from the hero.

Public contact is `info@zerorecall.online`, and the author is identified as Radovan Stas, founder of ZeroRecall. The free check is distinct from the paid Shopify application's ongoing monitoring and decision history. Legal detail is expandable and retains official country/EU links. Canonical web translations remain in `localization/catalogs/`; regenerating web catalogs must not change email copy for a marketing-only release. The implementation and browser QA are recorded locally under `outputs/marketing-conversion-2026-10-22/`. The complete request/confirmation/catalog/report path was verified against the unchanged production service using an owner-authorized public catalog. Hosting-only release artifacts are prepared under `outputs/marketing-release-2026-10-22/`; verify production after deployment.

## Consolidated source review, 22 October 2026

Keep all deployable email/localization and durable free-scan sources tracked, including generated `email-locales.ts`; private browser evidence, deployment archives and runtime `.env.*` files stay local. The marketing release `bb77539` is deployed and the public form completed a real 297-product catalog scan through a received report. The App Store listing remains unpublished; preserve the existing installation URL.

Identifier comparisons in the merchant review modal require full equality after trimming/case normalization. A model prefix or partial barcode is not an identifier match, and Shopify product type is a category, not a model. Missing identifiers remain unspecified. Production Firestore credential failures must throw rather than return an empty alert queue or pretend a write succeeded. CSV exports authenticate the shop and neutralize formula-leading merchant text.

Shopify extensions use `shopify.i18n.translate` with English/Slovak locale resources and the supported `2026-07` API. Use guarded `globalThis` event listeners in the extension sandbox, not unguarded `window`. A report retry may treat a provider-confirmed duplicate idempotency key as already submitted; it must never infer delivered status from acceptance.

Direct review links must wait for `customElements.whenDefined("s-modal")` and open the overlay once. Never combine `showOverlay()` with a command-trigger click or a timed second open: the command can toggle it closed again. Cancel pending opens on effect cleanup and depend on the alert ID rather than a newly created alert object. Production browser verification found this issue after following the dashboard review link; manual opening worked. The correction has regression coverage in `test/review-modal.test.ts`.

## Email review working changes, 23 October 2026

The local email review keeps bounded official source evidence in `compactScanPreview` for future free-scan reports: actual case number, model, source URL and matcher reason. Do not present internal record UUIDs as public Safety Gate references or invent a public record URL. Renderer links to official records require an HTTPS European Commission host; product links require the exact requested shop origin. Public site links preserve the email language and the report's monitoring CTA targets `#pricing`. Official risk values may include the suffix `risk` (for example `Serious risk`), so localize and highlight both short and full values. Mobile alert source photos are bounded to 180px. These review corrections were prepared locally before the production-readiness implementation; evidence and original findings are in `outputs/email-review-2026-10-23/REVIEW.md`.

The email review originally found that the shared merchant notification send path wrote `failed` on an error but rejects every existing notification ID as a duplicate, so failed immediate/weekly sends cannot resume through a replay. Free-scan reports also preview at most five matches without a recipient-accessible complete result list. Preserve the short preview, but implement a complete authorized result export separately; do not expose detailed findings through the anonymous status endpoint. The subsequent production-readiness implementation below addresses these issues separately from the renderer review.


## Merchant workflow clarity, 23 October 2026

Catalog coverage, filters and rows use the same current-product-version predicate through `catalog-state.ts`. A changed product may still have an open finding; display those independent facts separately. Never attach a shop-wide open-alert badge or raw activity text to the last product check. Historical successful runs do not imply a current monitoring entitlement; development bypass, unverified billing, expired access and queued/failed runs have explicit states. Do not promise a next completed check using a hardcoded clock time.

The review UI can fill missing official references from the actual imported `rapex_alerts` record without mutating saved matcher facts or merchant decisions. Validate public case-number shape and HTTPS Commission links; internal hashes and arbitrary URLs are not public references. Shopify vendor is not evidence of brand equality. New `match_not_confirmed` outcomes remain distinct from historical `verified_safe` outcomes.

Decision history reads immutable tenant-scoped decision events, separately from finding snapshots. Report preview and CSV share the same detected-date/status filters. The CSV includes current findings and every stored decision event for the selected findings; retain formula neutralization and authenticated resource downloads. Preview limits must be visible and must not truncate the full export. Legacy exclusion rules apply to manual client checks only; show their actual scope and affected-product preview, not a claim that background monitoring applies them.

## Production readiness changes, 23 October 2026

Merchant email retries must use transactional leases, frozen recipient/content, safe terminal states and a tenant-specific UUID in Brevo `headers.idempotencyKey` (not the old `Idempotency-Key` spelling). Immediate event retries and weekly scheduler retry configuration are separate deployment settings. Brevo's key retention is 30 minutes; ambiguous acceptance must stop for operator review after 25 minutes rather than resend outside that window. Known rejections may retry within the attempt budget. Free-scan report submission has its own durable lease/acceptance state so a task retry cannot resend a previously accepted report.

The full free-scan export uses a separate random report secret delivered only in the recipient email's fragment link. The frontend removes the fragment from history and POSTs it for 200-receipt pages; the anonymous status GET remains counts-only. Only completed, unexpired requests authorize the export. Receipt data preserves all stored product warnings; email previews stay bounded to five products/one warning. Keep CSV formula neutralization and exact Shopify/Commission URL allowlists. Existing completed requests are not automatically remailed.

Production billing must validate the returned shop identity, explicitly active prices and a future finite cycle/trial expiry, and must fail closed on entitlement-persistence errors. The current Partner organization is unregistered for the App Store and the public listing is Draft; the hosted pricing page is 404. The owner subsequently authorized client `ZeroRecall subscription verification` with only `Manage apps`; the Partner API returned a verified null subscription for the development shop. Its token is stored in Secret Manager with secret-scoped runtime access. App Store registration, plans and a real subscription return remain external launch gates; never bypass production billing. See `docs/production-readiness.md`.

The app records the authenticated `shopifyShopId`, actual `subscriptionPeriodEnd`, and `billingRefreshAfter` with verified managed contracts. `subscriptionValidUntil` is a finite access cache capped at 24 hours. `refreshShopifyBillingEntitlements` renews up to 100 oldest-due tenants hourly in groups of five via the Partner API, with its token bound from Secret Manager. Null/expired contracts revoke cached access; failures defer the tenant and retain only the finite prior cache. No Shopify Admin session is needed for renewal.

The readiness source release is `c9e2e32`: Cloud Run, six scoped email/free-scan functions, Hosting, and the new hourly billing function are deployed. Verify the custom scheduler identity's `roles/run.invoker` on the billing service; a successful function creation alone did not prove execution (the first manual invocation returned 403, and the repeat succeeded after confirming/reapplying the intended binding). Never make the function public to resolve that failure. The real owner contract refresh succeeded with a verified null contract, and the complete seven-product export and reissued recipient email were verified. The remaining paid journey is blocked by App Store registration/plan availability, not by absent Partner API credentials. See `docs/production-readiness.md` for evidence boundaries.

## Firebase correctness hardening, 23 October 2026

Technical failures are incomplete checks, never clean matches: required vector retrieval, model unavailability/malformed output and text embedding failures throw. Reliability cache version 3 excludes old ambiguous results. Alert-to-merchant KNN recall expands until the similarity threshold is exhausted; global product-to-source retrieval keeps a bounded nearest-neighbour shortlist and processes all selected candidates; a saturated 1,000-result boundary fails explicitly pending partitioned retrieval. AI processes every selected candidate in batches of 12.

Both manual and background findings use the same transactional product/source key (`finding_` + SHA-256 of product ID, NUL, Safety Gate alert ID). Preserve original evidence, merchant decisions and legacy findings; technical rechecks no longer auto-resolve them. Manual decision modals show the exact finding being changed. Product deletion creates a versioned tombstone even before import, removes vectors and fences late writes. Before recursive deletion, mark the installation retired; all worker/import/run writes must respect retirement and the captured installation identity. Imports require an existing merchant. Merchant vector reuse requires `embeddingVersion: 2` and matching source version.

Weekly imports use content hashes and an atomic `rapex_changes` journal with server commit timestamps so corrections to older publications are monitored independently of publication-date cursors. Checkpoints retain full timestamp/document-ID tuples. History/windowed audit checkpoints are scoped separately. Daily/manual overflow pages continue through durable tasks and incomplete pages do not report overall success. Keep batch vectorization and targeted AI.

Operational safeguards and release/rollback instructions are in `docs/firebase-operations.md`. The hourly read-only health scheduler uses its dedicated `safety-gate-backend-health` service account; maintain private invocation and viewer-only database access. Keep database deletion protection and operations alerting configured. The owner explicitly disabled scheduled backups and PITR on 24 October 2026; keep paid recovery disabled unless the owner asks to re-enable it. A successful backup configuration or recovery request is not evidence of a completed backup or verified restore; alert-policy creation is not proof of a received incident email. Preserve those evidence distinctions.

Global nearest-neighbour retrieval remains bounded; the live official-record positive control exposed that expanding all sources inside a broad distance threshold is not a practical product query. Visual scores require images on both sides. Merchant similarity thresholds are stored on the merchant root (the old `merchant_settings` naming is historical).

## Dependency alignment, 23 October 2026

Use `.nvmrc` Node 22.23.4 and npm 12.2.1. Root npm workspaces explicitly include both Shopify extensions. Root `package-lock.json` owns Firebase CLI, Shopify app and extensions; Firebase Functions retains its own lockfile for independent Cloud Functions builds. Do not recreate Shopify/extension lockfiles or the obsolete `shopify-client/ra-pex` manifest. `npm run deps:check` validates stable exact pins, shared versions and both lockfiles. `save-exact=true` prevents new range drift. npm 12 blocks dependency lifecycle scripts by default: reviewed, version-specific `allowScripts` entries permit Prisma, native SQLite, esbuild and other required build hooks; review new versions instead of approving all scripts. Cloud Functions' managed npm may differ, so validate the standalone Functions install too.

Shopify adapter v4 defaults to Polaris 2. Keep the existing Polaris 1 component contract through the shared `app/polaris.ts` URL in the root script, AppProvider and server preload until a separate visual migration is verified. Both UI extension SDKs and extension API targets use 2026-10; the application Admin API remains 2026-07. TypeScript stays 6.0.3 because typescript-eslint supports <6.1; ESLint stays 9.39.5 because import/react/a11y plugins do not support 10; Prisma stays 6.19.3 because Shopify session-storage-prisma 11 requires 6; React/DOM are 19.3.1 with matching 19.3.0 types after removing the unused Polaris React dependency; augment React.JSX for custom elements. Router stays on the known working Shopify-template pin 7.18.2 (including its Vite patch). Node typings track the production Node 22 runtime.

Security overrides are isolated to each install root: root GraphQL utilities, deepmerge-ts, lodash and UUID receive repaired versions; Functions patches Jaeger propagation and UUID without forcing the full Genkit OpenTelemetry 1.x stack onto an incompatible new SDK. Remaining OpenTelemetry 1.x advisories and the old tedious instrumentation must stay visible in audit reports until upstream supports a coherent telemetry migration. Never use `npm audit fix --force` to downgrade Shopify packages or migrate Prisma behind the session adapter's peer contract.

The scoped dependency-only release helper is `firebase/functions/scripts/scoped-dependency-release.py` (`prepare`, `validate`, `deploy [names...]`, `check`). It preserves each function's deployed application source, replaces only canonical package/lock inputs, refuses source or concurrent deployment drift and retains private rollback snapshots. GraphQL tools utilities must stay on repaired 12.1.0 for now: 13 removes `createGraphQLError`, still imported by Shopify codegen loaders. Verify code generation, not only the application bundle. Root exact Preact/signals/extension SDK declarations also ensure the hoisted SDK resolves its optional peers after a clean workspace install.

The final 24 October dependency audit also reports Zod <4.6.6 (GHSA-mrhx-c7xc-m3w5), with two high dependency-path findings in Functions. Genkit 1.43.0 still requires Zod 3 (^3.23.8; latest compatible 3.25.76), so forcing Zod 4 breaks its contract. Keep this exception visible; earlier zero-high evidence predates the advisory update. Root audit has no high/critical findings.

Dependency security maintenance (3 November 2026): both install roots override glob to 14.0.2 and only modern `minimatch@>=9.0.0` branches to 11.0.1; Functions also fixes follow-redirects at 1.16.2. React Router fs-routes 7.18.2 needs its committed patch because minimatch 11 removed `makeRe`; keep root postinstall/Docker patch application. Root production audit is clean; seven moderate development-tool paths remain. Functions retains 51 moderate telemetry paths and two high Zod/Genkit paths pending supported upstream migrations. Use `scripts/scoped-security-dependency-release.py` within Functions for security-only releases: preserve each live function's own manifest and application sources rather than injecting the full canonical dependency set into isolated functions. See `docs/dependency-security-2026-11-03.md`.

React 19 production verification exposed text hydration mismatch #418 when server UTC and browser-local date formatting differed. SSR date text now uses `LocalDateTime`: a stable ISO/UTC initial render via `useSyncExternalStore` server snapshot, then browser-local formatting after hydration. Use it for absolute/relative date text on dashboard, catalog, queue, history and reports; do not suppress hydration warnings to hide locale/time-zone mismatches. Audit date-filter boundaries stay in UTC calendar dates. Regression tests compare SSR markup across UTC, Bratislava and Los Angeles and prevent relative clock formatters during SSR.

The synchronous `checkProductSafetyAPI` timeout is 240 seconds. Production image verification found that two bounded matcher batches (12 text plus up to 6 image candidates), source-image download timeouts and model latency can exceed the old 120-second platform deadline. The hosted Shopify service uses a 300-second request timeout, leaving headroom over that backend limit (the old host limit was only 60 seconds). Preserve these explicit runtime settings on dependency-only releases; a text-only smoke test does not validate the image path. Shopify CLI v4 deployment uses `--allow-updates --no-input`; `--force` was removed.

Synchronous image checks also use bounded matching work: at most two independent 12-candidate model batches overlap, source media downloads run in windows of four, and a request-scoped cache retains at most 16 image promises. Preserve every shortlisted candidate, first-successful image order, image limits, public-HTTPS/SSRF checks and matcher rules. Do not introduce unbounded model/download parallelism or share merchant/product image caches globally. The image timeout control must be uncached to measure this path.


## Daily catalog reconciliation — 3 November 2026

Public-scan onboarding cache (prepared 3 November 2026): use authenticated Admin API `shop.myshopifyDomain` + `primaryDomain.host` to authorize `rapex_leads` product cache reads. Reuse only compatible model/dimension/exact-input text vectors and exact-URL image vectors. The public scanner now shares the merchant 12-text/6-image retrieval contract and stores unfiltered positive/negative portable coverage with a pre-retrieval server checkpoint. Onboarding adopts fresh, identical policy/fact results with installation fences; missing Admin-only GTINs can be supplemented without repeating similarity analysis. Newer source changes currently cause a conservative normal current-index check, not gap-only replay; established merchant deltas are unchanged. Old text-only scans need an explicit upgrade run before their results qualify. The owner explicitly requires deployment **only after all active public scans finish**. Keep worker `lib` intact; compile/test in an isolated directory. Scoped release targets only `merchantCatalogAuditTask`, `scanPublicShopifyStoreAPI`, `freeScanCatalogTask` via `scripts/scoped-onboarding-cache-release.py`, whose deploy command checks local and server-side completion. See `docs/public-scan-onboarding-cache.md`; prepared source is not deployment evidence.

That release completed on 4 November after all 22 retained public-store scans finished (37,880 products; 49 products with possible matches). Verified ACTIVE revisions: `merchantcatalogaudittask-00021-qiz`, `scanpublicshopifystoreapi-00028-ras`, `freescancatalogtask-00017-qem`; runtime configuration/triggers preserved, public scanner OPTIONS HTTP 204. Watch session `42787` exited successfully. The local canonical scanner was rebuilt only after old workers exited. No image-vector upgrade scan or real onboarding-transfer smoke run was started; old finished results retain their original coverage. Private final evidence lives in `outputs/onboarding-cache-2026-11-03/` and `outputs/public-store-refresh-2026-11-03/final-summary.json`.

`dailyMerchantCatalogReconciliation` runs at 02:17 Europe/Bratislava and queues `merchantCatalogReconciliationTask`. Established entitled catalogs enumerate Shopify IDs/versions in stable 100-product pages; every stored product's absence must be confirmed by a complete successful `nodes(ids:)` response before deletion. Offline private sessions, durable prepared metadata pages, stable recovery task IDs, installation/run/lease fences and retryable continuation enqueue are required. Initial catalog audits retain bulk-vectorization ownership; unentitled/incomplete-audit shops receive existence cleanup only. `product-deletion.ts` tombstones products and marks findings in resumable 200-document batches without changing merchant decisions/history. Catalog run completion means comparison/dispatch, not completed safety checks. Reconciliation runs have 90-day `expireAt` TTL and disabled `prepared` indexing. Release only the two new functions and scoped product-worker changes with `scripts/scoped-catalog-reconciliation-release.py`. Live owner-shop verification covered 84 Shopify products plus one synthetic missing-product fixture; its queued deletion was explicitly dispatched past the shared AI backlog to test correctness. The fixture product was removed and its job is labelled. See `docs/catalog-reconciliation.md`; queue latency remains distinct from correctness.

## Owner-authorized production testing — 2 November 2026

Monitoring performance (3 November 2026): source retrieval uses bounded windows of four, while product analysis remains bounded to two products and the existing 12-candidate model batches. Durable monitoring runs publish an immutable prepared page under private `monitoring_work_*` subcollections, then commit per-product completion markers after version-fenced check/finding writes. Retry reuses that prepared source/cursor snapshot and skips completed products; it must not advance the source/change cursor until the page finishes. Work snapshots allowlist product facts and never duplicate vectors/tokens. Four dedicated work collection groups use seven-day `expireAt` TTL and disabled unused indexes; preserve the separate TTL configuration script. Finding `monitoringWorkKey` retains creation counts across retries without changing merchant decisions. See `docs/monitoring-performance.md`; release only reviewed functions with `firebase/functions/scripts/scoped-monitoring-work-release.py` because deployed lifecycle sources differ. Calls without a durable run ID only receive parallel retrieval, not cross-request resume.

The matcher moved to the existing Vertex AI plugin on 3 November after Gemini Developer API returned HTTP 402 for depleted AI Studio prepaid credit. Keep Gemini 2.5 Flash/Flash Lite, the existing prompt and vector-first pipeline; model attempts are capped at 60 seconds each and 150 seconds total per 12-candidate analysis after media preparation. Provider billing/auth failures remain unavailable checks. Shopify billing refresh also requires `SHOPIFY_PARTNER_ORG_ID` and `SHOPIFY_APP_GID` in addition to its token secret. See `docs/monitoring-incident-2026-11-03.md`.

The owner explicitly requested pricing-plan enforcement remain disabled for `rozlicnytovar.myshopify.com` until they ask to turn it back on. The private, installation-bound `ownerTestAccess` grant implements this without fabricating a Shopify subscription. Do not automatically expire or revoke this grant; revoke only on owner instruction using `firebase/functions/scripts/owner-test-access.mjs --shop=rozlicnytovar.myshopify.com --disable`. Other shops retain normal production billing. This explicit authorization supersedes earlier notes prohibiting QA grants for this one shop. See `docs/owner-test-access.md`. The owner also authorized creating 40 clearly labelled test products (10 GTIN, 10 text-AI, 10 image-AI, 10 negative controls) and exercising checks, real alert emails, and test-finding decision history; ACTIVE products are permitted because this is their test store. Do not modify unrelated existing findings.

The owner confirmed on 2 November that the product is still in testing before public launch and explicitly permits necessary breaking changes. Backward compatibility is therefore not a requirement for this work; coordinate affected code and data migrations when changing a contract. Existing hosted infrastructure is deployed, so continue to distinguish deployment success from actual workflow verification and preserve unrelated data and secrets.

Monitoring product retrieval (3 November 2026): merchant GTIN/KNN searches project only source version, deletion and computed distance metadata, excluding product vectors. Hydrate allowlisted matcher facts with field-masked `getAll` (max 100 IDs/batch) through one `createMonitoringProductCache` per shop/page. Share pending/resolved facts by document ID + source version only; bound resolved retention to 2,048 entries / 16 MiB. Do not share source-specific matched-image priority or cache data across shops/pages. Missing/deleted/version-changed hydration cannot become stale matcher input; final writes retain authoritative version fences. Projection saves response bytes, not billed KNN reads; hydration adds reads. Live 40-source parity preserved 212 pairs/facts/image order, with retrieval 46.69s → 19.23s and returned JSON 68.18MB → 0.149MB. Release only the three reviewed consumers with `scripts/scoped-monitoring-products-release.py`; see `docs/monitoring-performance.md` for limits/evidence.

Bounded catalog strategy (3 November 2026): `loadSmallMonitoringCatalog` uses exact in-memory cosine matching only for complete streamed snapshots ≤250 stored product documents (including tombstones), ≤16 MiB serialized, with ≥16 source vector searches and searchCount×4 ≥ productCount. A capped count probe avoids downloading large catalogs. Growth/size/unsupported-vector cases use existing KNN; read failures stay unavailable. Near-cutoff/image-score numerical ambiguities fall back per source. Preserve GTIN priority, all pictures, thresholds, version-fenced writes and vector-free durable work. This is an operational threshold, not a merchant plan tier. Public RAPEX hydration is instance-local and versioned by document path + native nanosecond `updateTime`, after fresh metadata/membership probes; 4,096 entries / 64 MiB / ten-minute TTL. Only public alert/image paths and allowlisted fields may be shared. Cold instances add hydration reads; warm reuse saves large responses, not metadata billing reads. Corrections/re-embedding invalidate immediately; probe/hydration races fail for retry. Release only the three consumers via `scripts/scoped-monitoring-catalog-release.py`; see `docs/monitoring-performance.md` for evidence and cost/latency limits.
