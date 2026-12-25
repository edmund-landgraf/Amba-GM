# Play Now GM — MVP

**Goal:** A GM can sign in with AMBA, open a **full published** adventure, run a session from the syndication tree, and **persist button-recorded outcomes** to a durable campaign ledger — without touching authoring data.

**Architecture for MVP (your direction):**

| Layer | Responsibility |
| --- | --- |
| **AMBA** | Auth, module list, `GET …/syndication/gm` (read-only snapshot), signed authorize |
| **Campaign ledger** | Sessions, position, outcomes — **PostgreSQL on AMBA** in production (`AMBA_GM_RUNTIME_BACKEND=postgres`, GM server proxies) |
| **Amba-GM UI** | Static/Node host for GM SPA; no local adventure DB; syndication stays in browser memory |

Syndication is **not** materialized into SQLite tables. SQLite on the GM host is only a **dev/default** campaign blob store until Postgres mode is enabled everywhere.

Reference UX: [`play-now-mockups.html`](./play-now-mockups.html) screens **01–04**. Screen **05** (locations, storylines/clues) is **post-MVP**.

---

## MVP acceptance (demo script)

1. Connect with existing AMBA session (credentialed CORS to GM origin).
2. Pick an **owned, published** module with full syndication.
3. **Start a new game** → select AMBA pregens → **resume** same campaign later (another browser tab OK after refresh).
4. Navigate story tree; **Run** tab shows published content; **Campaign** / **History** show recorded state.
5. Start session → record at least one PF2e challenge degree → correct or remove → end session; reload and confirm history.
6. Campaign data survives GM server restart (Postgres in prod; SQLite acceptable for local dev only).

**Out of scope for MVP:** WGUI/Foundry roll feed, Foundry-first navigation, freeform notes, player mode, automated combat and offline play.

### AMBA-first MVP boundary

The GM stays in AMBA GM. Attach to a fully syndicated adventure and navigate Act → Scene → Subscene → Encounter. Selecting a container loads its published narrative and contextual assets. Maps and pins are optional references. Published module content remains read-only.

The campaign owns its writable play records, including sessions, position, selected party and GM-confirmed outcomes. The authoritative production tables live in AMBA PostgreSQL. The MVP also needs authored, non-PF2e choices and their delivery text where an adventure defines them. Their additive contract and end-to-end persistence remain open. The GM needs writable campaign-owned character and combat state, separate from the read-only published definitions. The initial combat workflow loads the selected encounter's published assets and allows the GM to manage its campaign-specific participants and decisions. The exact runtime fields and persistence contract remain to be implemented. Foundry-first navigation and automated rules resolution are deferred.

Acceptance includes opening a published encounter with its creatures, hazards and NPC references, recording an authored choice, resuming in a fresh browser, correcting the record and confirming account isolation without modifying the module.

---

## Status (this repo)

| Area | State |
| --- | --- |
| AMBA connect + module list | Done (published modules for Play Now) |
| Full GM syndication + tree workspace | Done |
| Party pregen checkboxes (screen 02) | Done — `setParty` stores `partyPcIds` on the campaign; resume reuses it |
| Run / Campaign / History tabs | Done (Campaign view is MVP-simple, not full location model) |
| Outcome record / correct / remove | Done |
| Signed authorize + execute | Done (SQLite + postgres proxy) |
| Postgres ledger on AMBA | Requires paired deploy + `AMBA_GM_RUNTIME_BACKEND=postgres` |
| Storylines & clues | Blocked on AMBA authoring export |

---

## Work sequence

### Phase A — Freeze MVP (this repo)

- [x] Document MVP scope (this file).
- [x] Module picker: published modules only (Play Now boundary).
- [x] Persist `partyPcIds` via `setParty` (AMBA authorize + SQLite JSON + Postgres `partyPcIds`).
- [x] Match mock copy: primary **Resume campaign** / **Start a new game** actions.
- [x] Update [`ROADMAP.md`](./ROADMAP.md) checkboxes against reality.
- [x] Visual run surface: published-module cards, auto-connect, full-width workspace, tabs on every view.
- [x] Encounter run panel: authored degree text, recorded result, tree search.
- [x] Skip / not applicable as distinct recorded states (not the same as “never clicked”).
- [x] When GM server persistence is off, **Manage campaigns** uses IndexedDB so resume works after refresh.
- [x] Party setup shows WGUI/Foundry as future sources; Campaign tab groups nodes by scene.
- [x] Local dev: loopback `config.js`, **Sign in to AMBA**, and overview note without authoring `unreleasedChanges` warning.

### Phase B — Production ledger (AMBA + VPS)

- [ ] On AMBA: confirm `gm-runtime` + `gm-runtime-authorize` deployed for target module (`partyPcIds` migration applied).
- [x] GM env/docs: postgres is the production backend; `npm run doctor` and `tools/update-vps-env.sh` default to proxy mode.
- [ ] GM VPS: `AMBA_GM_RUNTIME_BACKEND=postgres`, `AMBA_GM_API_BASE`, exact `AMBA_GM_RUNTIME_ORIGIN`.
- [ ] Paired smoke: create campaign → session → outcome → reload → second account denied.
- [ ] No dual-write: disable SQLite campaign path on prod GM host once Postgres verified.

#### Phase B verification record — 2026-11-30 (source/CI only; production blocked)

- AMBA [PR #197](https://github.com/edmund-landgraf/AdventureMakerByAct/pull/197) is merged (merge commit `fced0f0de39411e29ae85e2ec2eff3837abf8611`). Its final-head [PostgreSQL runtime CI](https://github.com/edmund-landgraf/AdventureMakerByAct/actions/runs/45960524523) passed the additive migration rehearsal, contract/database regressions and paired browser test on a disposable database. This predates Phase A's party setup and is not production acceptance.
- The later [party migration](https://github.com/edmund-landgraf/AdventureMakerByAct/blob/main/prisma/migrations/20261128140000_gm_runtime_party/migration.sql) exists on AMBA main; deployment and application on production have not been verified. The AMBA health connector reports healthy, but does not attest to the runtime routes, migration, signing secret or backend.
- GM source at `4faf21f7e51fdbdc4ddd82d8087126b3127c017f` selects the PostgreSQL proxy without opening the SQLite repository, has no upstream-failure fallback, and exposes `GET /api/gm/status` with the selected persistence mode. The checked-in public config contains only app/API URLs. The [latest GM CI at review](https://github.com/edmund-landgraf/Amba-GM/actions/runs/46177459176) passed unit and syntax checks but failed browser smoke at the hidden/disabled Connect to AMBA button after the auto-connect change. Refresh the smoke for the current UI before relying on CI.
- Exact replay of a previously accepted signed PostgreSQL command returns the current projection without another write; a different command with a stale campaign version is rejected (409). Verify both properties, including unchanged version/event counts on replay; a requirement for literal rejection of exact replay would need an explicit contract change.
- Production GM status could not be reached from the review environment; no VPS shell, production database inspection, second browser account or service restart was available. Existing SQLite history is **unknown**. No production environment variables, database files, service state or authoring content were changed. The four unverified Phase B boxes remain open.

#### Additional execution evidence — 2026-11-30

- AMBA health connector returned `ok: true` and database `AdventureMakerByAct`. Direct HTTPS probes of production GM status and AMBA runtime were blocked by the execution environment's DNS/network restrictions; this is not evidence of a service outage.
- [GM CI on the documentation commit](https://github.com/edmund-landgraf/Amba-GM/actions/runs/46383446552) ran 28 unit tests (28 passed, 0 failed) and syntax checks successfully; browser smoke failed again at the hidden/disabled Connect to AMBA button.
- Local Node 22.16.0: ran repository-identical (Git blob hashes checked) `tools/update-vps-env.sh`, `tools/doctor.mjs` and PostgreSQL proxy tests in an isolated temporary directory. Env updater produced the intended proxy config without a secret, permissions 0600; doctor passed that configuration and rejected a trailing-slash origin, insecure remote API base and unknown backend. Both PostgreSQL proxy tests passed (trusted endpoint, credential isolation, conflict propagation and upstream failure handling).
- Reproduced the updater safety gap using a disposable SQLite database containing a fixture history row: updater rewrote the disposable environment to PostgreSQL without detecting that history. Database checksum was unchanged. Do not run the updater on production until the legacy-history gate is independently satisfied.
- Local process harness used the exact repository GM server/status/proxy files, with the two unused legacy entry points replaced by fail-on-invocation traps. Two process starts returned `{"persistence":"postgres"}`; unavailable local upstream returned 502, neither legacy entry point ran, no SQLite file descriptors were observed and the fixture database checksum stayed unchanged. This verifies the proxy branch and failure behavior, not a production restart or PostgreSQL campaign durability.
- No production service environment, data, authoring records or Phase C items changed. Production acceptance remains blocked on VPS access, legacy inventory, live migrations, actual process config and authenticated two-account smoke.

#### Local-only acceptance update — 2026-11-30

- GitHub Actions is not authorized: use `node tools/local-ci.mjs` for local syntax, unit/integration and browser testing. The automatic Actions workflow is removed in this PR; no CI run or rerun was requested. An explicit `--skip-browser` produces a partial result, never a full pass.
- Reconstructed the application, server and all existing Node tests locally using repository blob hashes (39 verified source files). All 36 existing tests passed on Node 22.16.0. Two new real GM-process HTTP regressions also passed, for 38/38 total: SQLite fixture restart, selected party IDs, recorded/corrected/removed outcomes, stale/replayed commands, other-account isolation; and PostgreSQL proxy restart, upstream failure (502), no SQLite fixture changes. Upstream was mocked: this is not actual PostgreSQL durability or live AMBA authentication.
- Updated the local browser smoke to use auto-connect, module cards, current campaign and party controls, story search, History tab, roster persistence, removal/reload and second-account write denial. Syntax passed; Chromium 144 launched, but its administrator URL policy blocked loopback navigation before any UI interactions. Browser acceptance is still unverified. Do not change the environment policy or call this a browser pass.
- No production settings, data, services, authoring or Phase C changes. Production Phase B acceptance remains open.

#### Production evidence — 2026-12-01 (inventory only; smoke still open)

Collected on `vps-jxnm` with `node tools/phase-b-evidence.mjs` (exit 2). No env updater, service restart, migration, or campaign write was run in this pass. Nginx for `amba-gm.unwhelm.online` already terminated TLS and proxied `/api/gm/`; `curl -fsS https://amba-gm.unwhelm.online/api/gm/status` returned `{"persistence":"postgres"}`.

- GM PM2 `amba-gm` pid 819447, Node child 819468, cwd `/home/administrator/node-sites/Amba-GM`, checkout `e6488a2` (`main` matches origin; untracked `package-lock.json` only). Launch environment plus `.env` indicate postgres, the expected origin, and the expected API base. The GM process has no signing secret, which matches the stateless proxy. Open-fd scan found no SQLite descriptors. Known data paths held no `campaigns.sqlite` artifact.
- AMBA PM2 `amba-api` pid 1014983, cwd `/home/administrator/node-sites/AdventureMakerByAct`, checkout `dd8b42d3` (`main` matches origin; unrelated untracked help-doc and image files). Launch environment indicates postgres and a configured signing secret. `prisma migrate status` reported 45 migrations, schema up to date. `_prisma_migrations` has finished `20261127080000_gm_runtime_events` and `20261128140000_gm_runtime_party`. `GmRuntimeCampaign.partyPcIds` exists. Production holds 1 GM runtime campaign and 5 `GmRuntime*` tables; row contents were not read.
- Outstanding, so the four unchecked Phase B boxes stay open: a paired two-account smoke on a disposable published module (create, setParty, record, correct, remove, reload, replay, stale 409, second-account denial), a second GM restart that resumes that same campaign, and an explicit statement that no other SQLite copy or backup is still writable. Status and an empty known-path inventory do not by themselves retire SQLite or prove upstream writes.

- Pre-merge review: closed a production browser-storage fallback gap. Production hostname requires an explicit `postgres` status before opening saved campaigns; failed or malformed status fails closed in every environment. The explicit development `none` mode still permits browser storage. Local Node suite now passes 41/41 (including three status-selection regression tests); browser smoke remains blocked by the execution environment. This is a source merge candidate, not authorization to deploy or retire existing SQLite storage.

#### Production acceptance / cutover gate

1. On the VPS, identify the actual AMBA API and GM service processes, deployed commits, working directories and effective configuration (service environment overrides .env). Inspect the legacy GM data directory from both the service environment and its existing .env, including any custom path and `campaigns.sqlite`, `-wal`, `-shm` files. Do not print secrets. **Do not run the env updater or switch either service to PostgreSQL before resolving SQLite history.** The updated updater refuses known SQLite artifacts and requires an explicit legacy inventory acknowledgement on first switch; the doctor validates configuration, not legacy history. If campaign history exists, stop here pending a reviewed migration/export/restore procedure. Before any permitted cutover, stop legacy writes, drain grants for at least 60 seconds, make a WAL-consistent backup and verify it, and retain the old database offline and intact.
2. Confirm the AMBA runtime/event and party migrations in the actual production database (including `20261128140000_gm_runtime_party` and its `partyPcIds` column). Verify both runtime routes with a disposable published module. On AMBA only, configure the dedicated signing secret (64 hex characters, never printed) and `AMBA_GM_RUNTIME_BACKEND=postgres`; use exact `AMBA_GM_RUNTIME_ORIGIN=https://amba-gm.unwhelm.online` and credentialed CORS. Coordinate the two services so no legacy writes remain available. Mixed grant purposes must fail closed.
3. On the eligible GM host, from the actual GM checkout, run `AMBA_GM_LEGACY_INVENTORY_VERIFIED=yes AMBA_GM_RUNTIME_BACKEND=postgres AMBA_GM_API_BASE=https://amba.unwhelm.online/api/v1 AMBA_GM_RUNTIME_ORIGIN=https://amba-gm.unwhelm.online bash tools/update-vps-env.sh` then `npm run doctor`. Check the intended env file paths first. Restart the actual GM service with updated environment, ensure no GM signing secret is needed, confirm effective backend/base/origin and `curl -fsS https://amba-gm.unwhelm.online/api/gm/status` returns `{"persistence":"postgres"}`. Status alone does not prove upstream writes. Check the GM process has no SQLite DB/WAL/SHM open; inspect startup and operation file access where available.
4. Use an existing disposable full-published module with pregens and PF2e degree choices; give two independent test accounts legitimate access to that module so isolation is not merely a module-access denial. Account A: create a campaign, setParty, start a session, record a degree, correct it, remove an accepted record, reload and verify session/history and partyPcIds. Record a fresh accepted outcome if needed to demonstrate persistence of visible history. Test exact replay (no duplicate write), stale conflicting command (409), and account B list plus attempted read/write of A's campaign (denied). Capture sanitized evidence, including PostgreSQL campaign/session/event records and party ids, without exposing tokens or secrets. Do not use production authoring changes or test-login bypasses to manufacture a test account.
5. Restart GM again; resume A's same campaign in a fresh browser session and verify the same ledger state and PostgreSQL records. Confirm no SQLite file access and retain the old store offline; remove legacy writable configuration only after the checks pass. No dual-write, automatic import, automatic rollback, or Phase C work. Record deployed revisions, test module/campaign identifiers, pass/fail evidence and any blockers here before checking the remaining boxes.

### Phase C — Post-MVP (do not block launch)

- [ ] Storyline/clue payloads in GM syndication (AMBA authoring).
- [ ] WGUI attribution ( [`GM-ROLL-RECORDING.md`](./GM-ROLL-RECORDING.md) ).
- [ ] Revision migration policy when publication updates under an in-flight campaign.

---

## Local development

```sh
# Node 22.13+. Copy .env.example → .env (secret optional for visual review).
npm run dev
```

Open **http://127.0.0.1:3010** (not `localhost`, so it matches `AMBA_GM_RUNTIME_ORIGIN` if you add a secret later). Run local AMBA API (`3101`) and UI (`5190`); `config.js` selects those automatically on loopback.

1. **Sign in to AMBA** (same browser), then **Connect to AMBA** → pick a **published** module → **Open GM overview**.
3. **Browse adventure** — one-off tab; outcomes are not saved.
4. **Manage campaigns** — SQLite/Postgres when configured; otherwise **this browser** (IndexedDB, survives refresh).

Point `public/config.js` at your AMBA API. For Postgres proxy dev, set backend vars in `.env` per [`SERVER-PERSISTENCE.md`](./SERVER-PERSISTENCE.md).

```sh
npm test
```

---

## How to execute in Cursor

> Implement **Phase A** item N from `docs/MVP.md`  
> Run **Phase B** paired deploy checklist from `docs/MVP.md`