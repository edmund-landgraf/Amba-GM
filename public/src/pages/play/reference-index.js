import { element } from "../../components/dom.js";

/** Index only the immutable, authorized snapshot. HTML is parsed inertly. */
export function createReferenceIndex(snapshot, index, resolveReference) {
  const references = new Map();
  const backlinks = new Map();
  const breadcrumb = new Map();
  const narrativeIdsByOwner = new Map();
  const npcIds = new Set();
  const unavailableNpcs = new Map();
  function walk(nodes, path = [], ownerId = null) {
    for (const node of nodes || []) {
      const chain = [...path, node.title].filter(Boolean);
      const pageId = node.pageId ?? node.id;
      if (pageId && (node.id == null || node.id === pageId) && !breadcrumb.has(pageId)) breadcrumb.set(pageId, chain.join(" / "));
      if (node.kind === "npc" && pageId && index.getPage(pageId) && (node.id == null || node.id === pageId)) npcIds.add(pageId);
      if (node.kind === "narrative" && ownerId && pageId && index.getPage(pageId)) {
        const ids = narrativeIdsByOwner.get(ownerId) || [];
        if (!ids.includes(pageId)) ids.push(pageId);
        narrativeIdsByOwner.set(ownerId, ids);
      }
      const nextOwner = ["module", "container", "npc", "pc", "sidequest"].includes(node.kind) ? (pageId ?? ownerId) : ownerId;
      walk(node.children, chain, nextOwner);
    }
  }
  walk(snapshot.tree);
  // Parse inert HTML, never execute it. Embedded copies belong to their own
  // published document so references do not inflate on their containing page.
  for (const [id, page] of Object.entries(snapshot.pages)) {
    const source = element("template");
    source.innerHTML = page.bodyHtml || "";
    const targets = new Map();
    for (const anchor of source.content.querySelectorAll("a[href],a[data-node-id],span.amba-node-ref[data-node-id]")) {
      const wrapper = anchor.closest("[data-synd-content-id]");
      const owner = wrapper?.getAttribute("data-synd-content-id");
      if (owner && owner !== id && index.getPage(owner)) continue;
      const link = resolveReference(anchor.getAttribute("href"), anchor.getAttribute("data-node-id"));
      const label = (anchor.textContent || "").trim();
      if (link.kind === "internal" && link.id !== id) {
        targets.set(link.id, label);
      } else if (link.kind === "unavailable" && /\\/m\\/[^/]+\\/npc\\/[^/?#]+(?:[/?#]|$)/i.test(anchor.getAttribute("href") || "")) {
        const missing = unavailableNpcs.get(id) || new Set();
        missing.add(label || "NPC reference");
        unavailableNpcs.set(id, missing);
      }
    }
    const shortcut = page.gmArtifact?.resolvedSource?.id;
    if (shortcut && shortcut !== id && index.getPage(shortcut)) targets.set(shortcut, "");
    references.set(id, targets);
    for (const targetId of targets.keys()) {
      if (!backlinks.has(targetId)) backlinks.set(targetId, new Set());
      backlinks.get(targetId).add(id);
    }
  }

  function contextualNpcs(id) {
    const sources = [id, ...(narrativeIdsByOwner.get(id) || []), ...index.artifactsFor(id).map(a => a.id)];
    const ids = [...new Set(sources.flatMap(source => [...(references.get(source)?.keys() || [])]))].filter(target => target !== id && npcIds.has(target));
    const unavailable = [...new Set(sources.flatMap(source => [...(unavailableNpcs.get(source) || [])]))];
    return { ids, unavailable };
  }
  return { references, backlinks, breadcrumb, narrativeIdsByOwner, contextualNpcs };
}
