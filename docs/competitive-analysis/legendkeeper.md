# Competitive analysis: LegendKeeper vs. AMBA
Date: 2026-12-16
Status: Product research and proposed roadmap, not implementation approval.

## Executive summary

LegendKeeper competes with both AdventureMakerByAct and AMBA-GM through its linked wiki, interactive atlas, visual boards, timelines, templates and collaboration. Lore Ledger is more focused on managing a living campaign. AMBA differentiates itself through structured adventure production, immutable versioned syndication, independent campaign runtime, PF2e-aware artifacts, WGUI integration and Foundry multimedia delivery.

Preserve the authoring/runtime boundary: AMBA-GM reads the compiled syndicated JSON snapshot, not live AMBA authoring records. Campaign choices, session notes and discoveries are independent writable runtime data.

## Feature comparison

This is a qualitative synthesis of the prior comparison, not a complete implementation audit. Partial/planned capabilities are not claims of shipped functionality.

| Feature | LegendKeeper | Lore Ledger | AMBA ecosystem |
|---|---|---|---|
| Structured adventure paths | Flexible pages | Partial | Core acts/scenes/encounters |
| Linked wiki and backlinks | Strong | Strong | Partial; strengthen reference graph |
| Visual boards | Strong | Not verified | Proposed generated dependency views |
| Templates | Strong | Available | Partial |
| Collaboration | Strong | Not verified | Unverified |
| Maps, layers and regions | Strong | Available | Existing maps/pins; partial layers |
| Fog and exploration | Available | Exploration tools | Foundry; persistent state proposed |
| Travel routes | Available | Not verified | Gap |
| Custom calendars | Strong | Strong | Proposed |
| Timelines | Strong | Available | Partial |
| Session recaps | Flexible pages | Dedicated | Planned |
| Typed gameplay ledger | Not verified | Partial | Planned |
| Player knowledge portal | Strong | Strong | Planned |
| Granular secrets | Available | Available | Partial |
| Offline operation | Available | Not verified | Proposed downloadable GM package |
| Developer API | Available | Not verified | API/MCP |
| Versioned AP syndication | No equivalent verified | Copy-based | Core design |
| PF2e mechanics | Generic | Generic | Strong |
| Foundry export | Legacy integration | Not verified | Existing |
| Live VTT presentation | Limited | Not verified | Existing |
| Character integration | Generic | Limited | WGUI |
| Read-aloud synthesis | Not verified | Not verified | Existing |
| Ambient audio | Media/soundscapes | Not verified | Existing |
| Marketplace | Planned in prior research | Community library | Potential |

## Reusable settlements: reconcile with existing AMBA design

The exact existing authoring design is [Settlement maps live outside acts](https://github.com/edmund-landgraf/AdventureMakerByAct/blob/main/docs/settlement-maps-outside-acts.md), dated December 15, 2026 (discussion status). Complementary notes: [Storylines, clues and narrative continuity](https://github.com/edmund-landgraf/AdventureMakerByAct/blob/main/docs/storylines-clues-narrative-continuity.md) and [Module export format](https://github.com/edmund-landgraf/AdventureMakerByAct/blob/main/docs/module-export-format.md).

The existing city-as-scene model is correct. A scene owns its map; pinned encounters describe locations; subscenes can group children and own additional maps. Current Foundry flattening, map pins, narratives, audio and artifacts should be preserved. The problem is that canonical settlement content lives in an act, so an earlier visit may expose future-act navigation or encourage duplicated cities.

Add a module-level collection alongside the act list (Towns, Places or Settlements; label undecided). Prefer Places as a proposed label because reusable dungeons, ruins and camps fit too. Do not create a mandatory fifth container level or a separate location type. Keep ordinary scene/subscene/encounter types and existing artifacts.

```text
Places
  New Macridi [canonical scene]
    City map + pins
    Fey Court Embassy [encounter]
    Barge Docks [encounter]
    Other locations / subscenes / shops / audio
Adventure outline
  Act 3
    Arrival [container shortcut -> New Macridi]
  Act 10
    Return [container shortcut -> New Macridi]
```

Act placements are illustrative. One canonical source, multiple visit occurrences, no duplicate map or encounter content. Current artifact shortcuts are one-hop pointers; they are not container shortcuts and do not project descendants.

### Proposed implementation contract

- Same-module container shortcut points directly to a stable canonical scene/subscene ID; no shortcut-to-shortcut chains; reject cycles and invalid targets. Allow placement in acts/scenes/subscenes, not inside the Places collection itself.
- Resolve the full subtree in authoring navigation, previews, layout, syndication and scoped Foundry publishing. Edits to canonical content appear through every authoring shortcut; published snapshots remain immutable until republished.
- Keep canonical target ID distinct from shortcut occurrence ID and breadcrumb context. Return to the current act after browsing a place; never reveal other acts that happen to reference it.
- Publish a map-owning scene/subscene as the host map; pinned encounters reuse it. Preserve the existing encounter-only publish behavior (does not create the host scene).
- Deduplicate canonical Foundry map, journal and related resources using stable source identity, including partial exports and revisits. Separate occurrence-specific notes/visibility from shared place content; decide how visit-specific authored changes are modeled before implementation.
- Keep Places out of chapter order; render visits at their shortcut positions. Appendix is an optional future choice.
- Snapshot must include referenced content transitively, with stable IDs and occurrence references. GM runtime tracks persistent location discoveries and per-visit outcomes without modifying source.
- Apply recipient authorization to the actual payload, not merely navigation controls. A shortcut cannot reveal hidden future acts, secrets or private notes.
- Offer a move-and-replace-with-shortcut migration for existing cities, preserving IDs, map pins and references. One-off towns can stay in their act.

### Acceptance tests

1. Move an existing city into Places, retain its IDs, maps, pins, encounters, shops, read-alouds and audio.
2. Add two shortcuts in different acts. Both expose the complete canonical subtree with correct local breadcrumbs; editing a canonical location updates both authoring visits.
3. Export each act individually and both together; verify correct host-map relationships, working pin/journal links, no duplicate canonical scenes or journals, and unchanged ordinary encounter exports.
4. Compile a snapshot and run in AMBA-GM without live AMBA. Both visits resolve; notes and outcomes persist independently; source snapshot remains unchanged.
5. Preview as a player during the first visit: no future act titles, future-only content or GM secrets appear in navigation, search, links or payloads.
6. Rename, reorder, inject and move children; verify stable links and correct export. Reject invalid/cyclic references and surface referenced-target deletion warnings.

Priority: P1 feature, with P0 stable-ID/reference integrity and export regression prerequisites. Authoring owns collection/shortcut schema and editor; compiler owns closure and validation; GM owns contextual navigation and state; Foundry integration owns idempotent export.

## Visual relationship boards

LegendKeeper links content cards to visual boards. Begin with generated, useful diagrams from explicit AMBA references rather than a generic whiteboard: storylines, encounter prerequisites, clue routes, NPC/faction relationships and recorded choices. For Act 8, show the four Crimson Light Dig leads and where each can establish the item's whereabouts. Do not infer approved game logic from prose or require a branching simulation. P1 derived views; P2 editable boards.

## Developer platform and API reliability

The prior research reported a public LegendKeeper API/SDK introduced in October 2026, supporting resources, documents, typed blocks, maps, boards, timelines, assets and membership. Reported limits: 120 writes/minute, 100 resources per batch, 60,000 daily requests per key. These are prior reported documentation figures, not verified performance benchmarks.

AMBA should prioritize stable IDs, typed contracts, batch creation, idempotent retry-safe writes, asset attachment reliability, structured errors, versioned schemas, SDK ergonomics and backup/export. This directly addresses large city/dungeon authoring and image/audio attachment regressions. P0 reliability; P2 optional LegendKeeper importer (prefer one-way import over sync initially).

## Templates and authoring ergonomics

Templates should establish the existing container tree, required artifact slots, narrative roles, defaults, validation and optional generation workflows rather than just formatted prose.

| Template | Contents |
|---|---|
| Settlement | Map, pinned locations, NPC/shop references |
| Dungeon/fortress | Rooms, encounters, maps, hazards |
| Combat | Creatures, terrain, rewards |
| Investigation | Leads, clues, checks |
| Social | NPCs, dialogue, choices |
| Merchant | Inventory, owner, pricing |
| Wilderness | Travel, hazards, discoveries |
| Downtime | Activities, time, outcomes |

For Tar-Targath, a twelve-room template could create twelve linked encounters, a map, GM sections and read-aloud slots, with completeness validation for media and rewards. Add hover previews, inline entity creation, bulk tags/filters and revision recovery. P1; reuse existing models and editor patterns.

## Asset library and revision history

Provide stable asset identifiers, provenance, revision history, dimensions/thumbnails, checksums, used-by references, export validation, player visibility and audio volume/loop metadata. Replacement should preserve references or explicitly create a new version. Deletion must surface dependents. New Macridi artwork and Kerse soundscape audits illustrate the need. P1; attachment reliability P0.

## Timelines and offline GM operation

Separate authored world history, authored schedule/deadlines and actual campaign history. A campaign clock supports rests, exploration, downtime and travel, but authored history remains immutable. Ancient Reedbank requires distinguishing historical world date from party-experienced chronological time. Examples: Reiver's Right outbreak 4719 AR; reopening 4723 AR; New Macridi founded 4724 AR; adventure begins 4726 AR.

Use the syndicated boundary for an offline package: manifest, versioned adventure JSON, maps, portraits, audio, stat blocks and separately writable local campaign data. Navigation, notes, choices and cached media should work without AMBA; remote integrations still require connectivity. P1 investigation and incremental delivery.

## Competitor development trajectory

The prior comparison reported LegendKeeper releases 0.19 (June 24), 0.19.1 (August 18), 0.20 (October 12), 0.21 (October 27), 0.22 (November 18) and 0.22.1 (December 7), 2026, covering platform rebuilding, structured properties, developer tools, collaboration, maps and reliability respectively. These dates/features are retained as prior research claims; they have not been independently rechecked for this commit. The useful product lesson is to strengthen contracts and regression coverage before multiplying features.

## Roadmap and ownership

| Priority | Deliverable | Owner |
|---|---|---|
| P0 | Stable references, validation, API and asset reliability | AdventureMakerByAct |
| P0 | Read-only snapshot contract and integration boundary | Both |
| P0 | Session lifecycle, choices, independent runtime persistence | Amba-GM |
| P0 | Player-safe projections and recipient preview | Both |
| P0 | Foundry journal/pin/audio/share regression coverage | AdventureMakerByAct / Bridge |
| P1 | Places collection and subtree shortcuts | Both, authoring-led |
| P1 | Derived relationship views and backlinks | Both |
| P1 | Templates, asset library, revisions | AdventureMakerByAct |
| P1 | Campaign clock, history, codex, search and offline GM | Amba-GM |
| P2 | Editable boards, collaboration, importer, public lore sites | Evaluate |
| P3 | Generic map painting, chat, combat engine, standalone dice/character builder | Prefer existing integrations |

Align GM work with existing issues #8 (workspace), #9 (artifacts), #10 (runtime ledger), #11 (references), #12 (integration/player delivery), and #25 (WGUI), as identified in the companion [Lore Ledger analysis](./lore-ledger.md). Reconcile rather than create duplicate epics. Do not make optional competitor features blockers for the syndicated GM MVP.

## Sources and limitations

- [LegendKeeper](https://www.legendkeeper.com/) — product documentation, feature descriptions and release research from the supplied earlier comparison.
- [Foundry packages](https://foundryvtt.com/packages/) — prior analysis identified the older LegendKeeper integration as deprecated; recheck before integration decisions.
- [Settlement maps outside acts](https://github.com/edmund-landgraf/AdventureMakerByAct/blob/main/docs/settlement-maps-outside-acts.md) — directly retrieved and read for this document.
- [Lore Ledger comparison](./lore-ledger.md) — companion repository document.

The competitor feature and release claims are a consolidation of the supplied previous research rather than a fresh public-web verification or a hands-on product audit. The settlement design is existing discussion, not shipped functionality. Acceptance criteria and roadmap priorities are proposals. No application code or backlog issues are changed by this document.
