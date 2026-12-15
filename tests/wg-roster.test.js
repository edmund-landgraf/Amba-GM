import { test } from "node:test";
import assert from "node:assert/strict";
import { readWgRosterPreview } from "../public/src/domain/wg-roster.js";

test("roster preview keeps display fields and drops anything else", () => {
  const rows = readWgRosterPreview({
    campaignId: 4,
    characters: [
      { id: "12", name: "Ada", level: 3, ancestry: "Human", className: "Fighter", notes: "secret" },
      { id: "", name: "Nameless" },
    ],
  });
  assert.deepEqual(rows, [
    { id: "12", name: "Ada", level: 3, ancestry: "Human", className: "Fighter" },
  ]);
  assert.equal(JSON.stringify(rows).includes("secret"), false);
});

test("roster preview rejects a payload that is not a character list", () => {
  assert.equal(readWgRosterPreview({ characters: { id: "1" } }), null);
  assert.equal(readWgRosterPreview(null), null);
});

test("roster preview deduplicates IDs while retaining distinct same-name candidates", () => {
  const rows = readWgRosterPreview({ characters: [
    { id: "1", name: "Ash" }, { id: " 1 ", name: "Ash" }, { id: "2", name: "Ash" },
  ] });
  assert.deepEqual(rows.map(row => row.id), ["1", "2"]);
});
