const containerTypes = new Set(["act", "scene", "subscene", "encounter", "folder"]);

function walk(nodes, visit) {
  for (const node of nodes || []) {
    if (!node || typeof node !== "object") continue;
    visit(node);
    walk(node.children, visit);
  }
}

function findNode(nodes, pageId) {
  let found = null;
  walk(nodes, node => {
    if (!found && node.pageId === pageId) found = node;
  });
  return found;
}

/** Direct artifact rows only — never descendant totals. */
export function directArtifactCount(node) {
  return (node?.children || []).filter(child => child?.kind === "artifact").length;
}

export function childContainerCounts(node) {
  const children = node?.children || [];
  return {
    subscenes: children.filter(child => child?.kind === "container" && child.typeKey === "subscene").length,
    encounters: children.filter(child => child?.kind === "container" && child.typeKey === "encounter").length,
    scenes: children.filter(child => child?.kind === "container" && child.typeKey === "scene").length,
    acts: children.filter(child => child?.kind === "container" && child.typeKey === "act").length,
  };
}

/** Recorded vs available authored facts at this node only. Never a percentage. */
export function progressCounts({ authored = 0, recorded = 0 }) {
  const available = Number.isInteger(authored) && authored >= 0 ? authored : 0;
  const done = Number.isInteger(recorded) && recorded >= 0 ? Math.min(recorded, available) : 0;
  return { recorded: done, available };
}

export function containerKind(node) {
  if (node?.kind === "module") return "campaign";
  if (node?.kind === "container" && containerTypes.has(node.typeKey)) return node.typeKey;
  return "";
}

export function dashboardFor(tree, pageId, { authoredFacts = 0, recordedFacts = 0 } = {}) {
  const node = findNode(tree, pageId);
  if (!node) return null;
  const kind = containerKind(node);
  if (!kind) return null;
  const children = childContainerCounts(node);
  return {
    kind,
    title: node.title || pageId,
    areaCode: node.areaCode || "",
    directArtifacts: directArtifactCount(node),
    children,
    progress: progressCounts({ authored: authoredFacts, recorded: recordedFacts }),
    rosterAtRoot: kind === "campaign",
  };
}

export function headingJumpTargets(htmlDocument) {
  if (!htmlDocument?.querySelectorAll) return [];
  return [...htmlDocument.querySelectorAll("h1,h2,h3,h4,h5,h6")].flatMap((heading, index) => {
    const label = String(heading.textContent || "").replace(/\s+/g, " ").trim();
    if (!label) return [];
    const id = heading.id || ("gm-heading-" + index);
    return [{ id, label, level: Number(heading.localName[1]) }];
  });
}
