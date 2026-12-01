import test from "node:test";
import assert from "node:assert/strict";
import { matchCanonicalChecks } from "../public/src/domain/challenge-context.js";

const canonical = { id: "encounter-check", title: "Responding to the Shades", check: { dc: 17, dcLabel: "DC 17", skills: ["Diplomacy", "Nature", "Religion"] }, degrees: { criticalSuccess: "Extra information", success: "Spoken route", failure: "No favor", criticalFailure: "Suspicion" }, source: { containerId: "encounter" }, effect: { kind: "story" } };
const doc = { ...canonical, id: "artifact-check", source: { containerId: "artifact" } };

test("matches complete definitions, returns only the canonical owner object", () => {
  const result = matchCanonicalChecks([canonical], [doc]);
  assert.deepEqual(result, { matches: [canonical], unmatched: [] });
  assert.equal(result.matches[0], canonical);
  assert.equal(matchCanonicalChecks([canonical], [{ ...doc, check: { ...doc.check, skills: ["Religion", "Diplomacy", "Nature"] } }]).matches[0], canonical);
});
test("never matches titles, IDs, DCs or skill names alone", () => {
  for (const changed of [
    { ...doc, id: canonical.id, degrees: { ...doc.degrees, success: "Different" } },
    { ...doc, check: { ...doc.check, dc: 18 } },
    { ...doc, check: { ...doc.check, skills: ["Deception"] } },
    { ...doc, effect: { kind: "damage", damage: "2d6" } },
    { ...doc, title: "Different check" },
  ]) assert.deepEqual(matchCanonicalChecks([canonical], [changed]), { matches: [], unmatched: [changed] });
});
test("ambiguous duplicates and malformed or absent data remain read-only", () => {
  assert.equal(matchCanonicalChecks([canonical, { ...canonical, id: "other" }], [doc]).matches.length, 0);
  assert.equal(matchCanonicalChecks([canonical, { ...canonical, title: "Different" }], [doc]).matches.length, 0);
  assert.equal(matchCanonicalChecks([canonical], [doc, { ...doc, id: "second" }]).matches.length, 0);
  assert.deepEqual(matchCanonicalChecks(undefined, undefined), { matches: [], unmatched: [] });
  assert.equal(matchCanonicalChecks([canonical], [doc, { ...doc, title: "Other document check" }]).matches.length, 0);
  assert.deepEqual(matchCanonicalChecks([canonical], [{ id: "bad" }]), { matches: [], unmatched: [{ id: "bad" }] });
});
test("a partial match never grants write access to unmatched definitions", () => {
  const other = { ...doc, id: "unmatched", check: { ...doc.check, dc: 18 } };
  assert.deepEqual(matchCanonicalChecks([canonical], [other, doc]), { matches: [canonical], unmatched: [other] });
});

test("malformed or extended definitions cannot silently match a canonical check", () => {
  for (const changed of [
    { ...doc, check: { ...doc.check, dc: 0 } },
    { ...doc, check: { ...doc.check, dc: 17.5 } },
    { ...doc, degrees: { ...doc.degrees, other: "Unrecognized result" } },
    { ...doc, degrees: { ...doc.degrees, criticalFailure: "" } },
    { ...doc, effect: { ...doc.effect, unknown: true } },
  ]) assert.equal(matchCanonicalChecks([canonical], [changed]).matches.length, 0);
});
