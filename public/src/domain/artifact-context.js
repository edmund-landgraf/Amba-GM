const groups = [
  ["map", "Maps", ["map"]],
  ["challenge", "Challenges", ["challenge"]],
  ["creatures", "Creatures", ["monster_block"]],
  ["hazard", "Hazards", ["trap"]],
  ["tables", "Random tables", ["random_table"]],
  ["objectives", "Checklists", ["checklist"]],
  ["rewards", "Rewards", ["treasure", "item"]],
  ["handouts", "Handouts", ["handout", "letter"]],
  ["documents", "Documents", ["article", "page", "sidebar", "narrative", "image", "pdf", "shop", "mail"]],
];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function effectiveType(entry) {
  return entry.data?.resolvedSource?.typeKey || entry.page?.metadata?.shortcutSourceTypeKey || entry.typeKey;
}

/** Follow published shortcut targets. Cycles and missing targets stay readable, not inferred. */
export function resolveShortcut(entry, getArtifact, seen = new Set()) {
  if (!entry) return { ok: false, reason: "missing" };
  const targetId = entry.data?.resolvedSource?.id || entry.page?.metadata?.shortcutTargetId;
  const isShortcut = entry.typeKey === "shortcut" || entry.data?.typeKey === "shortcut" || Boolean(targetId && entry.typeKey === "shortcut");
  if (entry.data?.broken || entry.page?.metadata?.shortcutBroken) return { ok: false, reason: "missing", entry };
  if (!isShortcut || !targetId) return { ok: true, entry };
  if (seen.has(entry.id)) return { ok: false, reason: "cycle", entry };
  seen.add(entry.id);
  const next = typeof getArtifact === "function" ? getArtifact(targetId) : null;
  if (!next) return { ok: false, reason: "missing", entry };
  return resolveShortcut(next, getArtifact, seen);
}
export function groupArtifacts(entries) {
  const result = [];
  const used = new Set();
  for (const [key, title, types] of groups) {
    const items = entries.filter(entry => types.includes(effectiveType(entry)));
    if (items.length) {
      result.push({ key, title, items });
      items.forEach(item => used.add(item.id));
    }
  }
  const other = entries.filter(entry => !used.has(entry.id));
  if (other.length) result.push({ key: "other", title: "Other", items: other });
  return result;
}
export function artifactContext(index, pageId) {
  const entries = index.artifactsFor(pageId);
  const placement = index.getPage(pageId)?.metadata?.mapPlacement;
  if (typeof placement?.mapArtifactId === "string" && !entries.some(entry => entry.id === placement.mapArtifactId)) {
    const map = index.getArtifact(placement.mapArtifactId);
    if (map && effectiveType(map) === "map") entries.push({ ...map, inherited: true });
  }
  return entries;
}

/** Published resources at this location, without inferring a combat roster. */
export function encounterResources(index, pageId, npcIds = []) {
  const ids = new Set();
  const rows = [];
  function add(id, kind, title) {
    if (!id || ids.has(id)) return;
    ids.add(id);
    rows.push({ id, kind, title: title || id });
  }
  for (const entry of index.artifactsFor(pageId)) {
    const type = effectiveType(entry);
    if (type === "monster_block" || type === "trap") add(entry.id, type === "trap" ? "Hazard" : "Creature", entry.title);
  }
  for (const id of npcIds) {
    const page = index.getPage(id);
    if (page) add(id, "NPC", page.title);
  }
  return rows;
}
const referenceTones = { a: "artifact", c: "place", pc: "pc", npc: "npc", sq: "sidequest" };
/** Authored module paths name the thing a GM must spot while reading aloud. */
export function referenceTone(href) {
  const match = String(href || "").match(/\/m\/[^/?#]+\/(a|c|pc|npc|sq)(?=\/)/i);
  return match ? referenceTones[match[1].toLowerCase()] : "";
}
const nodeTones = { npc: "npc", pc: "pc", sidequest: "sidequest", artifact: "artifact", container: "place" };
/** Page ids to scan colors, from the published tree. Path tone wins when both exist. */
export function referenceToneIndex(tree) {
  const tones = new Map();
  function walk(nodes) {
    for (const node of nodes || []) {
      if (!node || typeof node !== "object") continue;
      const id = typeof node.pageId === "string" ? node.pageId : typeof node.id === "string" ? node.id : "";
      const tone = nodeTones[node.kind] || "";
      if (id && tone && !tones.has(id)) tones.set(id, tone);
      walk(node.children);
    }
  }
  walk(tree);
  return tones;
}
/** Only current-module authored links and this publication's exact node URLs resolve internally. */
export function classifyReference(href, nodeId, snapshot, readerUrl, baseUrl) {
  const exists = id => uuid.test(id || "") && Object.hasOwn(snapshot.pages, id);
  let url, base, reader;
  try {
    base = new URL(baseUrl);
    reader = new URL(readerUrl, base);
    if (href) url = new URL(href, base);
  } catch { return { kind: "unavailable" }; }
  if (url && !["https:", "http:"].includes(url.protocol)) return { kind: "unavailable" };
  const authored = url?.pathname.match(/^\/m\/([^/]+)\/(?:a|c|pc|npc|sq)\/([^/]+)\/?$/i);
  if (authored && url.origin === base.origin) {
    if (authored[1] === snapshot.moduleId && exists(authored[2])) return { kind: "internal", id: authored[2] };
    return { kind: "unavailable" };
  }
  const root = reader.pathname.replace(/\/$/, "");
  if (url && url.origin === reader.origin && url.pathname.startsWith(root + "/")) {
    const match = url.pathname.slice(root.length).match(/^\/[np]\/([^/]+)\/?$/);
    return match && exists(match[1]) ? { kind: "internal", id: match[1] } : { kind: "unavailable" };
  }
  if (exists(nodeId) && (!url || url.origin === base.origin)) return { kind: "internal", id: nodeId };
  if (href?.startsWith("#")) return { kind: "unavailable" };
  if (url && !url.username && !url.password &&
      (url.protocol === "https:" || url.origin === base.origin)) return { kind: "external", href: url.href };
  return { kind: "unavailable" };
}
export function safeMediaUrl(value, baseUrl) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const base = new URL(baseUrl);
    const url = new URL(value, base);
    if (url.username || url.password) return null;
    return url.protocol === "https:" || (url.protocol === "http:" && url.origin === base.origin) ? url.href : null;
  } catch { return null; }
}
/** Each supported random table must cover the die exactly once. Reject ambiguous ranges. */
export function randomTableRows(labels, die) {
  const match = /^1?d(\d{1,4})$/i.exec(String(die || "").trim());
  const sides = match ? Number(match[1]) : 0;
  if (sides < 2 || sides > 1000 || !Array.isArray(labels)) return null;
  const lookup = Array(sides).fill(-1);
  for (const [i, label] of labels.entries()) {
    const range = /^\s*(\d+)(?:\s*[-–—]\s*(\d+))?\s*$/.exec(label);
    if (!range) return null;
    const first = Number(range[1]), last = Number(range[2] || range[1]);
    if (first < 1 || last > sides || first > last) return null;
    for (let roll = first; roll <= last; roll++) {
      if (lookup[roll - 1] !== -1) return null;
      lookup[roll - 1] = i;
    }
  }
  return lookup.includes(-1) ? null : lookup;
}
