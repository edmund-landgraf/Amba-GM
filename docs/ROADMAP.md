# Initial roadmap

This is a starting sequence, not a complete specification. Confirm each contract against current AMBA publishing behavior before implementation.

**MVP scope:** see [`MVP.md`](./MVP.md).

## M0 — Repository foundation

- [x] Establish this separate repository and document the product boundary.
- [x] Select the web stack and deployment model based on AMBA's current published-data API.
- [x] Define local development and configuration conventions.
- [x] Add a minimal app shell and quality checks.

## M1 — Read-only GM run surface

- [x] Authenticate the GM and list snapshots they can access.
- [x] Open a selected snapshot without writing to AMBA authoring data.
- [x] Provide stable navigation, readable narrative, and contextual artifacts/references.
- [x] Support physical play with button-only roller and degree selection when no provider is connected.

## M2 — Campaign-specific button records and outcomes

- [x] Define campaign/game identity and isolated runtime storage.
- [x] Add author-defined, button-only event controls linked to stable source nodes; no freeform notes in the live runtime.
- [ ] Accept a provider-sourced check result with a click on its authored degree pill; use provider roller identity when available, otherwise button-select a PC or default to Party.
- [x] Support correction and removal; skip and not-applicable are distinct from unrecorded (no defer).
- [x] Show saved state immediately and derive summaries from canonical records.

## M3 — Publishing contract and safety

- [x] Specify snapshot identity, revision, stable source IDs, and asset URL behavior with AMBA.
- [ ] Validate access control and private GM content handling (paired prod review).
- [ ] Define behavior when a published revision changes or removes an event/option with existing play history.
- [ ] Preserve campaign history across revisions without silently rewriting records.

## M4 — Optional integrations

- [ ] Define a minimal provider result contract for roller, active check, degree, and deduplication metadata.
- [ ] Start with Wanderer's Guide dice-log attribution, then inspect Foundry/PF2e roll events and actor identity.
- [ ] Keep the current AMBA encounter as roll context; do not require manual UUIDs in VTT journals.
- [ ] Use provider logs to prefill/attribute a result, but store only the GM-accepted narrative fact, not raw dice transcripts.
- [ ] Handle duplicate results, secret rolls, wrong campaign/world, retries, and corrections.
- [ ] Keep combat transcript support explicitly separate unless scope is revisited.

## M5 — Player sharing (later decision)

- [ ] Decide whether a player experience is needed after GM workflow validation.
- [ ] Define a safe player projection and explicit reveal controls.
- [ ] Keep player access optional and separate from GM outcome records and private campaign records.

## Encounter workspace refactor

Design: [ENCOUNTER-WORKSPACE.md](./ENCOUNTER-WORKSPACE.md). Reference encounter and acceptance matrix: [ENCOUNTER-WORKSPACE-ACCEPTANCE.md](./ENCOUNTER-WORKSPACE-ACCEPTANCE.md).

This workstream refines M1/M2 without replacing the MVP checklist. Phase B production acceptance remains governed by MVP.md; new persistent recording semantics and storyline/clue work require separate approval after that gate. Checked items indicate merged implementation with local regression evidence, not production acceptance.

- [x] EWR-01 (P0): Decompose the encounter workspace and characterize existing behavior.
- [x] EWR-02 (P0): Collapsible narrative sections and full narrative fallback.
- [x] EWR-03 (P0): Passage-level read-aloud presentation and privacy regressions.
- [x] EWR-04 (P1): Contextual NPCs and prepared dialogue.
- [x] EWR-05 (P1): Integrated challenge view, preserving canonical check identities. Approach-specific recording still needs a coordinated contract.
- [ ] EWR-06 (P2): Persistent author-defined checkpoints and checklists, after Phase B acceptance and contract approval. See [proposed contract and gate](./EWR-06-CHECKPOINT-CONTRACT.md).
- [ ] EWR-07 (P2): Structured clues, rewards and restrictions; no automatic game decisions.
- [ ] EWR-08 (P3): Campaign-wide state and storyline projection, Phase C or later.

Validate locally against Freshwater Hollow, a combat-heavy encounter, a complex mechanical challenge and legacy snapshots. Use `node tools/local-ci.mjs`; GitHub Actions is not authorized.

## Considered: play-materials board (CampaignARKS reference)

Reviewed 2026-12-01 from CampaignARKS screens (home, Play Materials kanban). This is a prep and authoring surface: documents move through Proposed, Idea, Ready, and Used, grouped by Scene Outline, Encounter, and Secrets & Hooks, with arc filters and a quick-create palette (NPC, location, encounter, session, and so on).

**Do not port that board into Amba-GM.** It would add a second authoring store, freeform titles, and text documents. Those belong in AMBA. The live runtime stays button-only and read-only against the published snapshot ([PRODUCT.md](./PRODUCT.md)).

**Useful signal to keep in mind for later workspace work:**

- Ready versus used is the only status pair that maps onto the table. Unrecorded, recorded, skipped, and not applicable already cover that. A separate Proposed/Idea column does not.
- Grouping by material kind (scene, encounter, secret) is already the adventure tree plus contextual artifacts. A kanban would duplicate navigation.
- “Next / last session” and a count of ready-to-run items are session chrome, not a new document type. If a later pass shows the next authored beat, derive it from the tree and existing session position.
- Secrets stay GM-only. A board that lists them beside ready encounters is easy to overshare; any player projection remains a separate decision (M5).

No roadmap box changes from this review. EWR-07 and EWR-08 still require contract approval after Phase B.

## Coloring in the live runtime

Reviewed 2026-12-01. The authoring tool can stay quiet; the GM is scanning a page while the table waits. Color is part of the first read, not a later theme.

Published references already carry a kind. Use it: NPCs, PCs, places, side quests, and artifacts each keep a stable hue in narrative and reference lists. Read-aloud stays green. GM-only and secret text stays purple. Clues, treasure, and warnings keep their own bars.

Navigation and artifact controls are pills. Act, scene, subscene, and encounter use different fills. Map, creature, hazard, table, checklist, reward, and handout pills do too. The open pill stays the solid green selected state. The palette is small and fixed to published type keys. Color marks what is already in the snapshot. It does not add notes, inferred tags, or a second authoring pass.
