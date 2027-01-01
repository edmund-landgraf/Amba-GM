import { element, button } from "../../components/dom.js";
import { artifactContext, encounterResources, groupArtifacts, effectiveType, classifyReference, referenceToneIndex, safeMediaUrl, randomTableRows, resolveShortcut } from "../../domain/artifact-context.js";
import { playerSafePreview, shareDestinations } from "../../domain/player-delivery.js";
import { activeSession } from "../../domain/campaigns.js";
import { renderPublishedContent } from "./published-content.js";
import { createReferenceIndex } from "./reference-index.js";
import { mountPreparedDialogue } from "./prepared-dialogue.js";
import { matchCanonicalChecks } from "../../domain/challenge-context.js";
import { adventureProvider } from "../../services/adventure-provider.js";
import { publishedArtifactChoices } from "../../domain/authored-choices.js";

export function createArtifactViewer(snapshot, index, readerUrl, { renderChecks, mutate, getCampaign, isBusy } = {}) {
  const baseUrl = new URL(adventureProvider.assetBaseUrl, location.href).origin;
  const resolveReference = (href, nodeId) => classifyReference(href, nodeId, snapshot, readerUrl, baseUrl);
  const tones = referenceToneIndex(snapshot.tree);
  const toneFor = id => tones.get(id) || "";
  const { references, backlinks, breadcrumb, narrativeIdsByOwner, contextualNpcs } = createReferenceIndex(snapshot, index, resolveReference);

  // The selected document and back stack are purely view state, scoped per
  // play location. Viewing a document never invokes a campaign mutation.
  const stateByLocation = new Map();
  let host, locationId, state, checkSurface;
  function mountChecks(parent, id, options) {
    if (!renderChecks) return;
    const region = element("section");
    region.className = "gm-integrated-checks";
    parent.append(region);
    checkSurface = { region, id, options };
    renderChecks(region, id, options);
  }
  function openReference(id) {
    if (!host || !index.getPage(id) || id === state.documentId) return;
    state.back.push({ group: state.group, documentId: state.documentId, consulting: state.consulting });
    state.group = "references";
    state.documentId = id;
    state.consulting = true;
    paint();
    host.querySelector(".gm-reference-back")?.focus({ preventScroll: true });
  }
  function back() {
    const prior = state.back.pop();
    if (prior) Object.assign(state, prior);
    else { state.consulting = false; state.documentId = null; }
    paint();
    (host.querySelector(".gm-npc-list button") || host.querySelector(".gm-artifact-tabs button[aria-pressed=true]"))?.focus({ preventScroll: true });
  }
  function listLinks(parent, title, ids) {
    if (!ids.length) return;
    parent.append(element("h4", title));
    for (const id of ids) {
      const page = index.getPage(id);
      if (!page) continue;
      const row = element("div");
      row.className = "gm-reference-row";
      const open = button(page.title || id, () => openReference(id));
      if (toneFor(id)) open.dataset.tone = toneFor(id);
      row.append(open);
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
      let pending = null;
      bar.append(button("Roll " + die, () => {
        const roll = Math.floor(Math.random() * lookup.length) + 1;
        pending = { roll, text: results[lookup[roll - 1]].cells[1].textContent.trim() };
        result.textContent = pending.roll + " — " + pending.text + " (not recorded)";
      }), result);
      if (mutate) {
        bar.append(button("Record this result", () => {
          const session = activeSession(getCampaign?.() || { sessions: [] });
          if (!pending || !session || isBusy?.()) return;
          void mutate({
            type: "recordMechanic", kind: "table", key: crypto.randomUUID(), pageId: locationId,
            sessionId: session.id, sourceId: locationId, label: "Random table",
            resultText: pending.text, roll: pending.roll,
          }, "Table result recorded.");
        }));
      }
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
  function confirmMechanic(kind, sourceId, label, extra = {}) {
    const session = activeSession(getCampaign?.() || { sessions: [] });
    if (!session || isBusy?.() || !mutate) return;
    void mutate({
      type: "recordMechanic", kind, key: crypto.randomUUID(), pageId: locationId,
      sessionId: session.id, sourceId, label, ...extra,
    }, label + " recorded.");
  }
  function mountMechanicActions(parent, entry, type, payload) {
    if (!entry || !mutate) return;
    const box = element("section");
    box.className = "gm-mechanic-actions";
    if (type === "checklist") {
      box.append(element("h4", "Checklist"));
      box.append(element("small", "Completion is recorded only when you confirm. Viewing does not tick items."));
      const items = Array.isArray(payload?.items) ? payload.items : [{ id: entry.id, label: entry.title || "Checklist" }];
      for (const item of items) {
        const label = item.label || item.title || item.id || "Item";
        box.append(button("Mark complete: " + label, () => confirmMechanic("checklist", entry.id, label, { itemId: item.id || entry.id })));
      }
    } else if (type === "treasure" || type === "item") {
      box.append(element("h4", "Reward"));
      box.append(element("small", "Award only what the table actually received. Visible loot is not auto-granted."));
      const xp = Number.isInteger(payload?.xp) ? payload.xp : undefined;
      box.append(button("Confirm award: " + (entry.title || "item"), () => confirmMechanic("reward", entry.id, entry.title || "Reward", xp != null ? { xp } : {})));
    } else if (type === "trap") {
      box.append(element("h4", "Hazard"));
      box.append(button("Record hazard resolved", () => confirmMechanic("hazard", entry.id, entry.title || "Hazard", { disposition: "resolved" })));
      box.append(button("Record hazard bypassed", () => confirmMechanic("hazard", entry.id, entry.title || "Hazard", { disposition: "bypassed" })));
    } else if (type === "random_table") {
      box.append(element("small", "Use Roll, then Record this result. Manual entry is the published row text only."));
    } else return;
    parent.append(box);
  }
  function mountSharePreview(parent, entry) {
    if (!entry) return;
    const preview = playerSafePreview(entry);
    const box = element("section");
    box.className = "gm-share-preview";
    box.append(element("h4", "Player delivery"));
    if (!preview.allowed) {
      box.append(element("p", preview.reason));
      parent.append(box);
      return;
    }
    box.append(element("p", "Player-safe preview. Delivery stays disabled until a supported destination exists."));
    const pre = element("pre", JSON.stringify(preview.payload, null, 2));
    box.append(pre);
    const dest = element("label", "Destination ");
    const select = element("select");
    for (const option of shareDestinations()) {
      const node = element("option", option.label + (option.enabled ? "" : " (unavailable)"));
      node.value = option.id;
      node.disabled = !option.enabled;
      select.append(node);
    }
    dest.append(select);
    box.append(dest);
    const send = button("Deliver to players", () => {});
    send.disabled = true;
    send.title = "Delivery is stubbed until the destination API exists.";
    box.append(send);
    parent.append(box);
  }
  function showDocument(parent, id) {
    const page = index.getPage(id);
    if (!page) return;
    const entry = index.getArtifact(id);
    const payload = entry?.data?.resolvedSource?.payload || entry?.data?.payload;
    parent.append(element("h3", page.title));
    if (breadcrumb.has(id)) parent.append(element("small", breadcrumb.get(id)));
    const shortcut = entry ? resolveShortcut(entry, id => index.getArtifact(id)) : { ok: true, entry };
    if (!shortcut.ok && shortcut.reason === "missing") parent.append(element("p", "The published shortcut target is missing."));
    if (!shortcut.ok && shortcut.reason === "cycle") parent.append(element("p", "This shortcut points at a cycle and cannot be resolved."));
    const content = renderPublishedContent(parent, page, { baseUrl, resolveReference, openReference, referenceTone: toneFor });
    mountPreparedDialogue(content);
    if (!content && !page.artUrl) parent.append(element("p", "No published document body."));
    const type = entry && effectiveType(entry);
    const choices = publishedArtifactChoices(entry);
    if (choices) {
      const section = element("section");
      section.append(element("h4", "Authored choices"));
      section.append(element("small", "Published reference. Recording requires runtime support."));
      const list = element("dl");
      for (const choice of choices.choices) {
        list.append(element("dt", choice.label), element("dd", choice.text));
      }
      section.append(list);
      parent.append(section);
    }
    if (type === "random_table") decorateRandomTables(content, payload);
    if (type === "map") decorateMap(content, entry, payload);
    mountMechanicActions(parent, entry, type, payload);
    mountSharePreview(parent, entry);
    if (entry?.data && payload && (!type || type === "pdf" || type === "shortcut" || groupArtifacts([entry])[0]?.key === "other")) {
      const details = element("details");
      details.append(element("summary", "Published source data"));
      const pre = element("pre", JSON.stringify(payload, null, 2));
      details.append(pre);
      parent.append(details);
    }
    // Referenced shortcuts are consultation copies, not native owned challenges.
    if (type === "challenge" && !state.consulting && entry?.ownerId === locationId && entry.typeKey === "challenge" && !entry.data?.broken && !page.metadata?.shortcutBroken) {
      const canonical = index.getPage(locationId)?.challenges || [];
      const { matches, unmatched } = matchCanonicalChecks(canonical, page.challenges);
      if (matches.length) {
        if (unmatched.length) parent.append(element("p", "Other document checks have no unambiguous published encounter identity and remain read-only."));
        mountChecks(parent, locationId, { tableIds: matches.map(table => table.id), heading: "Record this challenge" });
        parent.append(element("small", "Only this challenge’s matched outcomes appear in its log. The Checks tab contains all location checks."));
      } else {
        parent.append(element("p", canonical.length
          ? "No unambiguous match to a published encounter check. This document is read-only; use location checks only when applicable."
          : "No canonical published encounter checks are available. Consult the authored instructions; no outcome can be recorded here."));
        if (canonical.length) parent.append(button("Open location checks", () => {
          state.group = "checks"; state.documentId = null; state.consulting = false; state.back = []; paint();
        }));
      }
    }
    showReferences(parent, id);
  }
  function paint() {
    if (!host) return;
    checkSurface = undefined;
    host.replaceChildren();
    const groups = groupArtifacts(artifactContext(index, locationId));
    const checks = index.getPage(locationId)?.challenges || [];
    // Keep the existing container checkpoint identity available even if
    // an equivalent artifact also has extracted checkpoints.
    const npcs = contextualNpcs(locationId);
    const resources = encounterResources(index, locationId, npcs.ids);
    const tabs = [...groups, ...(npcs.ids.length || npcs.unavailable.length ? [{ key: "npcs", title: "NPCs", items: npcs.ids }] : []), ...(checks.length ? [{ key: "checks", title: "Checks", items: [] }] : []),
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
      control.dataset.node = tab.key;
      bar.append(control);
    }
    if (resources.length && !state.consulting) {
      const section = element("section");
      section.className = "gm-encounter-resources";
      section.append(element("h3", "Encounter resources"));
      section.append(element("small", "Published references for this location. The GM determines which creatures participate."));
      for (const resource of resources) {
        const detail = element("details");
        detail.append(element("summary", resource.kind + " — " + resource.title));
        let loaded = false;
        detail.addEventListener("toggle", () => {
          if (!detail.open || loaded) return;
          loaded = true;
          showDocument(detail, resource.id);
        });
        section.append(detail);
      }
      host.append(section);
    }
    host.append(bar);
    const body = element("div");
    body.className = "gm-artifact-body";
    host.append(body);
    if (state.group === "references") {
      if (state.consulting && state.documentId) {
        const previous = state.back.at(-1);
        const backButton = button(previous?.group === "npcs" ? "Back to NPCs" : "Back to references", back);
        backButton.className = "gm-reference-back";
        body.append(backButton);
        showDocument(body, state.documentId);
      } else showReferences(body, locationId, true);
      return;
    }
    if (state.group === "npcs") {
      const list = element("div");
      list.className = "gm-npc-list";
      listLinks(list, "NPCs at this location", npcs.ids);
      for (const label of npcs.unavailable) {
        const row = element("p", label + " — unavailable in this publication");
        row.className = "gm-reference-unavailable";
        list.append(row);
      }
      body.append(list);
      return;
    }
    if (state.group === "checks") {
      mountChecks(body, locationId);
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
        control.dataset.node = effectiveType(item) || group.key;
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
      if (host === parent && locationId === pageId && host.firstChild) {
        // Same-location ledger refresh: keep the consulted document, navigation,
        // scroll, dialogue and media DOM intact. Refresh only mutable outcomes.
        if (checkSurface && host.contains(checkSurface.region)) {
          renderChecks?.(checkSurface.region, checkSurface.id, checkSurface.options);
        }
        return;
      }
      host = parent;
      locationId = pageId;
      if (!stateByLocation.has(pageId)) stateByLocation.set(pageId, { group: null, documentId: null, consulting: false, back: [] });
      state = stateByLocation.get(pageId);
      paint();
    },
    narrativeOptions(pageId) {
      return { baseUrl, resolveReference, openReference, referenceTone: toneFor,
        excludeArtifacts: new Set(index.artifactsFor(pageId).map(a => a.id)) };
    },
  };
}
