import { element, button } from "../../components/dom.js";
import { indexPublishedAdventure } from "../../domain/published-adventure.js";
import { createArtifactViewer } from "./artifact-viewer.js";
import { createMediaControls } from "./media-controls.js";
import { activeSession } from "../../domain/campaigns.js";
import { collectPlayerCharacters, containsPage, filterStoryTree, projectStoryActs, projectContainerNavigation, findNavigationOwner } from "../../domain/story-tree.js";
import { effectiveType } from "../../domain/artifact-context.js";
import { integrationChips } from "../../domain/integrations.js";
import { renderSessionControls } from "./session-controls.js";
import { renderOutcomeHistory } from "./outcome-history.js";
import { renderCampaignView, renderSessionHistory } from "./campaign-views.js";
import { renderPlayersView, renderGmDirectory, renderTrackingView, renderReportsView } from "./tracking-views.js";
import { createChallengeRenderer } from "./challenge-view.js";
import { renderEncounterView } from "./encounter-view.js";
import { renderStoryTree } from "./story-navigation.js";
import { activeRosterNames } from "../../domain/wg-roster.js";
import { releaseNarrativeSections } from "./narrative-sections.js";

export function openWorkspace(snapshot, moduleTitle, initialCampaign, store, exit, readerUrl, mountAfter) {
  let campaign = initialCampaign;
  let busy = false;
  let currentId = null;
  let mountedEncounter;
  const sectionStates = new Map();
  let activeTab = "run";
  let closed = false;
  const media = createMediaControls();
  const published = indexPublishedAdventure(snapshot);
  const renderChecks = createChallengeRenderer({
    published,
    getCampaign: () => campaign,
    isBusy: () => busy,
    getActor: () => ({ actor: pcs.get(selectedPc) || "Party", pcId: selectedPc || null }),
    mutate,
    afterRecord: id => { selectPc(""); show(id); },
    renderHistory,
  });
  const viewer = createArtifactViewer(snapshot, published, readerUrl, {
    renderChecks, mutate, getCampaign: () => campaign, isBusy: () => busy,
  });
  const root = element("section");
  root.className = "gm-workspace";
  const pageShell = document.getElementById("app");
  pageShell?.classList.add("gm-wide");
  const back = button("Back to campaigns", () => {
    if (busy) return;
    closed = true;
    releaseMountedEncounter();
    media.stop();
    pageShell?.classList.remove("gm-wide");
    root.remove();
    exit();
  });
  const heading = element("h2", moduleTitle);
  const layout = element("div");
  layout.className = "gm-layout";
  const nav = element("nav");
  nav.setAttribute("aria-label", "Published adventure");
  const page = element("article");
  const tabBar = element("p");
  tabBar.className = "gm-tabs";
  tabBar.setAttribute("role", "tablist");
  const pcs = new Map();
  let selectedPc = "";
  let currentButton;
  const sessionControls = element("section");
  const feedback = element("p");
  feedback.className = "workspace-feedback";
  feedback.setAttribute("role", "status");
  feedback.setAttribute("aria-live", "polite");
  const tabButtons = {};

  function setTab(tab) {
    activeTab = tab;
    if (tab !== "run") media.stop();
    for (const [name, control] of Object.entries(tabButtons)) {
      const selected = name === tab;
      control.setAttribute("aria-selected", String(selected));
      control.classList.toggle("active", selected);
    }
    if (tab === "run" && currentId) show(currentId);
    else if (tab === "history") showHistory();
    else if (tab === "campaign") showCampaign();
    else if (tab === "players") fillPage("Players", ...renderPlayersView({ snapshot, campaign }));
    else if (tab === "gm") fillPage("GM references", ...renderGmDirectory({ snapshot, consult }));
    else if (tab === "tracking") fillPage("Tracking", ...renderTrackingView({ snapshot, containerId: currentId, consult }));
    else if (tab === "reports") fillPage("Reports", ...renderReportsView({ snapshot, campaign, wgLinked: Boolean(campaign.partyRoster?.length) }));
  }

  for (const [id, label] of [["run", "Run"], ["campaign", "Campaign"], ["history", "History"], ["players", "Players"], ["gm", "GM"], ["tracking", "Tracking"], ["reports", "Reports"]]) {
    const tab = button(label, () => { if (!busy) setTab(id); });
    tab.setAttribute("role", "tab");
    tabButtons[id] = tab;
    tabBar.append(tab);
  }

  function refreshControls() {
    renderSessionControls(sessionControls, campaign, {
      busy,
      revision: snapshot.revision,
      start: () => void mutate({ type: "start", sessionId: crypto.randomUUID(), pageId: currentId }, "Session started."),
      end: () => {
        const active = activeSession(campaign);
        if (!busy && active && window.confirm("End session " + active.number + "? Recorded outcomes will remain available."))
          void mutate({ type: "end", sessionId: active.id }, "Session ended. Chronicle updated.", () => setTab("history"));
      },
    });
  }

  function setFeedback(text, kind = "") {
    feedback.textContent = text;
    if (kind) feedback.dataset.kind = kind;
    else delete feedback.dataset.kind;
  }

  async function mutate(command, message, after) {
    if (busy || closed) return false;
    busy = true;
    root.setAttribute("aria-busy", "true");
    refreshControls();
    setFeedback("");
    let succeeded = false;
    try {
      const updated = await store.change({
        id: campaign.id,
        revision: campaign.revision,
        expectedVersion: campaign.version,
        command,
      });
      const saved = (await store.list()).find((c) => c.id === updated.id);
      if (!saved || saved.version !== updated.version) {
        throw new Error("Campaign save did not complete. Check browser storage or GM server configuration.");
      }
      campaign = saved;
      succeeded = true;
    } catch (error) {
      setFeedback(
        (error.message || "Campaign update failed.") + " Reopen the campaign to confirm its saved state.",
        "error"
      );
    } finally {
      busy = false;
      root.removeAttribute("aria-busy");
      refreshControls();
    }
    if (!succeeded || closed) return false;
    if (after) after();
    else if (activeTab === "history") showHistory();
    else if (activeTab === "campaign") showCampaign();
    else if (currentId) show(currentId);
    if (message) setFeedback(message + " Saved.", "success");
    return true;
  }

  function renderHistory(log, pageId = null, sessionId = null, tableIds = null) {
    renderOutcomeHistory(log, { snapshot, campaign, mutate }, pageId, sessionId, tableIds);
  }

  function openPageFromCampaign(pageId) {
    if (busy) return;
    const owner = findNavigationOwner(snapshot.tree, pageId);
    if (!owner || !navigation.some(node => containsPage(node, owner))) return;
    treeQuery = ""; search.value = ""; renderTree(owner);
    const choice = [...nav.querySelectorAll("button[data-page-id]")].find(item => item.dataset.pageId === owner);
    if (choice) choice.click();
  }

  function releaseMountedEncounter() {
    if (!mountedEncounter) return;
    releaseNarrativeSections(sectionStates.get(mountedEncounter.id));
    mountedEncounter = undefined;
  }

  function fillPage(title, ...nodes) {
    releaseMountedEncounter();
    page.replaceChildren(tabBar, element("h2", title), ...nodes);
  }

  function consult(id) {
    const data = published.getPage(id);
    if (!data) return;
    const notice = element("p", "Consulting a published document. The active play location is unchanged.");
    const ret = button("Return to play location", () => { if (!busy) setTab("run"); });
    fillPage(data.title, notice, ret);
    const host = element("section");
    host.className = "gm-consult-pane";
    viewer.mount(host, id);
    page.append(host);
  }

  function showCampaign() {
    currentButton?.removeAttribute("aria-current");
    fillPage("Locations and campaign history", ...renderCampaignView({ snapshot, campaign, story, navigation, openPageFromCampaign }));
    feedback.textContent = "";
  }

  function showHistory() {
    currentButton?.removeAttribute("aria-current");
    currentButton = undefined;
    fillPage("Session and outcome history", ...renderSessionHistory({ snapshot, campaign, renderHistory }));
    feedback.textContent = "";
  }

  function show(id) {
    const data = published.getPage(id);
    if (!data) return;
    currentId = id;
    syncTreeSelection();
    // Outcome/session refreshes do not rebuild the authored narrative. Keep
    // its DOM, section expansion, focus and media controls in place.
    if (mountedEncounter?.id === id && page.contains(mountedEncounter.columns)) {
      viewer.mount(mountedEncounter.actions, id);
    } else {
      releaseMountedEncounter();
      media.enter(id);
      if (!sectionStates.has(id)) sectionStates.set(id, {});
      const authoredFacts = published.artifactsFor(id).filter(entry => ["checklist", "challenge", "trap", "treasure", "item"].includes(effectiveType(entry))).length;
      const recordedFacts = campaign.outcomes.filter(row => row.pageId === id).length +
        (campaign.mechanics || []).filter(row => row.pageId === id).length;
      const nodes = renderEncounterView(data, id, {
        media, viewer, sectionState: sectionStates.get(id), tree: snapshot.tree, authoredFacts, recordedFacts,
      });
      const columns = nodes.at(-1);
      fillPage(data.title, ...nodes);
      mountedEncounter = { id, columns, actions: columns.lastElementChild };
    }
    feedback.textContent = "";
  }

  const party = Array.isArray(initialCampaign.partyPcIds) ? initialCampaign.partyPcIds : null;
  for (const [id, title] of collectPlayerCharacters(snapshot.tree)) {
    if (!party || party.includes(id)) pcs.set(id, title);
  }
  for (const [id, name] of activeRosterNames(initialCampaign)) pcs.set(id, name);

  let treeQuery = "";
  function chooseStoryNode(node, choice) {
    if (busy) return;
    const open = () => {
      currentButton?.removeAttribute("aria-current");
      currentButton = choice;
      choice.setAttribute("aria-current", "page");
      activeTab = "run";
      setTab("run");
    };
    const active = activeSession(campaign);
    if (active && campaign.lastPageId !== node.pageId) {
      void mutate({ type: "position", sessionId: active.id, pageId: node.pageId }, "", () => {
        currentId = node.pageId;
        open();
        show(node.pageId);
      });
    } else {
      currentId = node.pageId;
      open();
      show(node.pageId);
    }
  }

  const story = projectStoryActs(snapshot.tree);
  const navigation = projectContainerNavigation(snapshot.tree);
  const resumePage = findNavigationOwner(snapshot.tree, campaign.lastPageId);
  nav.setAttribute("aria-label", "Story acts");
  const treeTop = element("div");
  treeTop.className = "treetop";
  treeTop.append(element("strong", "Adventure"));
  const search = element("input");
  search.type = "search";
  search.placeholder = "Search scenes";
  search.setAttribute("aria-label", "Search published scenes");
  const treeHost = element("div");
  function syncTreeSelection() {
    currentButton?.removeAttribute("aria-current");
    currentButton = activeTab === "run" ? [...nav.querySelectorAll("button[data-page-id]")].find(choice => choice.dataset.pageId === currentId) : undefined;
    currentButton?.setAttribute("aria-current", "page");
  }
  function renderTree(expandTarget) {
    const filtered = filterStoryTree(navigation, treeQuery);
    treeHost.replaceChildren(renderStoryTree(filtered, {
      published, pages: snapshot.pages, forceOpen: Boolean(treeQuery.trim()),
      expandTarget, getCurrentId: () => currentId, resumePage, onChoose: chooseStoryNode,
    }));
    syncTreeSelection();
  }
  search.addEventListener("input", () => {
    treeQuery = search.value;
    renderTree();
  });
  treeTop.append(search);
  nav.append(treeTop, treeHost);
  renderTree();
  const roster = element("fieldset");
  roster.append(element("legend", "Record for"));
  function selectPc(id) {
    selectedPc = id;
    for (const control of roster.querySelectorAll("button")) control.setAttribute("aria-pressed", String(control.dataset.pc === id));
  }
  for (const [id, name] of [["", "Party"], ...pcs]) {
    const control = button(name, () => selectPc(selectedPc === id ? "" : id));
    control.dataset.pc = id;
    roster.append(control);
  }
  selectPc("");
  const sidebar = element("aside");
  sidebar.append(nav);
  const toolbar = element("div"); toolbar.className = "gm-workspace-toolbar";
  const toggleTree = button("Hide adventure tree", () => {
    const hidden = layout.classList.toggle("gm-tree-hidden");
    sidebar.hidden = hidden; splitter.hidden = hidden;
    toggleTree.textContent = hidden ? "Show adventure tree" : "Hide adventure tree";
    toggleTree.setAttribute("aria-expanded", String(!hidden));
  });
  toggleTree.setAttribute("aria-expanded", "true");
  const splitter = element("div");
  splitter.className = "gm-tree-splitter";
  splitter.tabIndex = 0;
  splitter.setAttribute("role", "separator");
  splitter.setAttribute("aria-orientation", "vertical");
  splitter.setAttribute("aria-label", "Resize adventure tree");
  let treeWidth = 240;
  function resizeTree(value) {
    treeWidth = Math.max(180, Math.min(420, value));
    layout.style.setProperty("--gm-tree-width", treeWidth + "px");
    splitter.setAttribute("aria-valuenow", String(treeWidth));
  }
  splitter.setAttribute("aria-valuemin", "180"); splitter.setAttribute("aria-valuemax", "420"); resizeTree(treeWidth);
  splitter.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    splitter.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  splitter.addEventListener("pointermove", event => {
    if (splitter.hasPointerCapture(event.pointerId)) resizeTree(event.clientX - layout.getBoundingClientRect().left);
  });
  splitter.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    resizeTree(event.key === "Home" ? 180 : event.key === "End" ? 420 : treeWidth + (event.key === "ArrowLeft" ? -20 : 20));
  });
  const statusChips = element("p");
  statusChips.className = "gm-integration-status";
  for (const chip of integrationChips({ ambaConnected: true, wgLinked: Boolean(initialCampaign.partyRoster?.length), foundryPaired: false })) {
    const mark = element("span", chip.label);
    mark.className = "gm-status-chip";
    mark.title = chip.state;
    statusChips.append(mark);
  }
  toolbar.append(toggleTree, sessionControls, roster, statusChips);
  layout.append(sidebar, splitter, page);
  const reader = element("a", "Read full syndication");
  reader.href = readerUrl;
  reader.target = "_blank";
  reader.rel = "noopener noreferrer";
  root.append(back, reader, heading, toolbar, feedback, layout);
  mountAfter.after(root);
  refreshControls();
  setTab("run");
  const choices = [...nav.querySelectorAll("button[data-page-id]")];
  const first = choices.find(choice => choice.dataset.pageId === resumePage) || choices[0];
  if (first) {
    currentButton = first;
    first.setAttribute("aria-current", "page");
    show(first.dataset.pageId);
  } else fillPage(moduleTitle, element("p", story.length ? "Expand an act to choose a story node." : "This publication has no story acts."));
}