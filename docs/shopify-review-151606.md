# Shopify review 151606 · 30 December 2026

## Audit evidence

Cloud Run revision merchantcatalogaudittask-00033-pec, 28 December UTC. Two Shopify imports logged 17 products each. Monitor page index 1 returned HTTP 500 three times from 00:11:46 to 00:14:53 and five times from 00:19:53 to 00:35:15. Each attempt supplied a 5,496-unit description to Genkit's 5,000-unit validator. The page cursor advances only after the whole page succeeds. Retrying the same input could never finish. The screenshot's 12/17 fits this failure. The tenant document was unavailable and we could not independently link the screenshot to the logged shop.

All eight recorded inputs failed validation before the change and passed locally at their original length afterwards. The isolated test interrupts a 17-product run at 12, retries and replays page two. It records 17 distinct checks and 17 simulated evaluations. A separate test checks trailing model evidence beyond 120,000 characters and strips injected closing tags. Run npm test in firebase/functions.

Policy 9 prevents reuse of comparisons made with shorter prompts. Existing results remain stored. A subsequent check may cost more, including for previously cached products. No bulk replay. Retrieval still uses a short description excerpt. Firestore, transport and model capacity still apply.

The installed QA store's historical initial run recorded 17/17 and zero findings. Its current Firestore state has 18 products and one finding. Shopify Admin showed 18/18 and one exact barcode finding before and after reload. This checks persistence on the existing release only.

## English screencast · about 80 seconds

Use an isolated store with a known test match. Record every onboarding screen. Label any time cut and use the actual totals and case number.

| Time | Picture | Narration |
| --- | --- | --- |
| 0–15s | Select the development store, show permissions, click Install and open ZeroRecall. | “I’m installing ZeroRecall in a Shopify test store. It reads product details to check the catalog. It leaves my listings unchanged.” |
| 15–30s | Show the complete first-run flow and automatic import, then progress. | “The first scan starts automatically. First, ZeroRecall imports the products. Then it checks them against alerts from the European Commission’s Safety Gate system.” |
| 30–45s | Show completion, checked count and Potential matches. | “The scan has finished. Here’s the number checked and here are the products that need review. I’ll open this test product.” |
| 45–65s | Open the finding and follow its case link to the official EU page. Show the domain, reference, photo, identifiers, risk and measures. | “This is the original Safety Gate alert. ZeroRecall imports official alerts from the Commission’s weekly feed. It compares identifiers, descriptions and available images with Shopify products. Here the barcodes match.” |
| 65–80s | Compare the Shopify variant with the notice, then reopen Overview. | “I still need to check the model and affected batch before deciding whether the notice applies. When I reopen ZeroRecall, the result is still here.” |

Before recording, verify a fresh install with a long description on an isolated worker, compare findings to the fixtures and reopen the app. After publication approval, test the final URL signed out, including playback and seeking. The prior walkthrough returned HTTP 404 on 30 December. No replacement URL was supplied.
