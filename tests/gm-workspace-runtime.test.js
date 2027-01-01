import test from "node:test";
import assert from "node:assert/strict";
import { dashboardFor, directArtifactCount, progressCounts } from "../public/src/domain/container-dashboard.js";
import { resolveShortcut } from "../public/src/domain/artifact-context.js";
import { playerSafePreview } from "../public/src/domain/player-delivery.js";
import { campaignDirectory, recordsForContainer } from "../public/src/domain/campaign-directory.js";
import { integrationChips } from "../public/src/domain/integrations.js";
import { applyMechanic, awardedXp } from "../public/src/domain/runtime-mechanics.js";
import { changeCampaign, newCampaign, validateCampaigns } from "../public/src/domain/campaigns.js";
import { partyMembersFromWg, readWgRosterPreview, mergePartyRoster, retireMissingRoster } from "../public/src/domain/wg-roster.js";

const revision = "rev";
const now = "2026-12-01T12:00:00.000Z";
const later = "2026-12-01T12:05:00.000Z";

test("container dashboards count direct artifacts and child containers, never percentages", () => {
  const tree = [{ kind: "module", pageId: "root", title: "Adventure", children: [
    { kind: "container", typeKey: "act", pageId: "act", title: "Act", children: [
      { kind: "artifact", typeKey: "map", pageId: "map" },
      { kind: "container", typeKey: "scene", pageId: "scene", title: "Scene", children: [
        { kind: "container", typeKey: "subscene", pageId: "sub" },
        { kind: "container", typeKey: "encounter", pageId: "enc" },
        { kind: "container", typeKey: "encounter", pageId: "enc2" },
        { kind: "artifact", typeKey: "checklist" },
      ] },
    ] },
  ] }];
  const scene = dashboardFor(tree, "scene", { authoredFacts: 4, recordedFacts: 1 });
  assert.equal(scene.kind, "scene");
  assert.equal(scene.directArtifacts, 1);
  assert.deepEqual(scene.children, { subscenes: 1, encounters: 2, scenes: 0, acts: 0 });
  assert.deepEqual(scene.progress, { recorded: 1, available: 4 });
  assert.equal(scene.rosterAtRoot, false);
  assert.equal(dashboardFor(tree, "root").rosterAtRoot, true);
  assert.equal(directArtifactCount(tree[0].children[0]), 1);
  assert.deepEqual(progressCounts({ authored: 2, recorded: 9 }), { recorded: 2, available: 2 });
});

test("shortcut resolution reports missing targets and cycles", () => {
  const a = { id: "a", typeKey: "shortcut", data: { resolvedSource: { id: "b", typeKey: "shortcut" } } };
  const b = { id: "b", typeKey: "shortcut", data: { resolvedSource: { id: "a" } } };
  const missing = { id: "c", typeKey: "shortcut", data: { resolvedSource: { id: "gone" } } };
  const artifacts = { a, b, c: missing, item: { id: "item", typeKey: "item" } };
  assert.equal(resolveShortcut(a, id => artifacts[id]).reason, "cycle");
  assert.equal(resolveShortcut(missing, id => artifacts[id]).reason, "missing");
  assert.equal(resolveShortcut({ id: "item", typeKey: "item" }, id => artifacts[id]).ok, true);
});

test("player delivery rejects GM documents and private markup", () => {
  assert.equal(playerSafePreview({ id: "n", typeKey: "narrative", title: "Secret" }).allowed, false);
  assert.equal(playerSafePreview({ id: "h", typeKey: "handout", title: "Note", page: { bodyHtml: "<p class='gm-only'>no</p>" } }).allowed, false);
  const ok = playerSafePreview({ id: "letter", typeKey: "letter", title: "Letter", page: { bodyHtml: "<p>Dear party</p>" } });
  assert.equal(ok.allowed, true);
  assert.equal(ok.delivery, "disabled");
  assert.equal(ok.payload.bodyHtml.includes("Dear party"), true);
});

test("directories stay independent of the tree and optionally union descendants by id", () => {
  const snapshot = {
    tree: [{ kind: "npc", pageId: "n1", title: "Guide" }, { kind: "artifact", typeKey: "shop", pageId: "shop", title: "Market" }],
    pages: { shop: { typeKey: "shop" } },
    storylines: [{ id: "s1", title: "Keys", containerId: "enc" }, { id: "s2", title: "Arc", containerId: "act" }],
    clues: [{ id: "c1", title: "Mud", containerId: "enc" }],
  };
  const directory = campaignDirectory(snapshot);
  assert.equal(directory.npcs[0].title, "Guide");
  assert.equal(directory.shops[0].id, "shop");
  assert.deepEqual(recordsForContainer(directory, "enc").storylines.map(r => r.id), ["s1"]);
  assert.deepEqual(recordsForContainer(directory, "act", { includeDescendants: true, descendantIds: ["enc"] }).storylines.map(r => r.id).sort(), ["s1", "s2"]);
});

test("integration chips omit unconfigured providers", () => {
  assert.deepEqual(integrationChips({ ambaConnected: true, wgLinked: true }), [
    { id: "amba", label: "AMBA", state: "connected" },
    { id: "wgui", label: "Wanderer's Guide", state: "linked" },
  ]);
});

test("mechanics require an active session and never invent XP from viewing", () => {
  const campaign = { sessions: [{ id: "s1", endedAt: null }], mechanics: [] };
  const recorded = applyMechanic(campaign, {
    type: "recordMechanic", kind: "reward", key: "k1", pageId: "p", sourceId: "loot",
    label: "Purse", sessionId: "s1", xp: 30,
  }, now);
  assert.equal(awardedXp(recorded.mechanics), 30);
  assert.throws(() => applyMechanic({ sessions: [], mechanics: [] }, {
    type: "recordMechanic", kind: "checklist", key: "k2", pageId: "p", sourceId: "list",
    label: "Keys", sessionId: "s1",
  }, now), /session/);
});

test("campaign ledger stores WG roster independently of published PC ids", () => {
  let state = newCampaign([], { id: "c1", name: "Table", revision, now });
  state = changeCampaign(state.campaigns, {
    id: "c1", revision, expectedVersion: 1, now: later,
    command: { type: "setPartyRoster", replace: true, partyRoster: partyMembersFromWg(
      readWgRosterPreview({ characters: [{ id: "12", name: "Ada", level: 3, ancestry: "Human", className: "Fighter" }] }),
      { campaignId: "4", importedAt: later, selectedIds: new Set(["12"]) },
    ) },
  });
  assert.equal(state.campaign.partyPcIds, undefined);
  assert.equal(state.campaign.partyRoster[0].name, "Ada");
  assert.equal(state.campaign.partyRoster[0].provider, "wgui");
  const replay = changeCampaign(state.campaigns, {
    id: "c1", revision, expectedVersion: state.campaign.version, now: "2026-12-01T12:06:00.000Z",
    command: { type: "setPartyRoster", replace: true, partyRoster: state.campaign.partyRoster },
  });
  assert.equal(replay.campaign, state.campaign);
  const other = newCampaign(state.campaigns, { id: "c2", name: "Second table", revision, now: "2026-12-01T13:00:00.000Z" });
  assert.equal(other.campaign.partyRoster, undefined);
  validateCampaigns(other.campaigns);
});

test("repeat WG import is idempotent and retiring keeps historical names", () => {
  const first = partyMembersFromWg([{ id: "1", name: "Ash" }, { id: "2", name: "Bea" }], { campaignId: "9", importedAt: now, selectedIds: new Set(["1", "2"]) });
  const merged = mergePartyRoster(first, partyMembersFromWg([{ id: "1", name: "Ash K." }], { campaignId: "9", importedAt: later, selectedIds: new Set(["1"]) }));
  const retired = retireMissingRoster(merged, ["wgui:9:1"]);
  assert.equal(retired.find(row => row.providerCharacterId === "2").status, "retired");
  assert.equal(retired.find(row => row.providerCharacterId === "1").name, "Ash K.");
});
