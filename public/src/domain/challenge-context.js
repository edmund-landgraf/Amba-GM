import { availableDegrees } from "./outcomes.js";

// IDs and source container metadata differ between an artifact projection and
// its enclosing encounter. Compare only the complete published check definition.
// Do not infer equivalence from titles, skill names, DCs or ordinal positions alone.
function definitionKey(table) {
  if (typeof table?.id !== "string" || !table.id || typeof table.title !== "string" ||
      !table.title.trim() || !Number.isSafeInteger(table.check?.dc) || table.check.dc <= 0) return null;
  if (table.check.dcLabel != null && typeof table.check.dcLabel !== "string") return null;
  if (table.effect != null && (typeof table.effect !== "object" || Array.isArray(table.effect) ||
      Object.keys(table.effect).some(key => !["kind", "save", "damage", "halfOnSuccess"].includes(key)))) return null;
  if (!table.degrees || typeof table.degrees !== "object" || Array.isArray(table.degrees) ||
      Object.keys(table.degrees).some(key => !["criticalSuccess", "success", "failure", "criticalFailure"].includes(key) ||
        typeof table.degrees[key] !== "string" || !table.degrees[key].trim())) return null;
  const degrees = availableDegrees(table);
  if (!degrees.length || !Array.isArray(table.check.skills ?? []) ||
      (table.check.skills ?? []).some(skill => typeof skill !== "string" || !skill.trim())) return null;
  return JSON.stringify([
    table.title, table.check.dc, table.check.dcLabel ?? null,
    [...(table.check.skills ?? [])].sort(),
    degrees.map(degree => [degree, table.degrees[degree]]),
    table.effect?.kind ?? null, table.effect?.save ?? null,
    table.effect?.damage ?? null, table.effect?.halfOnSuccess ?? null,
  ]);
}

// Return actual owner check objects, never artifact IDs or invented definitions.
// A duplicate signature in either collection is ambiguous and remains consult-only.
export function matchCanonicalChecks(ownerChecks, documentChecks) {
  const owner = Array.isArray(ownerChecks) ? ownerChecks : [];
  const docs = Array.isArray(documentChecks) ? documentChecks : [];
  const groups = new Map(), counts = new Map(), ids = new Map(), docIds = new Map();
  for (const table of owner) {
    if (table?.id) ids.set(table.id, (ids.get(table.id) || 0) + 1);
    const key = definitionKey(table);
    if (key !== null) groups.set(key, [...(groups.get(key) || []), table]);
  }
  for (const table of docs) {
    if (table?.id) docIds.set(table.id, (docIds.get(table.id) || 0) + 1);
    const key = definitionKey(table);
    if (key !== null) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const matches = [], unmatched = [];
  for (const table of docs) {
    const key = definitionKey(table);
    const candidates = key === null ? [] : groups.get(key) || [];
    if (candidates.length === 1 && counts.get(key) === 1 && ids.get(candidates[0].id) === 1 && docIds.get(table.id) === 1) matches.push(candidates[0]);
    else unmatched.push(table);
  }
  return { matches, unmatched };
}
