import { element, button } from "../../components/dom.js";
import { availableDegrees, degreeLabels } from "../../domain/outcomes.js";
import { activeSession } from "../../domain/campaigns.js";

/** View-local selection; all campaign writes go through the workspace callback. */
export function createChallengeRenderer({ published, getCampaign, isBusy, getActor, mutate, afterRecord, renderHistory }) {
  const selectedChecks = new Map();
  function renderChecks(actions, id) {
    const campaign = getCampaign();
    const data = published.getPage(id);
    if (!data) return;
    actions.append(element("h3", "Checks and outcomes"));
    const tables = data.challenges || [];
    const selection = tables.find(table => table.id === selectedChecks.get(id)) || tables[0];
    if (tables.length > 1) {
      const choices = element("div");
      choices.className = "gm-artifact-choices";
      choices.setAttribute("role", "group");
      choices.setAttribute("aria-label", "Choose published check");
      for (const table of tables) {
        const control = button(table.title, () => {
          selectedChecks.set(id, table.id);
          actions.replaceChildren();
          renderChecks(actions, id);
        });
        control.setAttribute("aria-pressed", String(table.id === selection?.id));
        choices.append(control);
      }
      actions.append(choices);
    }
    for (const table of selection ? [selection] : []) {
      const block = element("section");
      block.className = "challenge-block";
      block.append(element("h4", table.title), element("p", [...(table.check.skills || []), "DC " + (table.check.dcLabel || table.check.dc)].join(" · ")));
      const recorded = campaign.outcomes.filter(item => item.pageId === id && item.tableId === table.id);
      if (recorded.length) {
        const latest = recorded[recorded.length - 1];
        const accepted = element("p");
        accepted.className = "accepted-result";
        accepted.append(element("strong", "Recorded · " + latest.actor + " · " + latest.label));
        accepted.append(document.createTextNode(" — " + (latest.outcomeText || "")));
        block.append(accepted);
      }
      for (const degree of availableDegrees(table)) {
        const accept = button("", () => {
          const session = activeSession(getCampaign());
          if (!session || isBusy()) return;
          const { actor, pcId } = getActor();
          void mutate({ type: "accept", sessionId: session.id, key: crypto.randomUUID(), pageId: id, table,
            pcId, actor, degree }, actor + " · " + degreeLabels[degree] + ". " + table.degrees[degree], () => afterRecord(id));
        });
        accept.disabled = !activeSession(campaign);
        accept.classList.add("degree-choice");
        accept.setAttribute("aria-label", degreeLabels[degree]);
        const description = element("span", table.degrees[degree]);
        description.id = "gm-degree-description-" + degree;
        accept.setAttribute("aria-describedby", description.id);
        accept.append(element("strong", degreeLabels[degree]), description);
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
        dispositions.append(control);
      }
      block.append(dispositions);
      actions.append(block);
    }
    if (!tables.length) actions.append(element("p", "No extractable published checks. Consult the full authored document."));
    const history = element("details");
    history.className = "gm-check-history";
    const count = campaign.outcomes.filter(item => item.pageId === id).length;
    history.append(element("summary", "Challenge log (" + count + ")"));
    history.open = count > 0;
    const log = element("section");
    renderHistory(log, id);
    history.append(log);
    actions.append(history);
  }

  return renderChecks;
}
