# Encounter workspace acceptance fixture — The Freshwater Hollow

**Status:** acceptance plan, 2026-11-30. EWR-01–04 have merged with local component regression evidence; live published-module and production acceptance remain open.

Parent design: [ENCOUNTER-WORKSPACE.md](./ENCOUNTER-WORKSPACE.md). This fixture documents the authoring record reviewed on 2026-11-30; a published snapshot must be independently retrieved and checked before it is used for integration tests. Do not make test-only mutations to the live adventure. Use a versioned, sanitized local fixture with stable IDs or a disposable published test module.

## 1. Source inventory

Module: The Lost Mansions of House Vhalek, `b2b3ad7e-29dd-4c56-b551-63b58355490d`.

| Source | Identity / link |
| --- | --- |
| Encounter | [Area 2 — The Freshwater Hollow](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/c/a3c05a33-0600-437f-957a-bd87fb0c3220?tab=preview) |
| Parent | [S3 — Entry to the Mansion of Ash](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/c/3bdc2100-225b-4a5a-a765-0754a51b462b?tab=preview), Act 0 — Auginford To The Mansions |
| Narrative | `e8598696-d018-4dc7-b762-11d2c900ccd5` |
| Challenge | [Responding to the Shades](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/a/1d668f60-0db7-4db5-86e0-59ec68d685e0?view=preview) |
| Potion shortcut placement | `7ae40c25-872b-4a4e-8978-fe5394a8e0ac`; resolved source `50d90a64-7374-47bd-b75f-c2447981f469` |
| Parent map | [Approach to the Ash Mansion](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/a/411463b9-983b-497c-878b-8650b003ff75?view=preview) |
| NPCs | [Veylan](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/npc/feefa83a-d5f4-479c-ba1e-fc595655d806), [Sivra](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/npc/9fc9d2cb-8876-46d6-8eca-289a815d9eea) |

Encounter tags: social, story, haunt, treasure. Five level-2 PCs. Map placement: dot 2, x=0.387458006718925, y=0.5783257987504444 (normalized coordinates).

The source contains seven major sections, six read-aloud passages, two named NPC references, eight dialogue replies, four prohibitions, four social skill options, four degrees of success, two cache discovery checks, one independently discoverable essential clue, five temporary lights, one minor healing potion and 8 gp.

## 2. Run sequence and conditional content

This is a reference walkthrough, not an automatically enforced state machine. The GM may consult any authored section.

| Section | Trigger and GM action | Runtime presentation |
| --- | --- | --- |
| Arrival at the spring | Introduce the assembled Shades; ask who speaks and what the party discloses | Opening read-aloud, GM guidance, contextual NPCs |
| The warning against fire | Destination established or evasive answers establish the expedition's direction | Conditional read-aloud and four explicit prohibitions |
| Speaking with the Shades | As players ask questions or request information, favors or concealment | Eight expandable Q/A entries, contextual challenge |
| Passage granted | Party agrees; no roll required | Conditional read-aloud, frostfire gift, alternative if gift refused |
| Provocation and escalation | Only when provoked or restrictions deliberately violated | Warning read-aloud, consequences table; opportunity to back down |
| Searching the hollow | After withdrawal of the Shades | Read-aloud; water-current clue freely given to anyone examining it |
| The Springstone Cache | Credible search; check where appropriate | Discovery DCs, treasure, conditional cache-found read-aloud |

Expected passage titles: Arrival at the spring; The warning against fire; Passage granted; If the order is provoked; After the Shades withdraw; When the cache is found. Never autoplay or automatically advance between them.

### Prepared dialogue

The eight authored questions are: Who are you? Why allow us inside? What is the Ember Key? What if we need light? Have others come this way? Where is the entrance? Can you close the rift? What if we refuse?

Show the exact authored replies from the published source, not generated or paraphrased dialogue. The Shades do not know the precise rift location, the closing sequence or the siblings' fate; their answers must not prematurely reveal E6. A visible reference is not a revealed player clue.

### Challenge: Responding to the Shades

| Approach | DC | Intent |
| --- | ---: | --- |
| Diplomacy | 17 | Credible expedition account and respect for the wood |
| Nature | 17 | Concern about ash, water and animal behavior |
| Religion | 17 | Respect the order's religious obligations |
| Deception | 18 | Conceal one specific detail or intention |

| Degree | Diplomacy / Nature / Religion | Deception |
| --- | --- | --- |
| Critical success | Spoken route and northern-pools warning, in addition to gift for accepting terms | Conceal detail without additional suspicion |
| Success | Spoken route and warning about deliberate fire | Conceal detail; surveillance continues |
| Failure | No additional information/favor; acceptance remains possible | Speaker doubts relevant claim |
| Critical failure | Speaker challenges intentions; unless de-escalated, ash-white marking and close surveillance | Same escalation unless authored definition specifies otherwise |

This table is a test summary, not a replacement for the full published text. Other PCs may Aid normally; do not impose unlimited retries. Accepting conditions or withdrawing requires no check. When the contract does not support approach-specific recording, present all authored text with the existing canonical check controls; do not claim to have recorded a particular approach.

### Restrictions and consequences (future authored checkpoints)

- No deliberate fires, burning torches, flame magic or using the Ember Key as a beacon. Non-flame lighting and cold magic remain available. Do not disable spells or class features in character management systems.
- Respectful cooperation permits passage and the gift. Accepting terms and accepting stones are distinct; the party may refuse the stones.
- Hostility can lead to ash-white marking and surveillance. A deliberate violation can cause extinguished mundane flames, no further aid and the authored Mansion Alert consequence. No automatic application.
- Withdrawal/surrender allows retreat; reconciliation remains possible. The confrontation is deliberately overwhelming and not a balanced combat encounter. Provide opportunities to de-escalate, withdraw or surrender.
- Frostfire stones: up to five, one per accepting PC. Bright light 20 ft, dim light another 20 ft; no heat, ignition, fire damage or resale value. Expire at third in-world dawn. Record actual distribution and explicit expiration only.

### Discovery and treasure

| Check / fact | Outcome |
| --- | --- |
| Examine current | Essential clue: water flows toward hidden estate, even against apparent slope; no check required |
| Perception DC 15 | Notice the oilskin packet |
| Survival DC 13 | Follow bootprints to the packet |
| Critical success on cache search | Also notice bootprints lead toward open meadow |
| Failure | Cache remains hidden unless discovered through another credible search |
| Cache contents | One minor healing potion and 8 gp; separate from frostfire gift |

Never tie the essential clue to cache success. Do not auto-distribute treasure on a successful roll. Record cache discovery and actual rewards as separate confirmations when supported by the authored contract.

Navigation: [E1 — The Entry Meadow](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/c/f052839e-99d5-49fe-901d-81bffb94cb78?tab=preview), [Area 3 — The Open Meadow](https://amba.unwhelm.online/m/b2b3ad7e-29dd-4c56-b551-63b58355490d/c/6e403c16-7750-4d70-a298-ba65c044141c?tab=preview) or approach map/northern glades; no automatic progression. Consulting a location pin is not moving the party.

## 3. Source authoring follow-up (not part of the GM refactor)

| Finding | Proposed follow-up |
| --- | --- |
| Narrative header says Act 0 / Scene 2 while parent is S3 | Generate display breadcrumb from canonical tree; correct authored header separately |
| Restrictions and several rewards are prose-only | Later author-defined checkpoint/reward definitions, after ledger/contract approval |
| Named NPCs are inline references | Promote contextual published NPC references without duplicating source |
| Passage granted narrates acceptance of the gift | Author a conditional alternative for refusal; retain both paths |
| Cache clue and essential water clue differ | Separate definitions |
| Challenge artifact and canonical recording controls are separate | Consolidate presentation; preserve single check identity |

These are review observations, not changes made to AMBA. The actual publication may have older content. Preserve all authored mechanics and narrative during P0/P1.

## 4. Local acceptance matrix

All cases are open until implementation and evidence are supplied. Use existing local Node/browser harness; no GitHub Actions. Build fixture from authorized publication or synthetic equivalent, record contract/revision and exact local commands and test results.

| ID | Acceptance case | Expected result |
| --- | --- | --- |
| EWR-A01 | Open published encounter | Correct location title/breadcrumb; tree and session controls unchanged |
| EWR-A02 | Expand/collapse sections and Full narrative | Seven sections in source order; all original content accessible; no duplicated or dropped text |
| EWR-A03 | Open unsectioned or malformed narrative / legacy snapshot | Safe full-body fallback; no crash, guessed persistent IDs or missing content |
| EWR-A04 | Read-aloud controls | Six recognized passages when semantic markers are present; exact authored titles/text; stop/error handling works |
| EWR-A05 | Nested GM-only text, unsafe HTML/URLs, unmarked italics | No private speech or executable markup; no false read-aloud actions |
| EWR-A06 | Navigate keyboard-only, narrow viewport, expand/collapse all | Usable focus order, visible expanded state, accessible controls, no trapped scroll |
| EWR-A07 | Consult Veylan, Sivra, potion and inherited map | Correct published sources and map dot 2; return to encounter without a position mutation |
| EWR-A08 | Broken shortcut, unavailable/unpublished/cross-module reference | Explicit unavailable state; no unauthorized authoring fetch |
| EWR-A09 | Consult all eight dialogue questions | Exact authored responses; no misclassification of unrelated tables |
| EWR-A10 | Read and record challenge in context | Four skills/DCs and four outcomes visible; canonical container check identity used everywhere |
| EWR-A11 | Select PC/Party, record, skip, mark N/A, correct and remove | Existing active-session, versioning, history and correction semantics preserved; no duplicate records caused by alternate presentation |
| EWR-A12 | Record a result while section expanded / document consulted | Retain section, scroll, context and focus; unrelated updates do not restart/stop media unnecessarily |
| EWR-A13 | Exit and resume existing campaign | Existing position and ledger restored; preview-only view state never treated as persisted game fact |
| EWR-A14 | Open ordinary combat-heavy encounter | Creatures, hazards, map and full narrative accessible; no unnecessary social widgets or combat automation |
| EWR-A15 | Open complex mechanical challenge (e.g. Twelvefold Alignment, after verifying source) | All steps, checks and tables intact; no forced linear sequence or invented rules |
| EWR-A16 | Compare short and long documents, repeated references, nested headings | No unnecessary accordion clutter; stable navigation and canonical identities |

### Later contract acceptance (not P0/P1 or Phase B work)

| ID | Acceptance case | Expected result |
| --- | --- | --- |
| EWR-C01 | Choose Deception success vs Diplomacy success | Correct approach-specific authored text and accepted stable option recorded; forged approach/degree rejected |
| EWR-C02 | Accept terms without rolling; refuse stones | Agreement recorded independently; no gift or check outcome automatically recorded |
| EWR-C03 | Mark later violation and navigate to E3 | Prior acceptance retained; current restriction/consequence visible across locations; no automatic alert or branching |
| EWR-C04 | Record actual stones and third dawn | Quantity bounded by authored definition; explicit receipt/expiry; no wall-clock timer |
| EWR-C05 | Discover current without finding cache; find cache without distributing rewards | Independent recorded facts; no implied treasure or clue |
| EWR-C06 | Unknown, negative, skipped, N/A and completed checklist states | Semantically distinct according to authored definition; no silent defaults |
| EWR-C07 | Replay, stale version, forged IDs, cross-account writes | Idempotent exact replay, conflicts rejected, authorization enforced; no duplicate state |
| EWR-C08 | Reload, restart, correction/removal, historical revision | Durable isolated ledger, auditable projections, old labels/text retained; migration policy required before revision change |
| EWR-C09 | Check production fallback and privacy | PostgreSQL via authorized proxy; no dual write or local fallback; no GM-only exposure |
| EWR-C10 | Consult content without confirming an action | No persistent fact, reward, progression or position written |

## 5. Evidence template

For each work package record:

- Source commit, snapshot revision/contract and fixture version.
- Tests added and exact local commands.
- Pass/fail/blocked counts, including explicit browser coverage and any skipped stages.
- Screenshots or local browser observations when available; never claim live acceptance from source inspection.
- Outstanding regressions, deployment/contract dependencies, and any deviations from this design.

Production ledger verification remains governed by [MVP.md](./MVP.md). No live campaign or AMBA authoring changes, no production deploy and no new Phase C functionality are authorized by this document.
