import { test } from "node:test";
import assert from "node:assert/strict";
import { indexPublishedAdventure } from "../public/src/domain/published-adventure.js";

const artifact = { id: "map", typeKey: "map", payload: { pins: [{ x: 1, y: 2 }] } };
const snapshot = {
  contractVersion: 2,
  tree: [{ id: "module", kind: "module", children: [
    { id: "index", kind: "section", children: [{ id: "index-map", kind: "artifact", pageId: "map" }] },
    { id: "scene", kind: "container", children: [
      { id: "map", kind: "artifact", pageId: "map", typeKey: "map" },
      { id: "legacy", kind: "artifact", pageId: "legacy", typeKey: "challenge" },
      { id: "missing", kind: "artifact", pageId: "missing" },
      { id: "encounter", kind: "container", children: [{ id: "item", kind: "artifact", pageId: "item" }] },
    ] },
  ] }],
  pages: {
    map: { title: "Map", gmArtifact: artifact, bodyHtml: "<p>map</p>" },
    legacy: { title: "Legacy", bodyHtml: "<p>legacy</p>" },
    item: { title: "Item", typeKey: "item", gmArtifact: { id: "item", typeKey: "item", payload: { quantity: 2 } } },
    orphan: { title: "Orphan", gmArtifact: { id: "orphan", payload: {} } },
  },
};
test("published artifacts are indexed once at their actual tree owner", () => {
  const index = indexPublishedAdventure(snapshot);
  assert.equal(index.contractVersion, 2);
  assert.deepEqual(index.artifactDataCoverage, { available: 2, total: 3 });
  assert.deepEqual(index.artifactsFor("scene").map(x => x.id), ["map", "legacy"]);
  assert.deepEqual(index.artifactsFor("encounter").map(x => x.id), ["item"]);
  assert.deepEqual(index.artifactsFor("module"), []);
  assert.equal(index.getArtifact("map").data, artifact);
  assert.equal(index.getArtifact("orphan"), null);
  assert.equal(index.getArtifact("missing"), null);
  assert.equal(index.getArtifact("legacy").data, null);
  assert.equal(index.getPage("legacy").bodyHtml, "<p>legacy</p>");
});
test("legacy and malformed snapshots retain fallback or fail explicitly", () => {
  assert.equal(indexPublishedAdventure({ ...snapshot, contractVersion: undefined }).contractVersion, 1);
  assert.throws(() => indexPublishedAdventure({ tree: [], pages: [] }), /Invalid published adventure/);
});

test("legacy implicit artifact IDs and owner page IDs remain accessible", () => {
  const legacy = { tree: [{ kind: "module", id: "mod", children: [
    { kind: "container", pageId: "scene", children: [{ kind: "artifact", id: "legacy", typeKey: "challenge" }] },
  ] }], pages: { legacy: { title: "Legacy check", bodyHtml: "<p>Complete challenge</p>" } } };
  const index = indexPublishedAdventure(legacy);
  assert.deepEqual(index.artifactDataCoverage, { available: 0, total: 1 });
  assert.deepEqual(index.artifactsFor("scene").map(entry => entry.id), ["legacy"]);
  assert.equal(index.getArtifact("legacy").page.bodyHtml, "<p>Complete challenge</p>");
});
