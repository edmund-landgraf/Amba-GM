const text = value => typeof value === "string" && value.trim().length > 0;

/** Display rows from the read-only AMBA roster preview. Extra fields are ignored. */
export function readWgRosterPreview(body) {
  if (!body || !Array.isArray(body.characters)) return null;
  const seen = new Set();
  return body.characters.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const id = typeof row.id === "string" && row.id.trim() ? row.id.trim() : "";
    const name = typeof row.name === "string" && row.name.trim() ? row.name.trim() : "";
    if (!id || !name || seen.has(id)) return [];
    seen.add(id);
    return [{
      id,
      name,
      level: typeof row.level === "number" ? row.level : null,
      ancestry: typeof row.ancestry === "string" ? row.ancestry : "",
      className: typeof row.className === "string" ? row.className : "",
    }];
  });
}

export function rosterKey(provider, providerCampaignId, providerCharacterId) {
  return [provider, providerCampaignId || "", providerCharacterId].join(":");
}

/** Campaign-owned party rows. Never stores API keys or sheet payloads. */
export function partyMembersFromWg(preview, { campaignId, importedAt, selectedIds }) {
  const rows = Array.isArray(preview) ? preview : [];
  const wanted = selectedIds instanceof Set ? selectedIds : new Set(selectedIds || rows.map(row => row.id));
  return rows.filter(row => wanted.has(row.id)).map(row => ({
    id: rosterKey("wgui", String(campaignId), row.id),
    provider: "wgui",
    providerCampaignId: String(campaignId),
    providerCharacterId: row.id,
    name: row.name,
    summary: {
      level: row.level,
      ancestry: row.ancestry || "",
      className: row.className || "",
    },
    status: "active",
    importedAt,
  }));
}

export function mergePartyRoster(existing, incoming) {
  const list = Array.isArray(existing) ? existing.map(row => ({ ...row })) : [];
  const byId = new Map(list.map(row => [row.id, row]));
  for (const row of incoming) {
    if (!row || !text(row.id) || !text(row.name) || row.provider !== "wgui" || !text(row.providerCharacterId)) continue;
    const prior = byId.get(row.id);
    if (prior) {
      prior.name = row.name;
      prior.summary = row.summary;
      prior.status = "active";
      prior.importedAt = row.importedAt;
    } else {
      byId.set(row.id, { ...row, status: "active" });
      list.push(byId.get(row.id));
    }
  }
  return list;
}

export function retireMissingRoster(existing, keepIds) {
  const keep = new Set(keepIds);
  return (existing || []).map(row => keep.has(row.id) ? row : { ...row, status: "retired" });
}

export function activeRosterNames(campaign) {
  const names = [];
  for (const row of campaign?.partyRoster || []) {
    if (row.status === "active") names.push([row.id, row.name]);
  }
  return names;
}
