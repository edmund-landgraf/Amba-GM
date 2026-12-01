# Server-backed campaign persistence

## PostgreSQL ledger mode (opt-in)

Companion [AMBA PR #197](https://github.com/edmund-landgraf/AdventureMakerByAct/pull/197) adds the authoritative PostgreSQL event ledger. The browser keeps the existing #196 authorize URL, operation request, and GM response projection. In PostgreSQL mode the GM HTTP server is only a stateless proxy; it never opens or writes SQLite. AMBA issues a purpose-bound grant that the old SQLite verifier refuses, and verifies the grant and current ownership again before committing the operation. No fallback to SQLite on failure.

**Cutover gate:** Do not enable this mode on an installation containing existing SQLite campaign history until a reviewed migration/export/restore procedure is available and validated. Existing data is not automatically imported, deleted, or visible from PostgreSQL. Stop writes and back up the old SQLite database (including WAL-consistent state), drain old grants (60 seconds), then coordinate both deployments. Set `AMBA_GM_RUNTIME_BACKEND=postgres` on both services; on GM server set `AMBA_GM_API_BASE=https://amba.unwhelm.online/api/v1` (trusted exact API URL), and `AMBA_GM_RUNTIME_ORIGIN` to the exact GM origin. Keep `AMBA_GM_RUNTIME_SECRET` configured on AMBA; the stateless GM proxy does not need a copy. Keep the old database offline and intact. A mixed configuration fails closed, not over to a second writable store. Rollback requires reconciling all committed PostgreSQL history first. No dual writes or automatic rollback.

The VPS updater refuses PostgreSQL configuration when any `campaigns.sqlite`, `-wal`, `-shm`, or `-journal` artifact is found in the previous GM `.env` data directory, explicit data directory, default `$HOME/amba-gm-data`, or GM checkout `.data`. It does not open SQLite or decide whether a database is empty. A first switch (including a fresh `.env`) additionally requires `AMBA_GM_LEGACY_INVENTORY_VERIFIED=yes` after checking the actual running service environment and working directory, stopping legacy writes and draining grants. If the service uses a different working directory, supply `AMBA_GM_LEGACY_CWD` as an absolute path and its effective `AMBA_GM_DATA_DIR`. This acknowledgement never overrides a detected file. Do not relocate existing campaign history just to bypass the guard; a reviewed migration is still required. The updater leaves the existing `.env` intact on refusal. It cannot discover arbitrary historical paths or prove that the service is stopped; operator verification remains mandatory.

Verify paired authenticated deployments on a disposable module, including save/reload, PC attribution, conflict/replay, correction/removal, republish, and another account. Existing SQLite configuration below remains the default pending migration acceptance.

## Legacy SQLite mode

AMBA remains the authoring authority; the GM application owns a separate SQLite database. No authoring rows are written by this runtime. This changes the server requirement to Node 22.13+.

## Deployment

Deploy the companion AMBA authorization PR first. Configure the same randomly generated 32-byte hex secret in the AMBA API and GM server as AMBA_GM_RUNTIME_SECRET, and the exact GM app origin (`https://amba-gm.unwhelm.online`, no trailing slash) as `AMBA_GM_RUNTIME_ORIGIN`. Never place the secret in public/config.js, source control, or browser storage. Configure AMBA_GM_DATA_DIR on the GM server only, outside the public web root, on a persistent private local disk writable only by the service account. Use a single logical database, not ephemeral container storage or per-replica disks. Run npm start behind HTTPS reverse proxy, forwarding /api/gm/ to the GM process on localhost. Keep the existing credentialed AMBA CORS origin configuration. Rotate the dedicated secret on both services together. Configure proxy request limits and rate limiting. Back up SQLite consistently (online backup or stopped server; don't copy just the main file while WAL writes are active).

The server uses Node's built-in SQLite, WAL, synchronous FULL, BEGIN IMMEDIATE and an optimistic campaign version. Collection rows are isolated by AMBA user and module; each campaign remains pinned to its original publication revision. Multiple browser profiles signed into the same authorized AMBA account can resume the same campaign. Storage errors fail closed; there is no hidden local fallback. No clustering, external database adapter or automatic revision migration in this slice.

## Authorization contract

For each list/create/change, the browser requests POST /api/v1/modules/:moduleId/syndication/gm-runtime-authorize from AMBA with its existing session cookie and expected account ID. Existing module-edit authorization is reused; bearer/MCP credentials and unexpected origins are refused. AMBA validates the request against its full publication, validates its revision for mutations, and derives check result and PC identity from the published source. AMBA returns a dedicated signed operation grant (HMAC SHA-256, 60-second expiry, bound to owner, module, audience and command). It is sent only in the JSON body of POST /api/gm/campaigns/execute, over HTTPS in deployment. It is not an AMBA API credential. The runtime verifies signature and expiry and accepts only the signed operation. Client-supplied identity, narrative, timestamp and full campaign replacement are not accepted. Each operation obtains a fresh grant; a previously issued grant can remain valid until its short expiry even after sign-out. A replayed mutation is rejected by campaign identity or version, except harmless no-op position writes. The GM server has its own private storage; no database or session cookie sharing. A deployment uses one trusted AMBA issuer/key; do not reuse the key across environments.

## Existing local data

At the production GM hostname (`amba-gm.unwhelm.online`), Manage campaigns requires a successful `/api/gm/status` response of `postgres`. A SQLite, `none`, unknown, malformed, or unavailable status blocks saved-campaign access rather than creating writable browser history. This is a client-side guard in addition to the server's backend and signed-grant enforcement; it does not itself prove AMBA database availability. Non-production development retains its explicit `none` (browser-only) and SQLite modes; a failed status never enables a writable fallback. Browse adventure remains an explicitly temporary, in-memory preview. Deploy the production build only after the legacy cutover gate is satisfied; this guard will not allow legacy SQLite campaign access through the production UI.

Browser-only campaigns are not automatically uploaded or discarded. The selector offers a private JSON export of existing IndexedDB campaigns. The earlier tab-only records are separately exportable. Explicit server import, backup restore UI, revision migration and offline synchronization remain future work. Existing campaigns from a replaced publication remain exportable but cannot be opened with a different revision. Do not clear browser data until exported. No silent migration or inferred outcomes.

## Verification

Run all verification locally with `node tools/local-ci.mjs` from the checkout (Node 22.13+, locally installed Playwright and Chromium). To use an installed Chromium executable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. An explicit `--skip-browser` reports partial completion only. No GitHub Actions runs or reruns are authorized; never substitute hosted CI for unavailable local tooling. The process regression uses disposable local SQLite and a mocked upstream to verify real GM restart and proxy failure behavior, not actual AMBA PostgreSQL acceptance.

Node unit/integration tests exercise grant tampering/expiry, HTTP authorization, SQLite reopen and replay/version/account/module isolation. Chromium smoke uses a mock AMBA authorization endpoint but the real GM HTTP server and SQLite database; it restarts the server, opens a fresh browser profile, resumes history, checks another account and concurrent commands. The companion AMBA CI verifies canonicalization from the real published challenge extractor and API typecheck. A paired live deployment smoke test, review of auth origin/config, backup restore and private data access is still required before production rollout.

## Phase B read-only evidence collection

On the Linux VPS, identify the actual GM and AMBA API Node process IDs (not PM2's daemon or an npm wrapper) and checkout directories. Run the collector as the authorized service account, with sufficient permission to inspect both processes:

```sh
node tools/phase-b-evidence.mjs GM_PID /absolute/Amba-GM AMBA_PID /absolute/AdventureMakerByAct
```

Replace all four arguments with verified values. This only reads launch environment, current .env files, known SQLite file metadata and open descriptor names, and GETs the public GM persistence status. It emits known configuration indicators rather than secret values or raw environment/HTTP contents. A process launched before .env edits may have different effective settings; /proc/environ alone cannot prove live configuration. Missing permissions or process identity changes block collection. Unknown paths, historical stores, process identity, actual deployed revisions, migrations, and authenticated campaign tests require independent checks. The inventory is not exhaustive; never remove or relocate files to obtain a clean report. Exit 2 means evidence collected, not acceptance; exit 1 means incomplete collection. Follow the full MVP.md Phase B cutover procedure before any configuration change or production restart.

Local isolated fixture regression: `node --test tests/phase-b-evidence.test.mjs`. No production account or write is used.
