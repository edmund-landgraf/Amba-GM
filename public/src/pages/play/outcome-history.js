import { element, button } from "../../components/dom.js";
import { availableDegrees, degreeLabels, outcomeNarrative } from "../../domain/outcomes.js";
import { storyPageIndex } from "../../domain/chronicles.js";

export function renderOutcomeHistory(log, { snapshot, campaign, mutate }, pageId = null, sessionId = null, tableIds = null) {
  log.replaceChildren(element("h3", pageId ? "Recorded outcomes" : "Outcome history"));
  const allowed = tableIds == null ? null : new Set(tableIds);
  const entries = campaign.outcomes.filter(item => (pageId === null || item.pageId === pageId) && (sessionId === null || item.sessionId === sessionId) && (!allowed || allowed.has(item.tableId))).sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const sourceIndex = storyPageIndex(snapshot, campaign.revision);
  if (!entries.length) log.append(element("p", "No accepted outcomes yet."));
  for (const entry of entries) {
    const source = Object.hasOwn(snapshot.pages, entry.pageId) ? snapshot.pages[entry.pageId] : null;
    const table = source?.challenges?.find(check => check.id === entry.tableId);
    const row = element("section");
    row.append(element("h4", entry.actor + " · " + entry.table + " · " + entry.label));
    const session = campaign.sessions.find(s => s.id === entry.sessionId);
    row.append(element("p", "Session " + (session?.number ?? "?") + (pageId ? "" : " · " + (sourceIndex.get(entry.pageId)?.path.join(" / ") || "Published page " + entry.pageId))));
    row.append(element("p", outcomeNarrative(entry, table) || "Authored result text unavailable."));
    row.append(element("small", entry.recordedAt ? "Recorded " + new Date(entry.recordedAt).toLocaleString() : "Original recording time unavailable"));
    if (entry.correctedAt) row.append(element("p", "Corrected " + new Date(entry.correctedAt).toLocaleString()));
    const choices = availableDegrees(table).filter(degree => degree !== entry.degree);
    if (choices.length) {
      const details = element("details");
      details.setAttribute("data-gm-check-detail", entry.key);
      const summary = element("summary", "Correct result");
      summary.setAttribute("data-gm-check-action", "correction:" + entry.key);
      details.append(summary);
      for (const degree of choices) {
        const control = button(degreeLabels[degree], () => {
          void mutate({ type: "correct", key: entry.key, pageId: entry.pageId, table, degree }, "Outcome corrected.");
        });
        control.setAttribute("aria-label", "Correct " + entry.table + " to " + degreeLabels[degree]);
        control.setAttribute("data-gm-check-action", "correct:" + entry.key + ":" + degree);
        details.append(control, element("p", table.degrees[degree]));
      }
      row.append(details);
    }
    const remove = button("Remove outcome", () => {
      void mutate({ type: "remove", key: entry.key }, "Outcome removed.");
    });
    remove.setAttribute("data-gm-check-action", "remove:" + entry.key);
    row.append(remove);
    log.append(row);
  }
}
