import { element, button } from "../../components/dom.js";
import { containsPage, groupPagesByPlace, findNavigationOwner } from "../../domain/story-tree.js";
import { deriveChronicles } from "../../domain/chronicles.js";
import { sessionMetadata, exportChronicle } from "../campaigns/dashboard.js";

export function renderCampaignView({ snapshot, campaign, story, navigation, openPageFromCampaign }) {
  const places = element("section");
  places.append(element("h3", "Locations"));
  const pageIds = [...new Set([...campaign.outcomes.map(o => o.pageId), campaign.lastPageId].filter(Boolean))];
  const groups = groupPagesByPlace(story, pageIds);
  const groupedPageIds = new Set(groups.flatMap(group => group.pages.map(page => page.pageId)));
  if (!pageIds.length) places.append(element("p", "No campaign position or outcomes yet."));
  else {
    for (const pageId of pageIds.filter(id => !groupedPageIds.has(id))) {
      const data = snapshot.pages[pageId];
      const count = campaign.outcomes.filter(o => o.pageId === pageId).length;
      const card = element("section");
      card.className = "place-card";
      card.append(element("strong", data?.title || pageId));
      card.append(element("p", count + " recorded outcome" + (count === 1 ? "" : "s")));
      const owner = findNavigationOwner(snapshot.tree, pageId);
      if (data && navigation.some(node => containsPage(node, owner))) card.append(button("Open in Run tab", () => openPageFromCampaign(pageId)));
      places.append(card);
    }
    for (const group of groups) {
      places.append(element("h4", group.placeTitle));
      for (const page of group.pages) {
        const count = campaign.outcomes.filter(o => o.pageId === page.pageId).length;
        const card = element("section");
        card.className = "place-card";
        card.append(element("strong", [page.areaCode, page.title].filter(Boolean).join(" ")));
        card.append(element("p", count + " recorded outcome" + (count === 1 ? "" : "s")));
        card.append(button("Open in Run tab", () => openPageFromCampaign(page.pageId)));
        places.append(card);
      }
    }
  }
  const timeline = element("section");
  timeline.append(element("h3", "Recent campaign history"));
  const ordered = [...campaign.outcomes].sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
  if (!ordered.length) timeline.append(element("p", "No campaign records yet."));
  for (const entry of ordered.slice(0, 12)) {
    const source = snapshot.pages[entry.pageId];
    const event = element("p");
    event.append(element("strong", (source?.title || entry.pageId) + " · " + entry.label));
    event.append(document.createTextNode(" — " + entry.actor + " · " + new Date(entry.recordedAt).toLocaleString()));
    timeline.append(event);
  }
  return [places, timeline];
}

export function renderSessionHistory({ snapshot, campaign, renderHistory }) {
  const sessions = element("section");
  sessions.append(element("h3", "Sessions"));
  if (!campaign.sessions.length) sessions.append(element("p", "No sessions yet."));
  for (const session of [...deriveChronicles(campaign, snapshot)].reverse()) {
    const section = element("section");
    section.className = "session-chronicle";
    section.append(element("h4", "Session " + session.number + (session.active ? " · Active" : " · Completed")));
    section.append(element("p", sessionMetadata(session)));
    const log = element("section");
    renderHistory(log, null, session.id);
    section.append(log, button("Export session " + session.number + " chronicle", () => exportChronicle(campaign.name, session)));
    sessions.append(section);
  }
  if (!campaign.sessions.length) sessions.append(element("p", "No accepted outcomes yet."));
  return [sessions];
}
