import { element, button } from "../../components/dom.js";
import { degreeLabels } from "../../domain/outcomes.js";
import { projectCheckChoices } from "../../domain/authored-choices.js";
import { activeSession } from "../../domain/campaigns.js";

function checkSummary(table) {
  const check = table?.check;
  const skills = Array.isArray(check?.skills) ? check.skills.filter(skill => typeof skill === "string" && skill.trim()) : [];
  const dc = typeof check?.dcLabel === "string" && check.dcLabel.trim() ? check.dcLabel.trim() :
    Number.isSafeInteger(check?.dc) && check.dc > 0 ? String(check.dc) : "";
  return [...skills, ...(dc ? [/^DC\b/i.test(dc) ? dc : "DC " + dc] : [])].join(" · ");
}

/** View-local selection; all campaign writes go through the workspace callback. */
export function createChallengeRenderer({ published, getCampaign, isBusy, getActor, mutate, afterRecord, renderHistory }) {
  const selectedChecks = new Map();
  function renderChecks(actions, id, { tableIds, heading = "Checks and outcomes" } = {}) {
    const campaign = getCampaign();
    const data = published.getPage(id);
    if (!data) return;
    // The region is the only part rebuilt after an outcome; preserve the
    // authored challenge document and restore logical focus and history disclosure.
    const focused = actions.contains?.(document.activeElement)
      ? document.activeElement?.getAttribute("data-gm-check-action") : null;
    const priorHistory = actions.querySelector?.(".gm-check-history");
    const historyOpen = priorHistory?.open;
    const priorCount = Number(priorHistory?.getAttribute("data-count") ?? 0);
    const openCorrections = new Set([...(actions.querySelectorAll?.("details[data-gm-check-detail][open]") || [])]
      .map(detail => detail.getAttribute("data-gm-check-detail")));
    actions.replaceChildren();
    const title = element("h3", heading);
    title.tabIndex = -1;
    actions.append(title);
    const allowed = tableIds == null ? null : new Set(tableIds);
    const tables = (data.challenges || []).filter(table => !allowed || allowed.has(table.id));
    const selection = tables.find(table => table.id === selectedChecks.get(id)) || tables[0];
    if (tables.length > 1) {
      const choices = element("div");
      choices.className = "gm-artifact-choices";
      choices.setAttribute("role", "group");
      choices.setAttribute("aria-label", "Choose published check");
      for (const table of tables) {
        const row = element("div");
        row.className = "gm-check-option";
        const summary = checkSummary(table);
        const control = button(table.title, () => {
          selectedChecks.set(id, table.id);
          renderChecks(actions, id, { tableIds, heading });
        });
        control.setAttribute("aria-pressed", String(table.id === selection?.id));
        if (summary) control.setAttribute("aria-label", table.title + " — " + summary);
        control.setAttribute("data-gm-check-action", "choose:" + table.id);
        row.append(control);
        if (summary) row.append(element("small", summary));
        choices.append(row);
      }
      actions.append(choices);
    }
    for (const table of selection ? [selection] : []) {
      const block = element("section");
      block.className = "challenge-block";
      block.append(element("h4", table.title), element("p", checkSummary(table) || "Check details unavailable."));
      block.append(element("small", "Published encounter check · records the selected degree, not an inferred approach or automatic consequences."));
      const recorded = campaign.outcomes.filter(item => item.pageId === id && item.tableId === table.id);
      if (recorded.length) {
        const latest = recorded[recorded.length - 1];
        const accepted = element("p");
        accepted.className = "accepted-result";
        accepted.append(element("strong", "Recorded · " + latest.actor + " · " + latest.label));
        accepted.append(document.createTextNode(" — " + (latest.outcomeText || "")));
        block.append(accepted);
      } else {
        block.append(element("p", "Not yet recorded."));
      }
      for (const choice of projectCheckChoices(table)?.choices || []) {
        const degree = choice.id;
        const accept = button("", () => {
          const session = activeSession(getCampaign());
          if (!session || isBusy()) return;
          const { actor, pcId } = getActor();
          void mutate({ type: "accept", sessionId: session.id, key: crypto.randomUUID(), pageId: id, table,
            pcId, actor, degree }, actor + " · " + degreeLabels[degree] + ". " + table.degrees[degree], () => afterRecord(id));
        });
        accept.disabled = !activeSession(campaign);
        accept.classList.add("degree-choice");
        accept.setAttribute("aria-label", choice.label);
        accept.setAttribute("data-gm-check-action", "degree:" + table.id + ":" + degree);
        const description = element("span", choice.text);
        description.id = "gm-degree-description-" + degree;
        accept.setAttribute("aria-describedby", description.id);
        accept.append(element("strong", choice.label), description);
        block.append(accept);
      }
      const dispositions = element("div");
      dispositions.className = "degree-row";
      for (const type of ["skip", "notApplicable"]) {
        const label = type === "skip" ? "Skip" : "Not applicable";
        const control = button(label, () => {
          const session = activeSession(getCampaign());
          if (!session || isBusy()) return;
          const { actor, pcId } = getActor();
          void mutate({ type, sessionId: session.id, key: crypto.randomUUID(), pageId: id, table,
            pcId, actor }, actor + " · " + label, () => afterRecord(id));
        });
        control.disabled = !activeSession(campaign);
        control.classList.add("degree-btn", "secondary");
        control.setAttribute("data-gm-check-action", type + ":" + table.id);
        dispositions.append(control);
      }
      block.append(dispositions);
      actions.append(block);
    }
    if (!tables.length) actions.append(element("p", "No extractable published checks. Consult the full authored document."));
    const history = element("details");
    history.className = "gm-check-history";
    const count = campaign.outcomes.filter(item => item.pageId === id && (!allowed || allowed.has(item.tableId))).length;
    const historySummary = element("summary", "Challenge log (" + count + ")");
    historySummary.setAttribute("data-gm-check-action", "history");
    history.append(historySummary);
    history.setAttribute("data-count", String(count));
    // Surface the first outcome, then honor the GM's disclosure choice.
    history.open = count > 0 && priorCount === 0 ? true : (historyOpen ?? count > 0);
    const log = element("section");
    renderHistory(log, id, null, tableIds);
    history.append(log);
    actions.append(history);
    for (const detail of actions.querySelectorAll?.("details[data-gm-check-detail]") || []) {
      detail.open = openCorrections.has(detail.getAttribute("data-gm-check-detail"));
    }
    if (focused) {
      const next = [...(actions.querySelectorAll?.("[data-gm-check-action]") || [])]
        .find(control => control.getAttribute("data-gm-check-action") === focused && !control.disabled);
      (next || title).focus?.({ preventScroll: true });
    }
  }

  return renderChecks;
}
