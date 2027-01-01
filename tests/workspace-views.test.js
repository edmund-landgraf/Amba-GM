import test from "node:test";
import assert from "node:assert/strict";
import { createChallengeRenderer } from "../public/src/pages/play/challenge-view.js";
import { renderOutcomeHistory } from "../public/src/pages/play/outcome-history.js";
import { renderCampaignView, renderSessionHistory } from "../public/src/pages/play/campaign-views.js";
import { renderStoryTree } from "../public/src/pages/play/story-navigation.js";
import { renderEncounterView } from "../public/src/pages/play/encounter-view.js";
import { createReferenceIndex } from "../public/src/pages/play/reference-index.js";
import { openPartySetup } from "../public/src/pages/campaigns/party-setup.js";

// Minimal DOM double for view/command characterization. HTML parsing, accessibility,
// real input and navigation are also covered by tools/browser-components.mjs.
class NodeDouble {
  constructor(tag) { this.tag = tag; this.children = []; this.attributes = new Map(); this.events = new Map(); this.dataset = {}; this.text = ""; this.classList = { add: (...names) => { this.className = [this.className, ...names].filter(Boolean).join(" "); } }; }
  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() { return this.text + this.children.map(child => typeof child === "string" ? child : child.textContent).join(""); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.text = ""; this.children = children; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name); }
  addEventListener(name, listener) { this.events.set(name, listener); }
  click() { if (!this.disabled) this.events.get("click")?.(); }
}
function all(node, predicate) {
  if (typeof node === "string") return [];
  return [...(predicate(node) ? [node] : []), ...node.children.flatMap(child => all(child, predicate))];
}
function button(node, label) {
  const found = all(node, child => child.tag === "button" && child.textContent === label);
  assert.equal(found.length, 1, label);
  return found[0];
}
function withDom(t) {
  const before = globalThis.document;
  globalThis.document = { createElement: tag => new NodeDouble(tag), createTextNode: text => String(text) };
  t.after(() => { if (before === undefined) delete globalThis.document; else globalThis.document = before; });
}

test("editing a WG campaign ID clears the preview and ignores older lookups", async t => {
  withDom(t);
  const pending = new Map();
  const root = openPartySetup({
    snapshot: { tree: [] }, moduleTitle: "Adventure", onBack() {}, onContinue() {},
    lookupWgRoster: id => new Promise(resolve => pending.set(id, resolve)),
  });
  const [field] = all(root, node => node.tag === "input" && node.type === "text");
  const find = button(root, "Look up campaign");
  const results = all(root, node => node.className === "party-roster")[0];
  field.value = "1";
  const first = find.events.get("click")();
  assert.equal(find.disabled, true);
  field.value = "2";
  field.events.get("input")();
  assert.equal(find.disabled, false);
  const second = find.events.get("click")();
  pending.get("2")({ characters: [{ id: "b", name: "Second" }] });
  await second;
  pending.get("1")({ characters: [{ id: "a", name: "First" }] });
  await first;
  assert.match(results.textContent, /Second/);
  assert.doesNotMatch(results.textContent, /First/);
  field.value = "";
  field.events.get("input")();
  assert.equal(results.textContent, "");
});
const table = { id: "canonical", title: "Responding to the Shades", check: { skills: ["Diplomacy", "Nature"], dc: 17 }, degrees: { success: "Spoken route", failure: "No additional favor" } };
const second = { ...table, id: "second", title: "Second check" };
const session = { id: "s1", number: 1, startedAt: "2026-11-30T10:00:00Z", endedAt: null };

test("published alternatives show their own DC and record only the selected check", t => {
  withDom(t);
  const root = new NodeDouble("section"), calls = [];
  const diplomacy = { id: "dip", title: "Passage (Diplomacy)", check: { dc: 17, skills: ["Diplomacy"] }, degrees: { success: "Spoken route" } };
  const deception = { id: "dec", title: "Passage (Deception)", check: { dc: 18, dcLabel: "DC 18", skills: ["Deception"] }, degrees: { success: "Conceal detail" } };
  const render = createChallengeRenderer({
    published: { getPage: () => ({ challenges: [diplomacy, deception] }) },
    getCampaign: () => ({ sessions: [session], outcomes: [] }), isBusy: () => false,
    getActor: () => ({ actor: "Party", pcId: null }), mutate: command => calls.push(command),
    afterRecord() {}, renderHistory() {},
  });
  render(root, "room");
  const choice = button(root, "Passage (Deception)");
  assert.equal(choice.getAttribute("aria-label"), "Passage (Deception) — Deception · DC 18");
  assert.match(root.textContent, /Diplomacy · DC 17/);
  choice.click();
  assert.match(root.textContent, /Conceal detail/);
  button(root, "SuccessConceal detail").click();
  assert.equal(calls[0].table, deception);
  assert.equal(calls[0].degree, "success");
  assert.equal(Object.hasOwn(calls[0], "skill"), false);
});

test("explicit WG import writes selected candidates for this playthrough only", async t => {
  withDom(t);
  const imported = [];
  const root = openPartySetup({
    snapshot: { tree: [{ kind: "pc", pageId: "pc", title: "Pregen" }] },
    moduleTitle: "Adventure", onBack() {}, onContinue() {},
    lookupWgRoster: async () => ({ characters: [{ id: "1", name: "Ada" }, { id: "2", name: "Bea" }] }),
    onImportWgRoster: async members => { imported.push(members); },
  });
  const field = all(root, n => n.tag === "input" && n.type === "text")[0];
  field.value = "4";
  await button(root, "Look up campaign").events.get("click")();
  button(root, "Select all candidates").click();
  const boxes = all(all(root, n => n.className === "party-roster")[0], n => n.tag === "input");
  boxes[1].checked = false; boxes[1].events.get("change")();
  await button(root, "Import selected").events.get("click")();
  assert.equal(imported[0].length, 1);
  assert.equal(imported[0][0].providerCharacterId, "1");
  assert.equal(imported[0][0].providerCampaignId, "4");
});

test("WG candidate selection is review-only and never changes the pregen party", async t => {
  withDom(t);
  const saved = [];
  const root = openPartySetup({ snapshot: { tree: [{ kind: "pc", pageId: "pc", title: "Pregen" }] },
    moduleTitle: "Adventure", onBack() {}, onContinue: ids => saved.push(ids),
    lookupWgRoster: async () => ({ characters: [{ id: "1", name: "Ash" }, { id: "2", name: "Ash" }] }),
  });
  const field = all(root, n => n.tag === "input" && n.type === "text")[0];
  field.value = "42";
  await button(root, "Look up campaign").events.get("click")();
  const results = all(root, n => n.className === "party-roster")[0];
  const boxes = all(results, n => n.tag === "input");
  assert.equal(boxes.length, 2);
  button(root, "Select all candidates").click();
  assert.ok(boxes.every(b => b.checked));
  boxes[0].checked = false; boxes[0].events.get("change")();
  assert.match(results.textContent, /1 candidate selected/);
  assert.equal(button(root, "Import selected").disabled, true);
  button(root, "Save AMBA pregen party").click();
  assert.deepEqual(saved, [["pc"]]);
  field.events.get("input")();
  assert.equal(results.textContent, "");
});

test("challenge view preserves canonical identity, live actor/session and disposition commands", t => {
  withDom(t);
  const root = new NodeDouble("section");
  let campaign = { sessions: [], outcomes: [] }, busy = false, actor = { actor: "Party", pcId: null };
  const calls = [], resets = [], logs = [];
  const render = createChallengeRenderer({
    published: { getPage: id => id === "room" ? { challenges: [table, second] } : id === "other" ? { challenges: [table] } : null },
    getCampaign: () => campaign, isBusy: () => busy, getActor: () => actor,
    mutate: (command, message, after) => calls.push({ command, message, after }),
    afterRecord: id => resets.push(id), renderHistory: (_, id) => logs.push(id),
  });
  render(root, "room");
  assert.equal(button(root, "Skip").disabled, true);
  button(root, "Skip").click(); assert.equal(calls.length, 0);
  campaign = { sessions: [session], outcomes: [] };
  root.replaceChildren(); render(root, "room");
  button(root, "Second check").click();
  assert.equal(button(root, "Second check").getAttribute("aria-pressed"), "true");
  actor = { actor: "Kota", pcId: "pc" };
  const success = button(root, "SuccessSpoken route");
  assert.equal(success.getAttribute("aria-label"), "Success");
  assert.equal(success.getAttribute("aria-describedby"), "gm-degree-description-success");
  assert.equal(success.children[1].id, "gm-degree-description-success");
  assert.equal(all(root, child => child.className === "gm-check-history").length, 1);
  busy = true; success.click(); assert.equal(calls.length, 0);
  busy = false; button(root, "SuccessSpoken route").click();
  assert.equal(calls[0].command.table, second);
  assert.equal(calls[0].command.pageId, "room");
  assert.equal(calls[0].command.sessionId, "s1");
  assert.equal(calls[0].command.actor, "Kota");
  assert.equal(calls[0].command.pcId, "pc");
  assert.equal(calls[0].command.degree, "success");
  assert.equal(calls[0].message, "Kota · Success. Spoken route");
  calls[0].after(); assert.deepEqual(resets, ["room"]);
  actor = { actor: "Party", pcId: null };
  button(root, "Skip").click(); button(root, "Not applicable").click();
  assert.deepEqual(calls.map(c => c.command.type), ["accept", "skip", "notApplicable"]);
  assert.equal(calls[1].command.pcId, null);
  campaign = { sessions: [], outcomes: [] };
  button(root, "FailureNo additional favor").click(); assert.equal(calls.length, 3);
  campaign = { sessions: [session], outcomes: [{ pageId: "room", tableId: "second", actor: "Kota", label: "Success", outcomeText: "Spoken route" }] };
  root.replaceChildren(); render(root, "other");
  root.replaceChildren(); render(root, "room");
  assert.equal(button(root, "Second check").getAttribute("aria-pressed"), "true");
  assert.match(root.textContent, /Recorded · Kota · Success/);
  assert.equal(logs.at(-1), "room");
});

test("history preserves source text and emits correction/removal for the original outcome", t => {
  withDom(t);
  const root = new NodeDouble("section"), calls = [];
  const outcome = { key: "record", pageId: "room", tableId: table.id, table: table.title, actor: "Kota", degree: "success", label: "Success", outcomeText: "Original published text", sessionId: "s1", recordedAt: session.startedAt };
  const campaign = { name: "Campaign", revision: "r1", sessions: [session], outcomes: [outcome, { ...outcome, key: "missing", pageId: "missing" }] };
  const snapshot = { revision: "r1", tree: [], pages: { room: { title: "Room", challenges: [table] } } };
  const mutate = (command, message) => calls.push({ command, message });
  renderOutcomeHistory(root, { snapshot, campaign, mutate }, "room");
  assert.match(root.textContent, /Original published text/);
  button(root, "Failure").click(); button(root, "Remove outcome").click();
  assert.deepEqual(calls.map(c => c.command), [{ type: "correct", key: "record", pageId: "room", table, degree: "failure" }, { type: "remove", key: "record" }]);
  renderOutcomeHistory(root, { snapshot, campaign, mutate });
  assert.match(root.textContent, /Published page missing/);
  assert.equal(all(root, child => child.tag === "button" && child.textContent === "Remove outcome").length, 2);
  const [sessions] = renderSessionHistory({ snapshot, campaign, renderHistory: (host, pageId, sessionId) => renderOutcomeHistory(host, { snapshot, campaign, mutate }, pageId, sessionId) });
  assert.match(sessions.textContent, /Session 1 · Active/);
  assert.match(sessions.textContent, /2 accepted outcomes/);
  assert.match(sessions.textContent, /Outcome history/);
  assert.equal(button(sessions, "Export session 1 chronicle").tag, "button");
});

test("campaign summary keeps root position and historical outcomes, with explicit navigation", t => {
  withDom(t);
  const nodes = [{ id: "root", pageId: "root", kind: "module", title: "Adventure", children: [{ id: "room", pageId: "room", kind: "container", title: "Room" }] }];
  const calls = [];
  const [places, timeline] = renderCampaignView({
    snapshot: { tree: nodes, pages: { root: { title: "Adventure" }, room: { title: "Room" } } },
    campaign: { lastPageId: "root", outcomes: [{ pageId: "room", actor: "Party", label: "Success", recordedAt: session.startedAt }] },
    story: [], navigation: nodes, openPageFromCampaign: id => calls.push(id),
  });
  assert.equal(all(places, node => node.className === "place-card").length, 2);
  assert.equal(calls.length, 0);
  assert.match(timeline.textContent, /Room · Success/);
  all(places, node => node.tag === "button")[0].click();
  assert.deepEqual(calls, ["room"]);
});

test("lazy tree branches read the live current location, render once and delegate selection", t => {
  withDom(t);
  const nodes = [{ id: "a", title: "Act", children: [{ id: "b", title: "Scene", children: [{ id: "c", title: "Closed", children: [{ id: "d", title: "Nested", children: [{ id: "room", pageId: "room", title: "Hollow", areaCode: "E2", typeKey: "subscene" }] }] }] }] }];
  let current = null;
  const clicks = [];
  const tree = renderStoryTree(nodes, { published: { artifactsFor: () => [1, 2] }, pages: { room: {} }, forceOpen: false, getCurrentId: () => current, resumePage: null, onChoose: (node, choice) => clicks.push([node.pageId, choice.dataset.pageId]) });
  assert.equal(all(tree, node => node.tag === "button").length, 0);
  const branch = all(tree, node => node.tag === "details").at(-1);
  assert.equal(branch.open, false);
  current = "room";
  branch.open = true; branch.events.get("toggle")(); branch.events.get("toggle")();
  const room = button(tree, "E2 Hollow (2)");
  assert.equal(room.dataset.node, "subscene");
  room.click();
  assert.deepEqual(clicks, [["room", "room"]]);
});

test("encounter composition delegates media and contextual artifacts without mutation", t => {
  withDom(t);
  const calls = [];
  const data = { title: "Room", subtitle: "Social" };
  const [subtitle, columns] = renderEncounterView(data, "room", {
    media: { render: (_, d) => calls.push(["media", d]), decorateNarrative: content => calls.push(["narration", content]) },
    viewer: { narrativeOptions: id => { calls.push(["options", id]); return { baseUrl: "https://amba.example" }; }, mount: (host, id) => calls.push(["mount", host.className, id]) },
  });
  assert.equal(subtitle.textContent, "Social");
  assert.deepEqual(columns.children.map(node => node.className), ["gm-narrative-pane", "gm-mechanics-pane"]);
  assert.deepEqual(calls, [["media", data], ["options", "room"], ["narration", null], ["mount", "gm-mechanics-pane", "room"]]);
});

test("reference index excludes embedded copies, includes shortcuts and deduplicates backlinks", t => {
  withDom(t);
  const anchor = (id, owner = null) => ({ getAttribute: name => name === "data-node-id" ? id : null, textContent: id, closest: () => owner ? { getAttribute: () => owner } : null });
  const html = { outer: [anchor("npc"), anchor("npc"), anchor("other", "narrative")], inner: [anchor("other")] };
  document.createElement = tag => {
    assert.equal(tag, "template");
    const template = { content: { querySelectorAll: () => html[template.innerHTML] || [] } };
    return template;
  };
  const pages = { room: { bodyHtml: "outer" }, narrative: { bodyHtml: "inner" }, npc: {}, other: {}, shortcut: { gmArtifact: { resolvedSource: { id: "npc" } } } };
  const tree = [{ id: "room", pageId: "room", title: "Room", kind: "container", children: [{ id: "narrative", title: "Narrative", kind: "narrative" }, { id: "shortcut", title: "Shortcut", kind: "artifact" }] }];
  const graph = createReferenceIndex({ tree, pages }, { getPage: id => pages[id] }, (_, id) => ({ kind: "internal", id }));
  assert.deepEqual([...graph.references.get("room").keys()], ["npc"]);
  assert.deepEqual([...graph.references.get("narrative").keys()], ["other"]);
  assert.deepEqual([...graph.backlinks.get("npc")], ["room", "shortcut"]);
  assert.deepEqual(graph.narrativeIdsByOwner.get("room"), ["narrative"]);
  assert.equal(graph.breadcrumb.get("shortcut"), "Room / Shortcut");
});


test("integrated check region records only the supplied canonical owner IDs", t => {
  withDom(t);
  const root = new NodeDouble("section"), calls = [], historyArgs = [];
  const render = createChallengeRenderer({
    published: { getPage: () => ({ challenges: [table, second] }) },
    getCampaign: () => ({ sessions: [session], outcomes: [] }),
    isBusy: () => false, getActor: () => ({ actor: "Party", pcId: null }),
    mutate: command => calls.push(command), afterRecord: () => {}, renderHistory: (...args) => historyArgs.push(args.slice(1)),
  });
  render(root, "room", { tableIds: [second.id], heading: "Record this challenge" });
  assert.match(root.textContent, /Record this challenge/);
  assert.match(root.textContent, /Not yet recorded/);
  assert.equal(all(root, n => n.tag === "button" && n.textContent === table.title).length, 0);
  button(root, "SuccessSpoken route").click();
  assert.equal(calls[0].table, second);
  assert.equal(calls[0].pageId, "room");
  assert.deepEqual(historyArgs.at(-1), ["room", null, [second.id]]);
  render(root, "room", { tableIds: [] });
  assert.equal(all(root, n => n.tag === "button").length, 0);
});

test("integrated history excludes unrelated checks without changing the full location history", t => {
  withDom(t);
  const root = new NodeDouble("section"), calls = [];
  const row = { key: "r1", pageId: "room", tableId: table.id, table: table.title, actor: "Party", degree: "success", label: "Success", outcomeText: "Spoken route", sessionId: "s1", recordedAt: session.startedAt };
  const campaign = { revision: "r1", sessions: [session], outcomes: [row, { ...row, key: "r2", tableId: second.id, table: second.title }] };
  const snapshot = { revision: "r1", tree: [], pages: { room: { title: "Room", challenges: [table, second] } } };
  const options = { snapshot, campaign, mutate: command => calls.push(command) };
  renderOutcomeHistory(root, options, "room", null, [second.id]);
  assert.doesNotMatch(root.textContent, /Responding to the Shades/);
  assert.match(root.textContent, /Second check/);
  button(root, "Remove outcome").click();
  assert.deepEqual(calls, [{ type: "remove", key: "r2" }]);
  renderOutcomeHistory(root, options, "room");
  assert.equal(all(root, child => child.tag === "button" && child.textContent === "Remove outcome").length, 2);
});
