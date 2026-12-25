import test from "node:test";
import assert from "node:assert/strict";
import { projectAuthoredChoices, projectCheckChoices, publishedArtifactChoices } from "../public/src/domain/authored-choices.js";

test("projects authored labels and text without requiring game-system degrees", () => {
  const group = { id: "gate", title: "Gate response", choices: [
    { id: "open", label: "Open the gate", text: "The guards step aside." },
    { id: "refuse", label: "Refuse", text: "The gate remains shut." },
  ] };
  const projected = projectAuthoredChoices(group);
  assert.deepEqual(projected, group);
  assert.notEqual(projected.choices[0], group.choices[0]);
});

test("rejects ambiguous or incomplete authored choices", () => {
  const choice = { id: "a", label: "A", text: "Result" };
  for (const choices of [[], [choice, choice], [{ ...choice, text: " " }], [null]]) {
    assert.equal(projectAuthoredChoices({ id: "group", title: "Group", choices }), null);
  }
  assert.equal(projectAuthoredChoices({ title: "Group", choices: [choice] }), null);
});

test("adapts only published PF2e degrees and preserves their command IDs", () => {
  const table = { id: "check", title: "Climb", degrees: { success: "You climb.", failure: "You fall.", other: "Ignore" } };
  assert.deepEqual(projectCheckChoices(table), {
    id: "check", title: "Climb", choices: [
      { id: "success", label: "Success", text: "You climb." },
      { id: "failure", label: "Failure", text: "You fall." },
    ],
  });
  assert.equal(projectCheckChoices({ id: "check", title: "Climb", degrees: {} }), null);
});

test("previews explicit published choices and resolved shortcuts without inventing data", () => {
  const source = { id: "decision", title: "Gate", payload: {
    gmChoices: { version: 1, choices: [{ id: "open", label: "Open", deliveryText: "The gate opens." }] },
  } };
  const expected = { id: "decision", title: "Gate", choices: [{ id: "open", label: "Open", text: "The gate opens." }] };
  assert.deepEqual(publishedArtifactChoices({ data: source }), expected);
  assert.deepEqual(publishedArtifactChoices({ data: { id: "shortcut", resolvedSource: source } }), expected);
  assert.equal(publishedArtifactChoices({ data: { ...source, broken: true } }), null);
  assert.equal(publishedArtifactChoices({ data: { ...source, payload: { gmChoices: { version: 2, choices: [] } } } }), null);
  assert.equal(publishedArtifactChoices({ data: { ...source, payload: { text: "Open the gate" } } }), null);
  assert.equal(publishedArtifactChoices({ data: { ...source, payload: { gmChoices: { version: 1, choices: [{ id: "open", label: "Open" }] } } } }), null);
});
