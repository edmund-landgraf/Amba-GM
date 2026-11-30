import { element, button } from "../../components/dom.js";
import { artifactContext, groupArtifacts, effectiveType, classifyReference, safeMediaUrl, randomTableRows } from "../../domain/artifact-context.js";
import { renderPublishedContent } from "./published-content.js";

export function createArtifactViewer(snapshot, index, readerUrl, { renderChecks } = {}) {
  const baseUrl = new URL(window.AMBA_GM_CONFIG?.apiBaseUrl || "/api/v1", location.href).origin;
  const resolveReference = (href, nodeId) => classifyReference(href, nodeId, snapshot, readerUrl, baseUrl);
  const references = new Map();
  const backlinks = new Map();
  const breadcrumb = new Map();
  const narrativeIdsByOwner = new Map();
  function walk(nodes, path = [], ownerId = null) {
    for (const node of nodes || []) {
      const chain = [...path, node.title].filter(Boolean);
      const pageId = node.pageId ?? node.id;
      if (pageId && (node.id == null || node.id === pageId) && !breadcrumb.has(pageId)) breadcrumb.set(pageId, chain.join(" / "));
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
    for (const anchor of source.content.querySelectorAll("a[href],a[data-node-id]")) {
      const wrapper = anchor.closest("[data-synd-content-id]");
      const owner = wrapper?.getAttribute("data-synd-content-id");
      if (owner && owner !== id && index.getPage(owner)) continue;
      const link = resolveReference(anchor.getAttribute("href"), anchor.getAttribute("data-node-id"));
      if (link.kind === "internal" && link.id !== id) {
        targets.set(link.id, (anchor.textContent || "").trim());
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

  // The selected document and back stack are purely view state, scoped per
  // play location. Viewing a document never invokes a campaign mutation.
  const stateByLocation = new Map();
  let host, locationId, state;
  function openReference(id) {
    if (!host || !index.getPage(id) || id === state.documentId) return;
    state.back.push({ group: state.group, documentId: state.documentId, consulting: state.consulting });
    state.group = "references";
    state.documentId = id;
    state.consulting = true;
    paint();
  }
  function back() {
    const prior = state.back.pop();
    if (prior) Object.assign(state, prior);
    else { state.consulting = false; state.documentId = null; }
    paint();
  }
  function listLinks(parent, title, ids) {
    if (!ids.length) return;
    parent.append(element("h4", title));
    for (const id of ids) {
      const page = index.getPage(id);
      if (!page) continue;
      const row = element("div");
      row.className = "gm-reference-row";
      row.append(button(page.title || id, () => openReference(id)));
      if (breadcrumb.has(id)) row.append(element("small", breadcrumb.get(id)));
      parent.append(row);
    }
  }
  function showReferences(parent, id, includeChildren = false) {
    const sources = includeChildren ? [id, ...(narrativeIdsByOwner.get(id) || []), ...index.artifactsFor(id).map(a => a.id)] : [id];
    const outgoing = [...new Set(sources.flatMap(source => [...(references.get(source)?.keys() || [])]))].filter(x => x !== id);
    const incoming = [...new Set(sources.flatMap(source => [...(backlinks.get(source) || [])]))].filter(source => !sources.includes(source));
    if (includeChildren) listLinks(parent, "Narrative documents", narrativeIdsByOwner.get(id) || []);
    listLinks(parent, "References", outgoing);
    listLinks(parent, "Referenced by", incoming);
    if (!outgoing.length && !incoming.length && !(includeChildren && narrativeIdsByOwner.get(id)?.length)) parent.append(element("p", "No published document references."));
  }
  function decorateRandomTables(content, payload) {
    for (const table of content?.querySelectorAll("table") || []) {
      const rows = [...table.rows];
      const header = rows[0];
      if (!header || header.cells.length !== 2 || !/^(?:roll|d\d+|1d\d+)/i.test(header.cells[0].textContent.trim())) continue;
      const die = header.cells[0].textContent.match(/\b1?d\d+\b/i)?.[0] || payload?.die;
      const results = rows.slice(1);
      if (results.some(row => row.cells.length !== 2)) continue;
      const lookup = randomTableRows(results.map(row => row.cells[0].textContent), die);
      if (!lookup) continue;
      const bar = element("div");
      bar.className = "gm-local-roll";
      const result = element("span");
      result.setAttribute("role", "status");
      bar.append(button("Roll " + die, () => {
        const roll = Math.floor(Math.random() * lookup.length) + 1;
        result.textContent = roll + " — " + results[lookup[roll - 1]].cells[1].textContent.trim() + " (not recorded)";
      }), result);
      table.before(bar);
    }
  }
  function decorateMap(content, entry, payload) {
    const placement = index.getPage(locationId)?.metadata?.mapPlacement;
    const mapId = entry.data?.resolvedSource?.id || entry.id;
    const expected = safeMediaUrl(payload?.url, baseUrl);
    if (!expected) return;
    const img = [...(content?.querySelectorAll("img") || [])].find(node => node.src === expected);
    if (!img) return;
    const pins = new Map();
    const valid = p => [p?.x, p?.y].every(v => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1);
    for (const field of ["encounterPlacements", "mapPlacements"]) {
      for (const p of Array.isArray(payload?.[field]) ? payload[field] : []) {
        const id = p?.containerId || p?.encounterId;
        if (!id || !index.getPage(id) || !valid(p)) continue;
        const meta = index.getPage(id)?.metadata?.mapPlacement;
        pins.set(id, { ...p, dotNumber: meta?.mapArtifactId === mapId ? meta.dotNumber : undefined });
      }
    }
    if ((placement?.mapArtifactId === mapId || placement?.mapArtifactId === entry.id) && valid(placement)) pins.set(locationId, placement);
    if (!pins.size) return;
    const frame = element("div");
    frame.className = "gm-map-frame";
    img.before(frame);
    frame.append(img);
    for (const [id, p] of pins) {
      const current = id === locationId;
      const label = index.getPage(id)?.title || "Location";
      const pin = current ? element("span", String(p.dotNumber ?? "•")) : button(String(p.dotNumber ?? "•"), () => openReference(id));
      pin.className = current ? "gm-map-current-pin" : "gm-map-pin";
      pin.style.left = (p.x * 100) + "%";
      pin.style.top = (p.y * 100) + "%";
      pin.title = current ? "Current location: " + label : "Consult " + label;
      pin.setAttribute("aria-label", pin.title);
      frame.append(pin);
    }
  }
  function showDocument(parent, id, allowChecks = false) {
    const page = index.getPage(id);
    if (!page) return;
    const entry = index.getArtifact(id);
    const payload = entry?.data?.resolvedSource?.payload || entry?.data?.payload;
    parent.append(element("h3", page.title));
    if (breadcrumb.has(id)) parent.append(element("small", breadcrumb.get(id)));
    if (entry?.data?.broken || page.metadata?.shortcutBroken) parent.append(element("p", "The published shortcut target is missing."));
    const content = renderPublishedContent(parent, page, { baseUrl, resolveReference, openReference });
    if (!content && !page.artUrl) parent.append(element("p", "No published document body."));
    const type = entry && effectiveType(entry);
    if (type === "random_table") decorateRandomTables(content, payload);
    if (type === "map") decorateMap(content, entry, payload);
    if (entry?.data && payload && (!type || type === "pdf" || type === "shortcut" || groupArtifacts([entry])[0]?.key === "other")) {
      const details = element("details");
      details.append(element("summary", "Published source data"));
      const pre = element("pre", JSON.stringify(payload, null, 2));
      details.append(pre);
      parent.append(details);
    }
    if (allowChecks && page.challenges?.length) renderChecks?.(parent, id);
    if (type === "challenge" && !state.consulting && entry?.ownerId === locationId && index.getPage(locationId)?.challenges?.length) {
      parent.append(button("Record published check", () => {
        state.group = "checks"; state.documentId = null; state.consulting = false; state.back = []; paint();
      }));
    }
    if (type === "checklist") parent.append(element("small", "Published checklist — persistent completion tracking is not available yet."));
    if (!allowChecks) showReferences(parent, id);
  }
  function paint() {
    if (!host) return;
    host.replaceChildren();
    const groups = groupArtifacts(artifactContext(index, locationId));
    const checks = index.getPage(locationId)?.challenges || [];
    // Keep the existing container checkpoint identity available even if
    // an equivalent artifact also has extracted checkpoints.
    const tabs = [...groups, ...(checks.length ? [{ key: "checks", title: "Checks", items: [] }] : []),
      { key: "references", title: "References", items: [] }];
    if (!tabs.some(tab => tab.key === state.group)) state.group = tabs.find(tab => tab.key === "map")?.key ?? tabs.find(tab => tab.key === "challenge")?.key ?? tabs.find(tab => tab.key === "checks")?.key ?? tabs[0].key;
    const bar = element("div");
    bar.className = "gm-artifact-tabs";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Contextual artifact categories");
    for (const tab of tabs) {
      const control = button(tab.title + (tab.items.length ? " (" + tab.items.length + ")" : ""), () => {
        state.group = tab.key;
        state.documentId = null;
        state.consulting = false;
        state.back = [];
        paint();
      });
      control.setAttribute("aria-pressed", String(tab.key === state.group));
      bar.append(control);
    }
    host.append(bar);
    const body = element("div");
    body.className = "gm-artifact-body";
    host.append(body);
    if (state.group === "references") {
      if (state.consulting && state.documentId) {
        body.append(button("Back to references", back));
        showDocument(body, state.documentId);
      } else showReferences(body, locationId, true);
      return;
    }
    if (state.group === "checks") {
      renderChecks?.(body, locationId);
      return;
    }
    const group = groups.find(g => g.key === state.group);
    if (!group) return;
    const entry = group.items.find(a => a.id === state.documentId) || group.items[0];
    state.documentId = entry.id;
    if (group.items.length > 1) {
      const choices = element("div");
      choices.className = "gm-artifact-choices";
      choices.setAttribute("role", "group");
      choices.setAttribute("aria-label", "Choose " + group.title.toLowerCase());
      for (const item of group.items) {
        const control = button(item.title + (item.inherited ? " (referenced)" : ""), () => {
          state.documentId = item.id;
          paint();
        });
        control.setAttribute("aria-pressed", String(item.id === entry.id));
        choices.append(control);
      }
      body.append(choices);
    }
    if (entry.inherited) body.append(element("small", "Referenced map · current location highlighted where coordinates are available"));
    // Only canonical container checks are writable in this first viewer.
    // Artifact documents remain complete and readable; do not create a
    // second independent outcome identity for an embedded copy.
    showDocument(body, entry.id);
  }
  return {
    mount(parent, pageId) {
      host = parent;
      locationId = pageId;
      if (!stateByLocation.has(pageId)) stateByLocation.set(pageId, { group: null, documentId: null, consulting: false, back: [] });
      state = stateByLocation.get(pageId);
      paint();
    },
    narrativeOptions(pageId) {
      return { baseUrl, resolveReference, openReference,
        excludeArtifacts: new Set(index.artifactsFor(pageId).map(a => a.id)) };
    },
  };
}
