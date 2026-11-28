# Local Leadgen Scanning with the Shared Vector Snapshot

Other agents and operators can run public-store leadgen scans locally against the EU Safety Gate database with **near-zero Firestore kNN costs** by using the shared GCS binary vector snapshot (`coveragePolicyVersion: 2`) and the local disk cache.

## Prerequisites

1. **Node.js `v22.23.4`** (matches Firebase Functions & `.nvmrc`):
   ```bash
   export PATH="/Users/radoone/.nvm/versions/node/v22.23.4/bin:$PATH"
   ```
2. **Google Cloud Application Default Credentials** with read/write access to project `rapex-99a2c` (Firestore + GCS bucket `gs://rapex-99a2c-vector-snapshots`):
   ```bash
   gcloud auth application-default login
   ```
3. **API key config** in `firebase/functions/.env.local` (loaded automatically by `firebase/functions/src/firebase-admin.ts`):
   - `GOOGLE_API_KEY` (only if falling back to Google AI API; embeddings and matcher analysis use Vertex AI in `rapex-99a2c` via `us-central1` by default).

## Quick local scan (up to 10,000 products, single process)

From `firebase/functions/`:

```bash
export PATH="/Users/radoone/.nvm/versions/node/v22.23.4/bin:$PATH"
cd firebase/functions

# Standard scan (saves cached product vectors/coverage and updates rapex_leads/<domain>)
npm run scan -- <domain> [maxProducts] [similarityThreshold]

# Read-only lead evaluation (skips overwriting rapex_leads/<domain> summary document;
# product embeddings/coverage cache under rapex_leads/<domain>/products are still reused/saved)
npm run scan -- example-shop.sk 250 80 --no-persist
```

- Defaults: `maxProducts = 250`, `similarityThreshold = 80`.
- `npm run scan` executes `src/scripts/trigger-store-scan.ts` directly in-process (`fetchStoreCatalog` + `extractContactEmail` + `scanPublicCatalogProducts`), so it does not require `SAFETY_GATE_API_KEY` and shares the exact same `retrieveAlertsWithRag` + `checkProductAgainstAlerts` pipeline as production merchant checks.
- Note on `--no-persist`: passing `--no-persist` sets `persistLead = false` on `scanPublicCatalogProducts`, which skips writing the top-level `rapex_leads/{domain}` lead summary doc, though per-product cached vectors and `safetyCoverage` under `rapex_leads/{domain}/products` are still read and updated.

## Large catalogs / HTTP 429 storefronts (resumable paged scan)

For large stores (1,000+ products) or storefronts where Node/axios `fetchStoreCatalog` receives HTTP `429`:

1. Compile `firebase/functions`:
   ```bash
   cd firebase/functions && npm run build
   ```
2. Fetch pages via `curl --http2` (respecting `Retry-After`), save per-page progress, and call `scanPublicCatalogProducts(domain, pageItems, 80, false)` from `firebase/functions/lib/public-store-scanner.js` in 100-product chunks (see the resumable worker pattern in `outputs/public-store-refresh-2026-11-03/zr-run-public-store-paged.mjs`).
3. Before starting any batch leadgen refresh, always check Firestore `rapex_meta/owner_public_scan_exclusions` (`domains` array) and skip excluded domains.

## How the shared vector snapshot & local disk cache work

Implemented in `firebase/functions/src/safety-gate-vector-snapshot.ts` and wired into `retrieveAlertsFromCachedVectors`, `retrieveAlertsWithRag`, and `retrieveAlertsForVector` in `firebase/functions/src/safety-gate-checker-retrieval.ts`:

- **Authoritative pointer:** Firestore `rapex_meta/vector_snapshot` (requires `version: 1` and `coveragePolicyVersion: 2`).
- **Bucket:** `gs://rapex-99a2c-vector-snapshots` (override via `SAFETY_GATE_VECTOR_SNAPSHOT_BUCKET`).
- **Local disk cache:** On local processes (`!K_SERVICE && !FUNCTION_TARGET`), binary `.sgvs` files downloaded from GCS are atomically cached under:
  ```text
  ~/.cache/zerorecall-vectors/<snapshotId>-text.sgvs
  ~/.cache/zerorecall-vectors/<snapshotId>-image.sgvs
  ```
  Override location via `SAFETY_GATE_VECTOR_CACHE_DIR`. Every cache read verifies the full SHA-256 digest against the Firestore manifest before decoding, so subsequent local scans reuse the disk files with **0 GCS downloads**.
- **Exact parity guarantee (Policy 2):**
  1. Stage 1 scans all quantized `Int8` vectors using a provable Cauchy–Schwarz / `||q||_1` lower bound: `approxDistance - (scale / 2 * ||q||_1 + 64 * EPS * dims)`.
  2. `rapex_changes` journal entries newer than `manifest.coveredThrough` (up to `MAX_DELTA_OVERLAY_CHANGES = 250`) supersede matching base rows and evaluate live Float64 vectors in-memory.
  3. Stage 2 hydrates candidate documents in batches via `db.getAll(...)` and computes exact `Float64` cosine distances, stopping as soon as remaining `lowerBound`s exceed `min(maxDistance, kthExactDistance)`.
  4. Before returning, it verifies `rapex_changes` has no newer entry after `overlay.readTime`.
- **Automatic fail-safe fallback:** If the manifest is missing/older policy, `> 250` un-patched `rapex_changes` exist, `> 256` exact hydration reads are needed (`MAX_EXACT_HYDRATION_ROWS`), or sources change mid-search, `searchSafetyGateSnapshot` returns `null` and the caller falls back transparently to Firestore `findNearest`.
- **Manual full rebuild / escape hatch:**
  - Rebuild and publish a fresh policy-2 snapshot from existing Firestore vectors (0 embedding API calls):
    ```bash
    cd firebase/functions && npm run snapshot:build
    ```
  - Force Firestore kNN instead of the snapshot: set `SAFETY_GATE_DISABLE_VECTOR_SNAPSHOT=1`.

## Honest cost expectations

Running locally with a warmed `~/.cache/zerorecall-vectors/` cache avoids **Firestore vector-index kNN scans** (`findNearest`) and repeated GCS downloads on covered snapshots, **except** when a fallback condition triggers.

It is **not** literally `$0` end-to-end when scanning previously unseen products:
- **Embeddings (Vertex AI):** Uncached products still generate `gemini-embedding-001` (text, batched) and `multimodalembedding@001` (primary image) embeddings, which are cached in `rapex_leads/{domain}/products` for 90 days.
- **LLM matching (Vertex AI Gemini):** Products with shortlisted text, image, or GTIN candidates invoke Gemini analysis (`checkProductAgainstAlerts`). Products with zero shortlisted candidates skip LLM calls.
- **Small Firestore reads/writes:** Manifest reads (5-minute in-process TTL), `rapex_changes` journal probes, Stage-2 `getAll` exact-vector hydrations, plus `rapex_leads` product cache reads/writes.

## Operational guardrails

- **Do not** trigger cloud HTTP endpoints or send prospect/merchant emails unless explicitly authorized by the owner.
- **Do not** delete Firestore fallback vector indexes (`CICAgJim14AK`, `CICAgNjamYQJ`).
- Keep local processes single-threaded/sequential across stores (`KNN_CONCURRENCY` is already bounded inside `scanPublicCatalogProducts`).
