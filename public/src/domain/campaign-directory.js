const storyContainerTypes = new Set(["act", "scene", "subscene", "encounter", "folder"]);

function walk(nodes, visit, ancestors = []) {
  for (const node of nodes || []) {
    if (!node || typeof node !== "object") continue;
    visit(node, ancestors);
    walk(node.children, visit, [...ancestors, node]);
  }
}

function idOf(node) {
  return typeof node.pageId === "string" ? node.pageId : typeof node.id === "string" ? node.id : "";
}

/** Campaign-wide published directories. Navigation here does not move play position. */
export function campaignDirectory(snapshot) {
  const npcs = [];
  const pcs = [];
  const shops = [];
  const mail = [];
  const sidequests = [];
  const storylines = [];
  const clues = [];
  const seen = new Set();
  function add(list, node, kind) {
    const id = idOf(node);
    if (!id || seen.has(kind + ":" + id)) return;
    seen.add(kind + ":" + id);
    list.push({ id, title: node.title || id, kind });
  }
  walk(snapshot?.tree, node => {
    if (node.kind === "npc") add(npcs, node, "npc");
    else if (node.kind === "pc") add(pcs, node, "pc");
    else if (node.kind === "sidequest") add(sidequests, node, "sidequest");
    else if (node.kind === "artifact" && (node.typeKey === "shop" || snapshot.pages?.[idOf(node)]?.typeKey === "shop")) add(shops, node, "shop");
    else if (node.kind === "artifact" && (node.typeKey === "mail" || snapshot.pages?.[idOf(node)]?.typeKey === "mail")) add(mail, node, "mail");
  });
  const extraStorylines = Array.isArray(snapshot?.storylines) ? snapshot.storylines : [];
  const extraClues = Array.isArray(snapshot?.clues) ? snapshot.clues : [];
  for (const row of extraStorylines) {
    if (row && typeof row.id === "string" && typeof row.title === "string") storylines.push({ id: row.id, title: row.title, kind: "storyline", containerId: row.containerId || null });
  }
  for (const row of extraClues) {
    if (row && typeof row.id === "string" && typeof row.title === "string") clues.push({ id: row.id, title: row.title, kind: "clue", containerId: row.containerId || null });
  }
  return { npcs, pcs, shops, mail, sidequests, storylines, clues };
}

export function recordsForContainer(directory, containerId, { includeDescendants = false, descendantIds = [] } = {}) {
  const allowed = new Set(includeDescendants ? [containerId, ...descendantIds] : [containerId]);
  function filter(list) {
    return list.filter(row => !row.containerId || allowed.has(row.containerId));
  }
  if (!containerId) {
    return {
      storylines: directory.storylines,
      clues: directory.clues,
    };
  }
  return {
    storylines: filter(directory.storylines),
    clues: filter(directory.clues),
  };
}

export { storyContainerTypes };
