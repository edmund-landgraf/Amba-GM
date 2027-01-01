import { element, button } from "../../components/dom.js";
import { campaignDirectory, recordsForContainer } from "../../domain/campaign-directory.js";
import { awardedXp, activityFromMechanics } from "../../domain/runtime-mechanics.js";
import { integrationChips } from "../../domain/integrations.js";
import { activeRosterNames } from "../../domain/wg-roster.js";
import { collectPlayerCharacters } from "../../domain/story-tree.js";

function listSection(title, rows, open) {
  const section = element("section");
  section.append(element("h3", title));
  if (!rows.length) section.append(element("p", "None in this publication."));
  for (const row of rows) {
    const item = element("p");
    item.append(button(row.title, () => open(row.id)));
    if (row.kind) item.append(document.createTextNode(" · " + row.kind));
    section.append(item);
  }
  return section;
}

export function renderPlayersView({ snapshot, campaign }) {
  const root = element("section");
  root.append(element("h3", "Players"));
  root.append(element("p", "Authored pregens are published with the adventure. Imported Wanderer's Guide PCs belong to this playthrough only."));
  const pregens = collectPlayerCharacters(snapshot.tree);
  const selected = new Set(Array.isArray(campaign.partyPcIds) ? campaign.partyPcIds : pregens.map(([id]) => id));
  root.append(element("h4", "Authored pregens"));
  if (!pregens.length) root.append(element("p", "This publication has no dedicated PC pages."));
  for (const [id, name] of pregens) {
    root.append(element("p", name + (selected.has(id) ? " · in party" : " · not in this playthrough") + " · " + id.slice(0, 8)));
  }
  root.append(element("h4", "Imported party (this campaign)"));
  const imported = campaign.partyRoster || [];
  if (!imported.length) root.append(element("p", "No Wanderer's Guide characters have been imported for this playthrough."));
  for (const row of imported) {
    const bits = [row.summary?.ancestry, row.summary?.className, row.summary?.level == null ? "" : "level " + row.summary.level].filter(Boolean).join(" · ");
    root.append(element("p", row.name + (bits ? " — " + bits : "") + " · " + row.status + " · WG " + row.providerCampaignId));
  }
  root.append(element("p", "Invitation and player sharing are not available in this runtime."));
  return [root];
}

export function renderGmDirectory({ snapshot, consult }) {
  const directory = campaignDirectory(snapshot);
  const root = element("section");
  root.append(element("p", "Published GM references. Opening a document does not change the active play location."));
  root.append(
    listSection("NPCs", directory.npcs, consult),
    listSection("Shops", directory.shops, consult),
    listSection("Mail", directory.mail, consult),
    listSection("Side quests", directory.sidequests, consult),
  );
  return [root];
}

export function renderTrackingView({ snapshot, containerId, includeDescendants, descendantIds, consult }) {
  const directory = campaignDirectory(snapshot);
  const scoped = recordsForContainer(directory, containerId, { includeDescendants, descendantIds });
  const root = element("section");
  root.append(element("p", containerId
    ? "Storylines and clues linked to the current container. Optional descendant union is deduplicated by stable ID."
    : "All authorized storylines and clues in this publication."));
  if (!directory.storylines.length && !directory.clues.length) {
    root.append(element("p", "This publication does not include storyline or clue records."));
  }
  root.append(
    listSection("Storylines", scoped.storylines, consult),
    listSection("Clues", scoped.clues, consult),
    listSection("Side quests", directory.sidequests, consult),
  );
  return [root];
}

export function renderReportsView({ snapshot, campaign, wgLinked = false, foundryPaired = false }) {
  const root = element("section");
  const chips = integrationChips({ ambaConnected: true, wgLinked, foundryPaired });
  const status = element("p");
  status.className = "gm-integration-status";
  status.append(document.createTextNode("Integrations: "));
  if (!chips.length) status.append(document.createTextNode("none configured"));
  for (const chip of chips) {
    const mark = element("span", chip.label + " · " + chip.state);
    mark.className = "gm-status-chip";
    status.append(mark);
  }
  root.append(status);
  root.append(element("h3", "Activity"));
  const mechanics = activityFromMechanics(campaign.mechanics);
  if (!campaign.outcomes.length && !mechanics.length) root.append(element("p", "No recorded writes yet."));
  for (const entry of [...campaign.outcomes].sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)).slice(0, 8)) {
    root.append(element("p", (snapshot.pages[entry.pageId]?.title || entry.pageId) + " · " + entry.label + " · " + entry.actor));
  }
  for (const row of mechanics.slice(0, 8)) {
    root.append(element("p", row.kind + " · " + row.label + (row.resultText ? " — " + row.resultText : "")));
  }
  root.append(element("h3", "Rewards"));
  root.append(element("p", "Awarded XP from confirmed rewards: " + awardedXp(campaign.mechanics) + ". Visible monster budgets are not summed."));
  root.append(element("h3", "QA"));
  root.append(element("p", "Private QA reports stay in AMBA. This runtime does not fetch unpublished staging, trash or shelf items."));
  const actors = activeRosterNames(campaign);
  if (actors.length) {
    root.append(element("h3", "Attribution names"));
    for (const [, name] of actors) root.append(element("p", name));
  }
  return [root];
}
