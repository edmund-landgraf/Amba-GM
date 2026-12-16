# Competitive analysis: Lore Ledger vs. AMBA
Date: 2026-12-16

## Executive summary
Lore Ledger is primarily a competitor to AMBA-GM: a living campaign notebook, worldbuilding and player knowledge system. AMBA's differentiation is structured adventure authoring, versioned syndication, independent playthrough state, PF2e integrations and Foundry multimedia delivery. Preserve the immutable compiled JSON boundary; do not turn the GM runtime into an authoring editor.

## Feature comparison
| Area | Lore Ledger | AMBA direction |
|---|---|---|
| Adventure structure | Flexible campaign entries | Acts, scenes, encounters, typed artifacts |
| Distribution | Community library and editable copies | Versioned compiled snapshots and independent playthroughs |
| Knowledge | Automatic links, backlinks, search | Stable-ID reference graph and validation |
| Player access | Player portal, selective disclosure | Foundry delivery; persistent player codex needed |
| Session management | Preparation, logs, recaps | Typed session lifecycle and event ledger |
| Time | Chronosphere, custom calendars, moons | Campaign clock and timeline needed |
| Maps | Hex and local editors, nested maps, exploration | Illustrated maps, linked pins, Foundry export; add hierarchy and exploration |
| Worldbuilding | Cosmology and linked entries | Structured entities and relationships |
| Mechanics | Tables, generators, 5e stat blocks; no full VTT | PF2e, WGUI, shops, stat blocks, Foundry |
| Multimedia | Entry images | Read-aloud, synthesized voices, art, ambient audio |
| Publishing | Community library; paid marketplace announced | Syndication first, discovery catalog later |

## Recommended roadmap
- P0 (authoring): stable entity UUIDs, typed links, backlinks, reference validation on rename/move/inject/export.
- P0 (both): versioned snapshot contract; no runtime modification of authored content.
- P0 (GM): independent campaign persistence, session start/close/resume, append-only typed events with corrections, choices, encounter progress, rewards and discoveries.
- P0 (GM): recipient-scoped server-side disclosure; distinguish transient push from persistent access. Never send private GM material to player clients. Preview exact payload and recipient.
- P0 (authoring/bridge): Foundry regression coverage for journals, sharing, audio and export.
- P1 (GM): world clock, calendar, exploration/rest/downtime increments, scheduled events, historical timeline contexts; session recaps and player codex.
- P1 (both): independent geographical hierarchy, parent/child maps, floors, transitions and persistent player-safe exploration.
- P1 (GM): global search, annotations, dashboard/resume and campaign references.
- P2: discovery catalog, structured factions/deities/cultures/history, contextual generators, reports and snapshot migrations.
- P3: full map painting, graphical cosmology, standalone character builder or combat engine. Prefer integrations.

## Architecture
Authoring -> immutable versioned compiled JSON -> AMBA-GM independent runtime -> provider adapters (Foundry, WGUI, future player portal). GM runtime records overlay state keyed by campaign, source version and stable entity IDs. No live authoring dependency for ordinary gameplay. Player projections must be filtered server-side.

## Existing backlog alignment
- [#8](https://github.com/edmund-landgraf/Amba-GM/issues/8): narrative-first workspace; continue.
- [#9](https://github.com/edmund-landgraf/Amba-GM/issues/9): artifact coverage; continue.
- [#10](https://github.com/edmund-landgraf/Amba-GM/issues/10): mechanics/event ledger; expand session lifecycle and reconcile AMBA PostgreSQL wording with independent runtime persistence.
- [#11](https://github.com/edmund-landgraf/Amba-GM/issues/11): campaign-wide tracking; expand references/backlinks.
- [#12](https://github.com/edmund-landgraf/Amba-GM/issues/12): player delivery; expand persistent visibility.
- [#25](https://github.com/edmund-landgraf/Amba-GM/issues/25): WGUI party import; preserve campaign-based roster.
Avoid duplicate issues; reconcile first.

## Acceptance criteria for candidate epics
1. Links survive moving, renaming and injecting entities; broken links reported before publishing.
2. Two playthroughs of one snapshot retain separate sessions, choices, clocks and rosters.
3. Player requests never return undisclosed entities or private fields, including search and exports.
4. Session records distinguish authored availability from actual outcomes; approved player recap excludes private notes.
5. Map navigation works across geographic levels independently of adventure tree; exploration survives reload.
6. Clock supports configurable calendar, rest/downtime, corrections and historical contexts.

## Commercial considerations
Separate author, GM and free player experiences. Consider a catalog with system, level range, version, previews and dependencies. Lore Ledger's reported subscription tiers were £4.99/£9.99/£13.99 monthly for 1/5/unlimited campaigns; lifetime ad terms unverified. Recheck before relying on pricing.

## Sources and limitations
- [Lore Ledger](https://loreledger.io/)
- [Public demo](https://app.loreledger.io/?demo=)
- [AMBA-GM backlog](https://github.com/edmund-landgraf/Amba-GM/issues)
- [AdventureMakerByAct](https://github.com/edmund-landgraf/AdventureMakerByAct)

This records the preceding conversational competitive analysis, not a fresh source-code audit. Interactive demo testing was blocked by a loading screen; product claims and pricing were reported in the earlier review and should be independently checked before implementation. Priorities are recommendations, not approved requirements. No backlog changes are implied.
