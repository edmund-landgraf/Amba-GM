# Encounter workspace refactor

**Status:** design reviewed 2026-11-30. EWR-01–05 implementations have merged (PRs #17, #19, #20, #21 and #22); this design does not claim production acceptance or authorize Phase C.

**Reference:** [The Freshwater Hollow](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/c/a3c05a33-0600-437f-957a-bd87fb0c3220?tab=preview), The Lost Mansions of House Vhalek. See [acceptance fixture and test plan](./ENCOUNTER-WORKSPACE-ACCEPTANCE.md).

## 1. Purpose and boundaries

AMBA authors and publishes; Amba-GM operates the adventure. The GM should be able to run a location without repeatedly scrolling a book-length narrative, switching artifact tabs or leaving the active location. The published adventure remains read-only, and campaign-specific facts are recorded only by explicit GM confirmation.

This is an incremental extension of the existing Run / Campaign / History workspace, not a framework migration, VTT, combat engine or new authoring application. Retain the tree, session controls, campaign isolation, authenticated snapshot, map pins, artifact shortcuts, backlinks, media and canonical check identities. Keep the visual design compact, professional and free of duplicate navigation.

[PRODUCT.md](./PRODUCT.md) and [MVP.md](./MVP.md) govern scope. The Phase B production ledger acceptance gate remains open until independently verified. P0 presentation changes can be implemented and tested locally without expanding the ledger, but should not disrupt Phase B acceptance. New authored persistent decisions, clues, rewards and cross-location state require separately approved contract work after the gate. Do not mark existing roadmap or MVP acceptance boxes complete on the strength of this proposal.

## 2. Current implementation and gaps

| Source | Current responsibility | Refactor opportunity |
| --- | --- | --- |
| [play/index.js](../public/src/pages/play/index.js) | Workspace, tabs, tree, session mutations, history, checks, narrative and artifact panes (about 22 KB at review) | Extract view composition, navigation and outcome controls |
| [artifact-viewer.js](../public/src/pages/play/artifact-viewer.js) | Context groups, document selection, reference graph, map pins, random tables (about 13 KB) | Separate index/projection, presentation and document consultation |
| [published-content.js](../public/src/pages/play/published-content.js) | Safe HTML reconstruction, semantic classes, internal references and disabled published checkboxes | Preserve this trust boundary; add non-destructive section projection |
| [media-controls.js](../public/src/pages/play/media-controls.js) | Narration, background artwork, ambient sound | Expose passage-level controls; avoid restarting media on unrelated rerenders |
| [published-adventure.js](../public/src/domain/published-adventure.js) | Read-only tree/page/artifact index and coverage | Add typed encounter projections, not a second adventure database |
| [artifact-context.js](../public/src/domain/artifact-context.js) | Effective artifact types, inherited maps, reference classification | Reuse canonical IDs and promote relevant NPC references |
| [outcomes.js](../public/src/domain/outcomes.js), [campaigns.js](../public/src/domain/campaigns.js) | PF2e degree results, session lifecycle, correction/removal and versioned state | Keep current behavior; extend only with explicit published definitions and server validation |

Current source supports the adventure tree, contextual documents, references/backlinks, inherited map pins, media, and container check recording. Persistent checklist completion and general authored decisions are not implemented in the reviewed renderer. The check panel presents a skill/DC summary and degrees but no explicit approach selection; outcome text for different skills can differ. The challenge artifact and its writable canonical container check are separate surfaces. The workspace rebuilds the page after recording a result; media.enter stops speech even on the same page.

Review evidence is AMBA authoring data and GM main-branch source, not a live browser or a verified publication payload. Confirm the actual published snapshot and contract version before implementing any extractor or asserting feature coverage.

## 3. Workspace design

Maintain the existing three-region desktop layout. On narrower screens, collapse the navigation and reference panel into accessible drawers; keep Run content primary.

```text
+---------------------------------------------------------------------+
| AMBA GM | module / location breadcrumb | session controls | status   |
+----------------+--------------------------------+-------------------+
| Adventure tree | The Freshwater Hollow          | Encounter tools   |
| Search         | Tags / party level             | NPCs              |
| Sessions       | Run / Campaign / History       | Active challenge  |
| Act > Scene    | Section navigation             | Relevant map      |
|   E1           | > Arrival at the spring       | Decisions/state*  |
|   E2 (active)  | > Warning against fire        | Clues/rewards*    |
|   E3           | > Speaking with the Shades     | References        |
|   ...          | > Passage granted              |                   |
|                | > Provocation and escalation   |                   |
|                | > Searching the hollow         |                   |
|                | > The Springstone Cache        |                   |
+----------------+--------------------------------+-------------------+
* Persistent authored controls require later contract work.
```

- Left: existing adventure navigation and session access. Keep selection, search, branch expansion and resize behavior.
- Center: location title and canonical breadcrumb, encounter sequence, full authored content and read-aloud controls. Add a Full narrative toggle within Run, not a duplicate global tab bar.
- Right: compact, contextual, independently scrollable tools. Prefer the relevant NPCs/challenge/map at the point of use; retain category browsing for other artifacts and references. Consulting a document must not move the party or write campaign position. Explicit travel/navigation is a distinct action.
- Global Run / Campaign / History remain the only primary workspace modes. History should support corrections and context without creating a second log. Only one primary active location.

### 3.1 Narrative sections (P0)

Project existing sanitized published headings and explicit semantic blocks into an ordered, collapsible section navigator. Expand the opening section by default, support individual expansion, expand/collapse all and jump to section. Preserve original headings, hierarchy, text, tables, images, inline links and order; do not summarize or rewrite authored text. Show conditional passages in their authored context, without automatically evaluating a condition. Provide an unmodified full narrative fallback for any ambiguous, malformed or unsectioned document; short encounters need not be accordion-heavy.

Use the existing safe renderer, not a second raw HTML insertion path. Do not interpret arbitrary headings or prose as persistent game events. Derived section identifiers are for temporary view state only; persistent identifiers must originate in AMBA. Preserve expansion, scroll, current section and reference consultation across unrelated check/session rerenders. Keyboard controls, focus, visible state and accessible labels are required.

### 3.2 Read-aloud and GM-only content (P0)

Use explicit semantic read-aloud markers, preserving privacy markers through sanitization and section projection. Present the authored passage title and full text with existing voice/play/stop controls. Maintain the current single narration stream and cancellation/error handling. Never speak GM-only content, nested secrets, unmarked italic prose or conditional instructions. A passage appearing in the interface is not permission to share it with players. Do not trigger audio automatically. If markers are missing, render readable content without exposing an unsafe narration action; authoring/publishing can fix the source.

### 3.3 NPCs, dialogue, maps and references (P1)

Promote published NPC references relevant to the active location into a compact NPC group. Keep Veylan and Sivra's profiles accessible in place, with a return path to the active context. Do not expose unrelated NPCs merely because they are present in the module.

Support prepared dialogue as a reusable question/answer view, with one or multiple answers expandable and the full original table retained as fallback. Initially use an explicit published semantic marker or reliably recognized authored table structure for a presentation-only enhancement; do not classify arbitrary tables as dialogue or extract persistent facts from text.

Preserve map placement, inherited map and pin consultation. Existing internal reference/backlink behavior and shortcut resolution must continue to work. Do not create a separate identity for a resolved shortcut target; placement and source identities have distinct roles. Missing, unpublished or broken references should display a clear unavailable state without fetching private draft data.

### 3.4 Challenges (P1)

Combine readable challenge instructions, skill/DC options, degree-specific authored outcomes and recording actions in a contextual component. A single canonical published check identity backs every presentation of that check. Existing PC/Party selection, active-session requirement, skip/not applicable, correction and removal remain available; distinguish unknown/unrecorded from each explicit result.

The Freshwater Hollow illustrates why an approach matters: Diplomacy/Nature/Religion DC 17 versus Deception DC 18, with different outcome text for Deception. A presentation-only consolidation can display the current authored table and existing degree actions without changing the contract. Approach-specific recording requires a versioned published definition and server validation of the selected approach and degree; never silently save a generic degree as a particular skill result. Do not infer the skill from a PC's abilities. Do not require a roll when the party merely accepts or withdraws.

## 4. Runtime state proposal (P2/P3, not current MVP)

Use explicit author-defined checkpoints, never a prose-driven automation engine. Examples: agreement accepted/refused, later violation, clue discovered, reward received/distributed, temporary benefit expired. These are independent facts when required: agreement and later violation are separate historical events; cache discovery and treasure distribution are different; the essential clue is independent of a cache roll. A binary UI checkbox must not collapse unknown, negative, skipped and not-applicable into the same state.

| Definition (AMBA publishes) | Confirmation (GM explicitly records) |
| --- | --- |
| Decision, stable options and applicability | Chosen option, actor/party, session |
| Restriction or consequence | Accepted/refused/violated or observed consequence, as applicable |
| Checklist objective | Completion or explicit disposition |
| Clue | Discovered or other authored state |
| Reward and quantity | Actual award/distribution; per-PC recipient only where needed |
| Temporary benefit | Quantity/recipient and explicit expiration when the third dawn occurs |

For frostfire, record actual stones received (0–5), not an automatic award. The third dawn is an in-world event, not 72 real-world hours. Do not introduce an automated clock, conditions engine, inventory management or automatic consequence/reward system. A campaign-level projection may surface active restrictions and relevant past facts on subsequent locations. No automatic branching, progression or application of Mansion Alert. Keep corrections/removals auditable with existing ledger semantics.

### Contract and security requirements

- Published definition: stable module, revision, location and checkpoint/check IDs, explicit type, authored option IDs/labels, applicable approach/degree combinations, permitted cardinality and scope. Preserve existing IDs and backward compatibility; do not invent a final schema until AMBA contract review.
- Command: authenticated campaign ID, expected version, active session, stable definition ID, selected published option/approach, actor and idempotency key. Server derives/validates canonical text and constraints from the authorized published revision; reject forged IDs, mismatched module/revision, unauthorized users, invalid options or quantities, stale conflicts and inappropriate session writes.
- Persist through the existing AMBA PostgreSQL campaign ledger via GM proxy. No production localStorage/IndexedDB/SQLite fallback, new adventure DB, dual write or separate client-authoritative state store. Preserve existing development modes.
- Derive campaign summaries from accepted records. Preserve original authored labels/text and revision in history; never silently reinterpret old history after republication. Revision migration policy is separately approved work.
- Keep GM material private. Any future player projection is separately reviewed. Retain all content and asset sanitization, authorization and URL restrictions.

## 5. Suggested component boundaries

These are candidate modules under the current vanilla JS layout, not mandatory filenames or an instruction to introduce another framework.

| Proposed module | Responsibility |
| --- | --- |
| play/index.js | Workspace orchestration and lifecycle; no large rendering routines |
| encounter-view.js | Location composition and Run/full-narrative mode |
| narrative-sections.js | Pure ordered section projection and collapse/navigation presentation |
| read-aloud.js | Passage presentation; delegate playback to media-controls |
| dialogue-view.js | Prepared responses, full-table fallback |
| challenge-view.js | Readable checks and canonical recording controls |
| reference-panel.js | NPCs, maps, document consultation and backlinks; reuse artifact viewer/index |
| checkpoint-view.js | Later author-defined decisions and checklist widgets |
| campaign-state.js | Later pure projection from accepted ledger records |
| reward-view.js | Later reward/discovery presentation, not automatic inventory or payment |

Extract incrementally, with pure projection tests and browser behavior tests. Keep mutation authority centralized; a view emits a user intent and the existing workspace/command service handles persistence and errors. Separate temporary view state from campaign state. Build the reference index once per immutable snapshot rather than reparse all published documents on every render. Preserve read-only consultation and one canonical identity for each recordable check.

## 6. Implementation sequence

| Work package | Priority / effort | Scope and dependency |
| --- | --- | --- |
| EWR-01 Workspace decomposition | P0 / medium | GM-only; behavior preserving, baseline and characterization tests |
| EWR-02 Narrative section navigation | P0 / small | GM-only; safe existing HTML and full fallback |
| EWR-03 Read-aloud presentation | P0 / small | GM-only; privacy and playback regressions |
| EWR-04 Contextual NPCs and dialogue | P1 / medium | GM projection; optional publisher semantic markers if needed |
| EWR-05 Integrated challenge view | P1 / medium | First preserve existing check IDs; approach-specific recording separately gated |
| EWR-06 Persistent authored checkpoints/checklists | P2 / medium–large | AMBA + GM; Phase B accepted, versioned contract and authorization |
| EWR-07 Structured clues, rewards, restrictions | P2 / large | Builds on EWR-06, author-controlled definitions |
| EWR-08 Campaign-wide state/storyline projection | P3 / large | Phase C or later; no automatic progression, revision policy |

P0 is the recommended first implementation PR sequence, without production changes. P1 presentation improvements may follow on current contracts; no new recording semantics until coordinated approval. Keep work packages independently reviewable and do not combine unrelated authoring corrections or infrastructure changes.

## 7. Acceptance and verification

Use [the Freshwater Hollow fixture](./ENCOUNTER-WORKSPACE-ACCEPTANCE.md) first, then one combat-heavy encounter and one complex mechanical challenge to prevent a social-encounter-only design. Verify ordinary short narratives and legacy snapshots as well. Use the repository's local harness, `node tools/local-ci.mjs`, and focused local Node/browser tests. GitHub Actions is not authorized. A blocked or skipped browser test is partial verification, not a pass. No production deployment, cutover, or real campaign mutation is part of this design review.

See [ROADMAP.md](./ROADMAP.md) for tracking and [MVP.md](./MVP.md) for production acceptance gates.
