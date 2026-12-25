import { $ } from "../../components/dom.js";
import { setMessage } from "../../components/status.js";
import { state } from "../../application/session.js";
import { apiGet, apiBaseUrl, lookupWgRoster, resolveSyndicateReaderUrl } from "../../services/amba.js";
import { openCampaigns } from "../campaigns/index.js";
import { openWorkspace } from "../play/index.js";
import { openPartySetup } from "../campaigns/party-setup.js";
import { activeSession, campaignScope } from "../../domain/campaigns.js";
import { indexPublishedAdventure } from "../../domain/published-adventure.js";
import { campaignStore } from "../../services/campaign-store.js";
import { previewCampaignStore } from "../../services/preview-campaign-store.js";
import { serverCampaignStore } from "../../services/server-campaign-store.js";
import { resolveCampaignPersistence } from "../../services/campaign-persistence.js";

const modulePanel = $("module-panel");
const overviewPanel = $("overview-panel");

function appendFact(list, label, value) {
  if (value === undefined || value === null || value === "") return;
  const item = document.createElement("div");
  item.className = "fact-item";
  item.setAttribute("role", "listitem");
  const dt = document.createElement("dt");
  dt.textContent = label;
  const dd = document.createElement("dd");
  dd.textContent = String(value);
  item.append(dt, dd);
  list.append(item);
}

let overviewRequest = 0;

export async function openOverview() {
  const request = ++overviewRequest;
  const module = state.selectedModule;
  if (!module) return;
  modulePanel.classList.add("hidden");
  overviewPanel.classList.remove("hidden");
  document.querySelector(".intro")?.setAttribute("hidden", "");
  $("overview-title").textContent = module.title;
  const subtitle = module.subtitle?.trim() || "";
  $("overview-subtitle").textContent = subtitle;
  $("overview-subtitle").classList.toggle("hidden", !subtitle);
  const description = $("overview-description");
  description.textContent = subtitle
    ? ""
    : "Module details are loaded from AMBA. Full adventure content will appear when the read-only published snapshot is connected.";
  description.classList.toggle("hidden", Boolean(subtitle));
  $("publication-status").className = `status ${module.publicationStatus === "published" ? "published" : "draft"}`;
  $("publication-status").textContent = module.publicationStatus === "published" ? "Published" : "Draft";
  const facts = $("overview-facts");
  facts.replaceChildren();
  appendFact(facts, "Setting", module.setting);
  appendFact(facts, "Level", module.levelRange);
  appendFact(facts, "Ruleset", module.ruleset);
  appendFact(facts, "Version", module.versionLabel || null);
  appendFact(facts, "Last updated", module.updatedAt ? new Date(module.updatedAt).toLocaleDateString() : null);
  const count = module._count;
  if (count) {
    appendFact(facts, "Adventure areas", count.containers);
    appendFact(facts, "Player characters", count.pcs);
    appendFact(facts, "NPCs", count.npcs);
  }
  const note = $("overview-note");
  const browse = $("browse-button");
  const open = $("start-button");
  browse.disabled = true;
  browse.onclick = null;
  open.disabled = true;
  open.onclick = null;
  open.textContent = "Manage campaigns";
  open.removeAttribute("title");
  note.textContent = "Checking the published adventure…";
  setMessage("");
  let readerUrl = null;
  try {
    let fullMeta = null;
    try {
      const status = await apiGet(`/modules/${encodeURIComponent(module.id)}/syndication`);
      fullMeta = status.syndications?.full;
      readerUrl = resolveSyndicateReaderUrl(fullMeta);
      if (Array.isArray(fullMeta?.publishedPageIds)) {
        appendFact(facts, "Published pages", fullMeta.publishedPageIds.length);
      }
      if (fullMeta?.refreshedAt) {
        appendFact(facts, "Full export refreshed", new Date(fullMeta.refreshedAt).toLocaleString());
      }
    } catch {
      /* Syndication metadata is optional; GM tree endpoint is authoritative. */
    }
    if (request !== overviewRequest) return;
    let snapshot;
    try {
      snapshot = await apiGet(`/modules/${encodeURIComponent(module.id)}/syndication/gm`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (error?.status === 404 || /no full tree export/i.test(message)) {
        note.textContent =
          `No full tree export on ${apiBaseUrl}. In AMBA open Module → Syndication → Refresh full export (the same AMBA you signed into). Setting Publication to Published is not enough.`;
        return;
      }
      throw error;
    }
    if (request !== overviewRequest) return;
    if (
      snapshot.moduleId !== module.id ||
      !snapshot.revision ||
      !Array.isArray(snapshot.tree) ||
      !snapshot.pages
    ) {
      throw new Error("Invalid published adventure.");
    }
    if (!fullMeta?.refreshedAt && snapshot.revision) {
      appendFact(facts, "Full export revision", snapshot.revision);
    }
    if (!Array.isArray(fullMeta?.publishedPageIds) && snapshot.pages) {
      const count = Object.keys(snapshot.pages).length;
      if (count) appendFact(facts, "Published pages", count);
    }
    note.textContent = "The full publication is ready.";
    async function openSnapshot(usePreview) {
      browse.disabled = true;
      open.disabled = true;
      note.textContent = "Loading the published tree…";
      try {
        const identity = user => user?.user?.id || user?.id;
        const ownerId = identity(state.user);
        if (!ownerId || identity(await apiGet("/auth/me")) !== ownerId) throw new Error("AMBA account changed. Reconnect before opening campaigns.");
        const snapshot = await apiGet(`/modules/${encodeURIComponent(module.id)}/syndication/gm`);
        if (identity(await apiGet("/auth/me")) !== ownerId) throw new Error("AMBA account changed. Reconnect before opening campaigns.");
        if (request !== overviewRequest) return;
        if (snapshot.moduleId !== module.id || !snapshot.revision || !Array.isArray(snapshot.tree) || !snapshot.pages) throw new Error("Invalid published adventure.");
        const published = indexPublishedAdventure(snapshot);
        const coverage = published.artifactDataCoverage;
        const coverageText = coverage.available < coverage.total
          ? `${coverage.available} / ${coverage.total} — republish to enable all artifact fields`
          : `${coverage.available} / ${coverage.total}`;
        const previousCoverage = facts.querySelector("[data-artifact-coverage]");
        if (previousCoverage) previousCoverage.textContent = coverageText;
        else {
          appendFact(facts, "Structured artifact data", coverageText);
          facts.lastElementChild.dataset.artifactCoverage = "true";
        }
        if (usePreview) {
          const store = previewCampaignStore();
          const campaign = await store.create({ id: crypto.randomUUID(), name: "UI preview", revision: snapshot.revision });
          const begin = async partyPcIds => {
            const saved = await store.change({
              id: campaign.id, revision: campaign.revision, expectedVersion: campaign.version,
              command: { type: "setParty", partyPcIds },
            });
            openWorkspace(snapshot, module.title, saved, store, () => {
              overviewPanel.classList.remove("hidden");
              document.querySelector(".intro").hidden = false;
              browse.disabled = false;
              open.disabled = false;
            }, readerUrl, overviewPanel);
            overviewPanel.classList.add("hidden");
            document.querySelector(".intro").hidden = true;
            note.textContent = "Preview mode — outcomes stay in this tab only.";
          };
          const setup = openPartySetup({
            snapshot,
            moduleTitle: module.title,
            onBack: () => { setup.remove(); browse.disabled = false; open.disabled = false; },
            onContinue: partyPcIds => { setup.remove(); void begin(partyPcIds); },
            lookupWgRoster,
          });
          overviewPanel.before(setup);
        } else {
          const scope = campaignScope(new URL(apiBaseUrl, location.href).href, ownerId, module.id);
          const persistence = await resolveCampaignPersistence(location.origin);
          const browserStore = () => campaignStore(window.indexedDB, scope);
          const server = persistence === "postgres" || persistence === "sqlite";
          const store = server ? serverCampaignStore(ownerId, module.id) : browserStore();
          let legacyStore;
          if (server) try { legacyStore = browserStore(); } catch {}
          await openCampaigns({
            snapshot, moduleTitle: module.title, ownerId, store, legacyStore, readerUrl,
            storageNote: server
              ? persistence === "postgres"
                ? "Campaigns are saved in AMBA PostgreSQL for your account. Exports contain GM-private history."
                : "Campaigns are saved on the GM server for your AMBA account. Exports contain GM-private history."
              : "Campaigns are saved in this browser for your AMBA account and module. They survive refresh. Production will use AMBA Postgres.",
            exit: () => {
              overviewPanel.classList.remove("hidden");
              document.querySelector(".intro").hidden = false;
            }, isCurrent: () => request === overviewRequest,
          });
          if (request !== overviewRequest) return;
          overviewPanel.classList.add("hidden");
          document.querySelector(".intro").hidden = true;
          note.textContent = server ? "Full publication ready." : "Full publication ready. Campaigns are stored in this browser until Postgres is enabled.";
        }
      } catch (error) {
        if (request === overviewRequest) note.textContent = "Could not open the published tree. " + error.message;
      } finally {
        if (request === overviewRequest) {
          browse.disabled = false;
          open.disabled = false;
        }
      }
    }
    browse.onclick = () => void openSnapshot(true);
    browse.disabled = false;
    open.onclick = async () => {
      await openSnapshot(false);
    };
    open.disabled = false;
  } catch (error) {
    if (request === overviewRequest) note.textContent = error.message || "Could not load the full syndication.";
  }
}
function identityOf(user) {
  return user?.user?.id || user?.id;
}

async function runtimeFor(module) {
  const ownerId = identityOf(state.user);
  if (!ownerId || identityOf(await apiGet("/auth/me")) !== ownerId) {
    throw new Error("AMBA account changed. Reconnect before opening campaigns.");
  }
  let readerUrl = null;
  try {
    const status = await apiGet(`/modules/${encodeURIComponent(module.id)}/syndication`);
    readerUrl = resolveSyndicateReaderUrl(status.syndications?.full);
  } catch {
    /* The GM tree is authoritative when syndication metadata is missing. */
  }
  let snapshot;
  try {
    snapshot = await apiGet(`/modules/${encodeURIComponent(module.id)}/syndication/gm`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (error?.status === 404 || /no full tree export/i.test(message)) {
      throw new Error(`No full tree export on ${apiBaseUrl}. In AMBA open Module → Syndication → Refresh full export.`);
    }
    throw error;
  }
  if (identityOf(await apiGet("/auth/me")) !== ownerId) throw new Error("AMBA account changed. Reconnect before opening campaigns.");
  if (snapshot.moduleId !== module.id || !snapshot.revision || !Array.isArray(snapshot.tree) || !snapshot.pages) {
    throw new Error("Invalid published adventure.");
  }
  const scope = campaignScope(new URL(apiBaseUrl, location.href).href, ownerId, module.id);
  let persistence = "none";
  try {
    const gm = await fetch("/api/gm/status", { cache: "no-store" });
    if (gm.ok) persistence = (await gm.json()).persistence || "none";
  } catch { /* browser store below */ }
  const browserStore = () => campaignStore(window.indexedDB, scope);
  const server = persistence === "postgres" || persistence === "sqlite";
  const store = server ? serverCampaignStore(ownerId, module.id) : browserStore();
  let legacyStore;
  if (server) try { legacyStore = browserStore(); } catch { /* local history stays unread */ }
  return {
    snapshot, readerUrl, ownerId, store, legacyStore,
    storageNote: server
      ? "Campaigns are saved on the GM server for your AMBA account. Exports contain GM-private history."
      : "Campaigns are saved in this browser for your AMBA account and module. They survive refresh. Production will use AMBA Postgres.",
  };
}

function hideChooser() {
  modulePanel.classList.add("hidden");
  document.querySelector(".intro")?.setAttribute("hidden", "");
}

function showChooser() {
  overviewPanel.classList.add("hidden");
  modulePanel.classList.remove("hidden");
  document.querySelector(".intro")?.removeAttribute("hidden");
}

async function openPlay(ctx, campaign) {
  hideChooser();
  openWorkspace(ctx.snapshot, state.selectedModule.title, campaign, ctx.store, () => {
    showChooser();
  }, ctx.readerUrl, modulePanel);
}

export async function listSessionsFromModule(module) {
  state.selectedModule = module;
  setMessage("Loading sessions…");
  try {
    const ctx = await runtimeFor(module);
    hideChooser();
    await openCampaigns({
      snapshot: ctx.snapshot,
      moduleTitle: module.title,
      ownerId: ctx.ownerId,
      store: ctx.store,
      legacyStore: ctx.legacyStore,
      readerUrl: ctx.readerUrl,
      storageNote: ctx.storageNote,
      exit: showChooser,
      isCurrent: () => state.selectedModule?.id === module.id,
    });
    setMessage("");
  } catch (error) {
    showChooser();
    setMessage(error.message || "Could not list sessions.", "error");
  }
}

export async function startSessionFromModule(module) {
  state.selectedModule = module;
  setMessage("Starting a session…");
  try {
    const ctx = await runtimeFor(module);
    const matching = (await ctx.store.list())
      .filter(campaign => campaign.revision === ctx.snapshot.revision)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const active = matching.find(campaign => activeSession(campaign));
    if (!active && matching.length > 1) {
      setMessage("Several campaigns use this module. Pick one from the session list.");
      await listSessionsFromModule(module);
      return;
    }
    let campaign = active || matching[0];
    if (!campaign) {
      campaign = await ctx.store.create({ id: crypto.randomUUID(), name: module.title, revision: ctx.snapshot.revision });
    }
    const launch = async (latest) => {
      let saved = latest;
      if (!activeSession(saved)) {
        saved = await ctx.store.change({
          id: saved.id,
          revision: saved.revision,
          expectedVersion: saved.version,
          command: { type: "start", sessionId: crypto.randomUUID(), pageId: null },
        });
      }
      await openPlay(ctx, saved);
      setMessage("Session " + activeSession(saved).number + " is open.");
    };
    if (!Array.isArray(campaign.partyPcIds)) {
      hideChooser();
      const setup = openPartySetup({
        snapshot: ctx.snapshot,
        moduleTitle: module.title,
        onBack: () => { setup.remove(); showChooser(); setMessage(""); },
        lookupWgRoster,
        onContinue: async partyPcIds => {
          const saved = await ctx.store.change({
            id: campaign.id, revision: campaign.revision, expectedVersion: campaign.version,
            command: { type: "setParty", partyPcIds },
          });
          setup.remove();
          await launch(saved);
        },
      });
      modulePanel.before(setup);
      return;
    }
    await launch(campaign);
  } catch (error) {
    showChooser();
    setMessage(error.message || "Could not start a session.", "error");
  }
}

$("open-overview-button").addEventListener("click", openOverview);
$("back-button").addEventListener("click", () => {
  ++overviewRequest;
  overviewPanel.classList.add("hidden");
  modulePanel.classList.remove("hidden");
  document.querySelector(".intro")?.removeAttribute("hidden");
});
