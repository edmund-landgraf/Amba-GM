import { test } from "node:test";
import assert from "node:assert/strict";
import { artifactContext, encounterResources, classifyReference, effectiveType, groupArtifacts, randomTableRows, referenceTone, referenceToneIndex, safeMediaUrl } from "../public/src/domain/artifact-context.js";

const moduleId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const missing = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const base = "https://amba.example";
const reader = base + "/syndicate/full";
const snapshot = { moduleId, pages: { [id]: { title: "Published" } } };

test("encounter resources include only published local creatures, hazards and referenced NPCs", () => {
  const index = {
    artifactsFor: page => page === "room" ? [
      { id: "creature", title: "Guard", typeKey: "monster_block" },
      { id: "hazard", title: "Snare", typeKey: "trap" },
      { id: "loot", title: "Coin", typeKey: "item" },
    ] : [],
    getPage: id => id === "npc" ? { title: "Guide" } : null,
  };
  assert.deepEqual(encounterResources(index, "room", ["npc", "npc", "missing"]), [
    { id: "creature", kind: "Creature", title: "Guard" },
    { id: "hazard", kind: "Hazard", title: "Snare" },
    { id: "npc", kind: "NPC", title: "Guide" },
  ]);
  assert.deepEqual(encounterResources(index, "other"), []);
});

test("only authorized published nodes resolve locally", () => {
  assert.deepEqual(classifyReference("/m/" + moduleId + "/a/" + id + "?view=preview", null, snapshot, reader, base), { kind: "internal", id });
  assert.deepEqual(classifyReference(reader + "/n/" + id, null, snapshot, reader, base), { kind: "internal", id });
  assert.deepEqual(classifyReference(null, id, snapshot, reader, base), { kind: "internal", id });
  assert.deepEqual(classifyReference("/m/" + moduleId + "/c/" + missing, null, snapshot, reader, base), { kind: "unavailable" });
  assert.deepEqual(classifyReference("/m/" + missing + "/c/" + id, id, snapshot, reader, base), { kind: "unavailable" });
  assert.deepEqual(classifyReference("javascript:alert(1)", id, snapshot, reader, base), { kind: "unavailable" });
  assert.deepEqual(classifyReference("https://2e.aonprd.com/Monsters.aspx?ID=1", null, snapshot, reader, base), { kind: "external", href: "https://2e.aonprd.com/Monsters.aspx?ID=1" });
});
test("reference tone follows the authored path, then the published tree", () => {
  assert.equal(referenceTone("/m/" + moduleId + "/npc/" + id), "npc");
  assert.equal(referenceTone("/m/" + moduleId + "/c/" + id + "?view=preview"), "place");
  assert.equal(referenceTone("/m/" + moduleId + "/pc/" + id), "pc");
  assert.equal(referenceTone("/m/" + moduleId + "/sq/" + id), "sidequest");
  assert.equal(referenceTone("/m/" + moduleId + "/a/" + id), "artifact");
  assert.equal(referenceTone("https://2e.aonprd.com/Monsters.aspx?ID=1"), "");
  const tones = referenceToneIndex([{ kind: "npc", pageId: id, children: [{ kind: "container", id: missing }] }]);
  assert.equal(tones.get(id), "npc");
  assert.equal(tones.get(missing), "place");
});
test("grouping preserves order and resolved shortcuts; unknown types stay accessible", () => {
  const entries = [
    { id: "a", typeKey: "challenge" },
    { id: "b", typeKey: "shortcut", data: { resolvedSource: { typeKey: "item" } } },
    { id: "c", typeKey: "challenge" },
    { id: "d", typeKey: "new_type" },
  ];
  assert.equal(effectiveType(entries[1]), "item");
  assert.deepEqual(groupArtifacts(entries).map(group => [group.key, group.items.map(item => item.id)]), [
    ["challenge", ["a", "c"]], ["rewards", ["b"]], ["other", ["d"]],
  ]);
});
test("inherited maps are added only when published, with no duplication", () => {
  const map = { id: "map", typeKey: "map" };
  const fake = {
    artifactsFor: page => page === "parent" ? [map] : [],
    getPage: () => ({ metadata: { mapPlacement: { mapArtifactId: "map" } } }),
    getArtifact: key => key === "map" ? map : null,
  };
  assert.deepEqual(artifactContext(fake, "room"), [{ ...map, inherited: true }]);
  assert.deepEqual(artifactContext(fake, "parent"), [map]);
  assert.deepEqual(artifactContext({ ...fake, getArtifact: () => null }, "room"), []);
});
test("independent random tables require unambiguous full die coverage", () => {
  assert.deepEqual(randomTableRows(["1–2", "3", "4-6"], "1d6"), [0, 0, 1, 2, 2, 2]);
  assert.deepEqual(randomTableRows(["1", "2"], "d2"), [0, 1]);
  assert.equal(randomTableRows(["1-3", "3-6"], "d6"), null);
  assert.equal(randomTableRows(["1", "3"], "d3"), null);
  assert.equal(randomTableRows(["1", "2+"], "d2"), null);
  assert.equal(randomTableRows(["1", "2"], "2d6"), null);
});
test("media URL safety", () => {
  assert.equal(safeMediaUrl("/uploads/map.webp", base), base + "/uploads/map.webp");
  assert.equal(safeMediaUrl("javascript:alert(1)", base), null);
  assert.equal(safeMediaUrl("data:text/html,hello", base), null);
  assert.equal(safeMediaUrl("https://user:pass@example.test/x", base), null);
  assert.equal(safeMediaUrl("http://example.test/x", base), null);
});
