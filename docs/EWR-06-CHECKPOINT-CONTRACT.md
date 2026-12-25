# EWR-06 — Authored checkpoint persistence: proposed contract

**Status:** proposed for joint AMBA/GM review; not approved for implementation or deployment. Phase B production acceptance is a prerequisite. No Phase C authorization is implied.

## 1. Current baseline (2026-12-01)

- GM main `34ce62f5fd5c3f36cf2cd7379b4d511dcd620962` includes EWR-05 (#22); the integrated viewer preserves canonical encounter check IDs and existing accepted outcomes.
- AMBA main `1e7302475134593eae29ba344f2986c89f428169` contains the runtime event foundation and party migrations. The authoring health connector returned healthy and the MCP build reports this SHA with trackedDirty=true. This is not evidence that the API runtime routes, migrations or GM process configuration are deployed or correct.
- Direct HTTPS probes of the GM status endpoint and AMBA health endpoint failed DNS resolution in the review environment. Production service status is unknown, not an asserted outage.
- [MVP.md](./MVP.md) Phase B remains authoritative. Four boxes remain open: deployed runtime/migration; GM effective configuration; paired authenticated smoke; legacy SQLite inventory and retirement/no dual-write. No production write, restart or cutover was attempted.

## 2. Contract boundary

The existing AMBA [gmRuntimeContract.ts](https://github.com/edmund-landgraf/AdventureMakerByAct/blob/1e7302475134593eae29ba344f2986c89f428169/src/shared/gmRuntimeContract.ts) defines a strict PF2e degree catalog and record input. The existing signed command service, PostgreSQL campaign ledger and pinned session catalog are authoritative. See the [runtime event foundation](https://github.com/edmund-landgraf/AdventureMakerByAct/blob/1e7302475134593eae29ba344f2986c89f428169/docs/gm-runtime-event-foundation.md).

Do not treat HTML checkboxes, markdown headings, prose, inferred character actions or existing challenge titles as persistent checkpoint definitions. Do not reuse a PF2e degree to mean a boolean decision. Keep existing challenge IDs, outcomes, commands and history untouched. Propose a separately versioned, discriminated author-defined checkpoint catalog and accepted-event projection; exact wire names, migration and grant version require AMBA contract approval.

### Proposed definition (illustrative, not an agreed schema)

| Field | Purpose |
| --- | --- |
| definitionId | Stable authored identity, distinct from a generated display label |
| sourceId | Canonical published owner/location; not a shortcut or embedded-copy ID |
| kind | decision or checklistItem for EWR-06 |
| title | Authored GM-visible label |
| options | Stable option IDs with authored labels and optional canonical result text |
| scope | Campaign or session; initially party-scoped only |
| cardinality | One effective answer per scope and definition; no repeatable counters in first slice |
| dispositions | Explicit author-permitted skipped/notApplicable choices, not implicit false |

Publication binds these definitions to the exact authorized module and revision. Reject duplicate IDs within the catalog, invalid owners, option collisions, invalid kinds and unsupported versions; never guess missing definitions. A legacy snapshot with no new catalog is consult-only for these controls, and existing degree recording remains available. No live authoring lookup to fill gaps in a pinned snapshot.

### Proposed accepted event and projection

Record an explicit GM choice for a published definition, with campaign ID, expected campaign version, active session ID, canonical source/definition ID, option ID and mutation UUID. The server validates the pinned definition, applicability, scope, ownership, version, and permitted option. Resolve label/text on the server; reject arbitrary client-authored outcome prose. First slice is party-scoped, and actor/PC attribution is unchanged for the existing PF2e outcomes.

Use the existing append-only PostgreSQL event/receipt authority with a reviewed additive schema and discriminated projection. Do not silently overload the four-degree enum or reinterpret existing outcome records. Retain original revision, authored option label/text and event provenance. A correction creates an audited superseding event; a removal creates a tombstone. Propose allowing both after session end, consistent with the existing PF2e ledger. Target the original event's session and current effective version; never rewrite a different session's evidence. New records still require an active session. An exact replay returns the current authoritative projection without another event; a conflicting replay or stale version is rejected atomically.

For review, the proposed identity is (publication revision, canonical source ID, definition ID), with the session ID added for session scope. Campaign-scoped choices carry between sessions of the same revision. Do not carry choices into a different revision without a reviewed compatibility mapping. A removed choice becomes unrecorded while its audit evidence remains. A later explicit record may create a new choice.\n\nEffective state is derived from accepted events, not from a second authoritative mutable checkbox store. A campaign-scoped choice remains visible next session; a session-scoped choice resets to unrecorded in the next session, retaining previous history. One current accepted choice per (campaign, scope instance, definition), enforced transactionally. Changes to an answered item require explicit correction rather than an implicit second selection; the UI may show prior choices for audit. Unrecorded, explicit negative, skipped and not applicable remain distinct. No automatic consequences, progress advancement or generated player sharing.

### Proposed GM interaction

Only expose controls when the server advertises the supported contract and a matching canonical definition exists in the authorized pinned publication. Show explicit authored choices, current effective state, session provenance and correction/removal actions. Disable new recording without an active session or while busy. Failed writes leave the displayed accepted state intact and explain the error. Consultation, collapse/expand and navigation never persist a choice. Preserve focus and narrative DOM after successful updates, as EWR-05 does. No production browser/SQLite fallback, dual write, local campaign fact cache or new database.

## 3. Freshwater Hollow pilot (after approval)

Use authored records, not generated mechanics. The following are examples for review, not new adventure definitions or stable production IDs.

| Candidate | Proposed treatment |
| --- | --- |
| Terms of passage | Independent decision: accept / decline, with separate unrecorded state |
| Frostfire stones | Independent decision: accept / decline; no inventory grants or quantity tracking in EWR-06 |
| Deliberate fire violation | Defer to EWR-07; not inferred from agreeing to terms |
| Essential water clue and cache | Defer to EWR-07 as independent definitions; never bind the essential clue to the optional cache |
| Spoken route / suspicion | Existing canonical challenge degrees remain unchanged; approach-specific recording requires a separate approved extension |

Use an isolated fixture or disposable adventure copy. Do not alter The Lost Mansions authoring data or its publication during contract development.

### Executable review examples\n\n[Reference model](../design/ewr-06/reference-model.mjs) and [examples](../design/ewr-06/check.mjs) exercise proposed scope, replay, correction, tombstones, dispositions and revision isolation. Run `node --test design/ewr-06/check.mjs`. These are illustrative in-memory examples only. They do not implement authorization, database transactions, production wire schemas or UI. The existing AMBA PF2e contract remains authoritative until both projects approve an additive contract.\n\n## 4. Implementation sequence after gates

1. Jointly approve exact publication version, scope/cardinality, correction rules, canonical identity, legacy compatibility and migration plan. Review AMBA publication and signed grant contracts together.
2. AMBA PR: validate definitions at authoring/publication, pin catalog at the server boundary, implement authenticated versioned commands, additive persistence and deterministic event projection. Test actual PostgreSQL transactions, including replay/concurrency, account isolation, stale revisions and legacy rows.
3. GM PR: consume versioned catalog/projection; add explicit checkpoint/checklist controls and history with no local alternate authority. Test read-only fallback, selection, failure recovery and focus.
4. Run paired local test against disposable database and two legitimate test accounts, with no GitHub Actions. Review both PRs separately; coordinate deployment only after Phase B acceptance and migration approval.
5. Only after successful acceptance, consider EWR-07; no EWR-08 or Phase C implementation in this package.

## 5. Acceptance matrix

| ID | Test |
| --- | --- |
| CP-01 | Legacy degree-only snapshot and existing saved campaign work unchanged. |
| CP-02 | Missing, malformed or unsupported catalog is read-only for new controls. |
| CP-03 | Canonical owner, exact revision, stable definition and allowed option validated; shortcut/forged/mismatched references rejected. |
| CP-04 | No session, stale version, other owner, revoked module access and invalid grant denied; no writes. |
| CP-05 | Explicit accept, decline, skipped and notApplicable remain distinct from never recorded. |
| CP-06 | Exact retry has no duplicate event; conflicting same mutation ID and concurrent stale commands fail; at most one effective choice. |
| CP-07 | Explicit correction retains original evidence and canonical labels; tombstone removes effective choice but not audit history. |
| CP-08 | Campaign and session scopes behave correctly after end/start, reload and GM restart; old session history unchanged. |
| CP-09 | Republication cannot change pinned definition semantics or old accepted text; no automatic migration. |
| CP-10 | GM consults/navigates without writes; rejected mutation leaves effective choice unchanged; success retains context/focus. |
| CP-11 | No player leakage, no client-supplied result text, no automatic progression, inventory, XP or narration. |
| CP-12 | PostgreSQL-only production path and SQLite non-use independently verified; rollback/migration plan reviewed. |

## 6. Production gate evidence required

Use the existing five-step [Phase B cutover procedure](./MVP.md#production-acceptance--cutover-gate), not a replacement or new cutover command. Record effective AMBA and GM deployment revisions, actual migrations, sanitized process configuration/status, legacy SQLite inventory and backup disposition, paired account isolation/replay/conflict evidence and restart durability. If legacy history exists, stop before changing backend and obtain reviewed migration approval. A healthy MCP response or a local mock cannot satisfy the gate. Do not disclose secrets or run production test writes against a live campaign.

**Decision requested:** approve or revise the proposed contract after verifying Phase B. This document is a readiness deliverable only.
