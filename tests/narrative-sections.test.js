import test from "node:test";
import assert from "node:assert/strict";
import { planNarrativeSections } from "../public/src/pages/play/narrative-sections.js";

const h = (level, label, unsafe = false) => ({ level, label, unsafe });
const body = null;

test("Freshwater Hollow: seven ordered sections keep the title and intro outside; nested headings stay in their phase", () => {
  const names = ["Arrival at the spring", "The warning against fire", "Speaking with the Shades", "Passage granted", "Provocation and escalation", "Searching the hollow", "The Springstone Cache"];
  const entries = [h(2, "The Freshwater Hollow"), body, ...names.flatMap((name, i) => i === 2 ? [h(3, name), body, h(4, "Responses"), body] : [h(3, name), body])];
  const plan = planNarrativeSections(entries);
  assert.deepEqual(plan.map(section => section.label), names);
  assert.equal(plan[0].start, 2);
  assert.deepEqual(plan[2], { start: 6, end: 10, label: names[2] });
  assert.equal(plan.at(-1).end, entries.length);
  assert.deepEqual(plan.flatMap(section => Array.from({ length: section.end - section.start }, (_, i) => section.start + i)), entries.slice(2).map((_, i) => i + 2));
});

test("repeated top-level headings and duplicate labels are not merged", () => {
  assert.deepEqual(planNarrativeSections([body, h(2, "Same"), body, h(3, "Nested"), h(2, "Same")]), [
    { start: 1, end: 4, label: "Same" }, { start: 4, end: 5, label: "Same" },
  ]);
});

test("short, ambiguous or unsafe heading structures keep full narrative", () => {
  for (const entries of [null, [], [body], [h(3, "Only")], [h(2, "Title"), h(4, "Nested"), h(3, "One"), h(3, "Two")],
    [h(3, "One"), h(2, "Late title"), h(3, "Two")], [h(3, "One"), h(3, "")],
    [h(3, "One"), h(3, "Two", true)], [h(3, "One"), h(3, 123)], [h(7, "Bad"), h(7, "Bad")]]) {
    assert.equal(planNarrativeSections(entries), null);
  }
});
