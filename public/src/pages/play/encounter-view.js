import { element } from "../../components/dom.js";
import { renderPublishedContent } from "./published-content.js";
import { mountNarrativeSections } from "./narrative-sections.js";
import { mountPreparedDialogue } from "./prepared-dialogue.js";

/** Compose the current Run surface; navigation and campaign mutations remain outside. */
export function renderEncounterView(data, id, { media, viewer, sectionState }) {
  const heading = [];
  if (data.subtitle) heading.push(element("p", data.subtitle));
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
  const actions = element("section");
  actions.className = "gm-mechanics-pane";
  viewer.mount(actions, id);
  columns.append(read, actions);
  return [...heading, columns];
}
