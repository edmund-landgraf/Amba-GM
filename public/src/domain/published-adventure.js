/** Read-only index over the authorized published snapshot; no authoring requests. */
export function indexPublishedAdventure(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.tree) || !snapshot.pages ||
      typeof snapshot.pages !== "object" || Array.isArray(snapshot.pages)) {
    throw new Error("Invalid published adventure.");
  }
  const artifacts = new Map();
  const byOwner = new Map();
  const seen = new Set();
  function walk(nodes, ownerId = null) {
    for (const node of nodes || []) {
      if (!node || typeof node !== "object") continue;
      const pageId = typeof node.pageId === "string" ? node.pageId : typeof node.id === "string" ? node.id : null;
      const page = pageId && Object.hasOwn(snapshot.pages, pageId) ? snapshot.pages[pageId] : null;
      const isOwner = ["module", "container", "pc", "npc", "sidequest"].includes(node.kind);
      const nextOwner = isOwner ? (pageId ?? ownerId) : ownerId;
      if (node.kind === "artifact" && page && !seen.has(pageId)) {
        // Virtual index entries are aliases, never separate artifacts or owners.
        if (node.id == null || node.id === pageId) {
          seen.add(pageId);
          const data = page.gmArtifact?.id === pageId ? page.gmArtifact : null;
          const entry = { id: pageId, ownerId, typeKey: data?.typeKey ?? node.typeKey ?? page.typeKey,
            title: page.title ?? node.title, data, page };
          artifacts.set(pageId, entry);
          if (ownerId) {
            const list = byOwner.get(ownerId) || [];
            list.push(entry);
            byOwner.set(ownerId, list);
          }
        }
      }
      walk(node.children, nextOwner);
    }
  }
  walk(snapshot.tree);
  const available = [...artifacts.values()].filter(entry => entry.data).length;
  return {
    contractVersion: snapshot.contractVersion ?? 1,
    artifactDataCoverage: { available, total: artifacts.size },
    getArtifact: id => artifacts.get(id) ?? null,
    listArtifacts: () => [...artifacts.values()],
    artifactsFor: ownerId => [...(byOwner.get(ownerId) || [])],
    getPage: id => Object.hasOwn(snapshot.pages, id) ? snapshot.pages[id] : null,
  };
}
