import { element, button } from "../../components/dom.js";
import { renderPublishedContent } from "./published-content.js";
import { mountNarrativeSections } from "./narrative-sections.js";
import { mountPreparedDialogue } from "./prepared-dialogue.js";
import { dashboardFor, headingJumpTargets } from "../../domain/container-dashboard.js";

function renderDashboard(summary) {
  if (!summary) return null;
  const card = element("section");
  card.className = "gm-container-dashboard";
  card.dataset.kind = summary.kind;
  card.append(element("h3", (summary.areaCode ? summary.areaCode + " " : "") + summary.title));
  card.append(element("p", summary.kind + " · " + summary.directArtifacts + " direct artifact" + (summary.directArtifacts === 1 ? "" : "s")));
  const bits = [];
  if (summary.children.acts) bits.push(summary.children.acts + " act" + (summary.children.acts === 1 ? "" : "s"));
  if (summary.children.scenes) bits.push(summary.children.scenes + " scene" + (summary.children.scenes === 1 ? "" : "s"));
  if (summary.children.subscenes) bits.push(summary.children.subscenes + " subscene" + (summary.children.subscenes === 1 ? "" : "s"));
  if (summary.children.encounters) bits.push(summary.children.encounters + " encounter" + (summary.children.encounters === 1 ? "" : "s"));
  if (bits.length) card.append(element("p", bits.join(" · ")));
  card.append(element("p", "Progress " + summary.progress.recorded + " of " + summary.progress.available + " recorded facts at this container (counts only)."));
  if (summary.rosterAtRoot) card.append(element("p", "Party roster is managed at the campaign root."));
  return card;
}

function renderHeadingJumps(narrative) {
  const targets = headingJumpTargets(narrative);
  if (targets.length < 2) return null;
  const nav = element("nav");
  nav.className = "gm-heading-jumps";
  nav.setAttribute("aria-label", "Jump to narrative headings");
  for (const target of targets) {
    nav.append(button(target.label, () => narrative.querySelector("#" + CSS.escape(target.id))?.scrollIntoView({ block: "start" })));
  }
  return nav;
}

/** Compose the current Run surface; navigation and campaign mutations remain outside. */
export function renderEncounterView(data, id, { media, viewer, sectionState, tree, authoredFacts = 0, recordedFacts = 0 }) {
  const heading = [];
  if (data.subtitle) heading.push(element("p", data.subtitle));
  const dashboard = renderDashboard(dashboardFor(tree, id, { authoredFacts, recordedFacts }));
  if (dashboard) heading.push(dashboard);
  const columns = element("div");
  columns.className = "gm-node-panels";
  const read = element("section");
  read.className = "gm-narrative-pane";
  read.append(element("h3", "GM narrative"));
  media.render(read, data);
  const narrative = renderPublishedContent(read, data, { ...viewer.narrativeOptions(id), hideArt: true });
  media.decorateNarrative(narrative);
  mountPreparedDialogue(narrative);
  mountNarrativeSections(narrative, sectionState);
  if (narrative) {
    [...narrative.querySelectorAll("h1,h2,h3,h4,h5,h6")].forEach((node, index) => {
      if (!node.id) node.id = "gm-heading-" + index;
    });
    const jumps = renderHeadingJumps(narrative);
    if (jumps) narrative.before(jumps);
  }
  const actions = element("section");
  actions.className = "gm-mechanics-pane";
  viewer.mount(actions, id);
  columns.append(read, actions);
  return [...heading, columns];
}
