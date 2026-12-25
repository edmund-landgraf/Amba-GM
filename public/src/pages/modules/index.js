import { $ } from "../../components/dom.js";
import { setMessage } from "../../components/status.js";
import { state } from "../../application/session.js";
import { apiGet, apiBaseUrl } from "../../services/amba.js";
import { listSessionsFromModule, openOverview, startSessionFromModule } from "../overview/index.js";
import { setAccountPicture } from "../../components/account-menu.js";

const connectButton = $("connect-button");
const modulePanel = $("module-panel");

function accountLabel(user) {
  const name = user?.name || user?.email || user?.user?.email;
  return name ? String(name) : null;
}

function setConnected(connected, user) {
  const label = connected && accountLabel(user);
  $("connection-state").textContent = label ? `Connected (${label})` : connected ? "Connected to AMBA" : "Not connected";
  $("connection-state").classList.toggle("connected", connected);
  setAccountPicture(connected ? user : null);
  $("connect-panel").classList.toggle("hidden", connected);
  modulePanel.classList.toggle("hidden", !connected);
}

function moduleMetaLine(module) {
  return [module.setting, module.levelRange, module.ruleset].filter(Boolean).join(" · ") || "Owned published module";
}

function fillModuleDetails(container, module) {
  container.replaceChildren();
  const details = document.createElement("p");
  details.className = "muted module-details-meta";
  details.textContent = moduleMetaLine(module);
  const status = document.createElement("span");
  status.className = `status ${module.publicationStatus === "published" ? "published" : "draft"}`;
  status.textContent = module.publicationStatus === "published" ? "Published" : "Draft";
  const hint = document.createElement("p");
  hint.className = "muted";
  hint.textContent = "Play from the full published adventure. Draft edits stay in Authoring until the next publication.";
  container.append(details, status, hint);
}

let moduleMenu;

function closeModuleMenu() {
  moduleMenu?.remove();
  moduleMenu = null;
}

function showModuleMenu(module, x, y) {
  closeModuleMenu();
  const menu = document.createElement("div");
  menu.className = "module-menu";
  menu.setAttribute("role", "menu");
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  const actions = [
    ["Start session", () => startSessionFromModule(module)],
    ["List sessions", () => listSessionsFromModule(module)],
    ["Open GM overview", () => {
      state.selectedModule = module;
      state.expandedModuleId = module.id;
      loadModuleOptions();
      void openOverview();
    }],
  ];
  for (const [label, run] of actions) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "module-menu-item";
    item.setAttribute("role", "menuitem");
    item.textContent = label;
    item.addEventListener("click", () => {
      closeModuleMenu();
      void run();
    });
    menu.append(item);
  }
  document.body.append(menu);
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - rect.width - 8)}px`;
  if (rect.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - rect.height - 8)}px`;
  moduleMenu = menu;
}

document.addEventListener("click", event => {
  if (moduleMenu && !moduleMenu.contains(event.target)) closeModuleMenu();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeModuleMenu();
});
window.addEventListener("scroll", closeModuleMenu, true);

function syncSelection() {
  const module = state.selectedModule;
  $("open-overview-button").disabled = !module;
}

function loadModuleOptions() {
  const list = $("module-list");
  list.replaceChildren();
  if (!state.modules.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No published modules yet.";
    list.append(empty);
    syncSelection();
    return;
  }
  const expandedId = state.expandedModuleId;
  for (const module of state.modules) {
    const expanded = expandedId === module.id;
    const item = document.createElement("div");
    item.className = "module-accordion" + (expanded ? " is-expanded" : "");
    item.setAttribute("role", "listitem");

    const header = document.createElement("button");
    header.type = "button";
    header.id = `module-toggle-${module.id}`;
    header.className = "module-row";
    header.setAttribute("aria-expanded", String(expanded));
    header.setAttribute("aria-controls", `module-body-${module.id}`);
    const name = document.createElement("strong");
    name.textContent = module.title;
    const meta = document.createElement("span");
    meta.className = "muted module-row-meta";
    meta.textContent = [module.ruleset, module.publicationStatus === "published" ? "Published" : "Draft"].filter(Boolean).join(" · ");
    const chevron = document.createElement("span");
    chevron.className = "module-row-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.textContent = expanded ? "▾" : "▸";
    header.append(name, meta, chevron);
    header.addEventListener("click", () => {
      if (state.expandedModuleId === module.id) {
        state.expandedModuleId = null;
        state.selectedModule = null;
      } else {
        state.expandedModuleId = module.id;
        state.selectedModule = module;
      }
      loadModuleOptions();
    });

    const body = document.createElement("div");
    body.id = `module-body-${module.id}`;
    body.className = "module-details";
    body.hidden = !expanded;
    body.setAttribute("role", "region");
    body.setAttribute("aria-labelledby", header.id);
    if (expanded) fillModuleDetails(body, module);

    item.addEventListener("contextmenu", event => {
      event.preventDefault();
      showModuleMenu(module, event.clientX, event.clientY);
    });
    item.append(header, body);
    list.append(item);
  }
  syncSelection();
}

async function loadModules(options = {}) {
  const { silent = false } = options;
  setMessage("Loading your AMBA module list…");
  connectButton.disabled = true;
  try {
    const user = await apiGet("/auth/me");
    const modules = await apiGet("/modules?status=published");
    if (!Array.isArray(modules)) throw new Error("AMBA returned an unexpected module list.");
    state.user = user;
    state.modules = modules.filter((item) => item && typeof item.id === "string" && typeof item.title === "string");
    const previousId = state.selectedModule?.id;
    const stillHere = previousId && state.modules.some((m) => m.id === previousId);
    if (stillHere) {
      state.selectedModule = state.modules.find((m) => m.id === previousId);
      state.expandedModuleId = previousId;
    } else if (state.modules.length === 1) {
      state.selectedModule = state.modules[0];
      state.expandedModuleId = state.modules[0].id;
    } else {
      state.selectedModule = null;
      state.expandedModuleId = null;
    }
    setConnected(true, user);
    loadModuleOptions();
    if (state.modules.length) {
      setMessage(`${state.modules.length} published module${state.modules.length === 1 ? "" : "s"} ready for Play Now.`);
    } else {
      const all = await apiGet("/modules?status=both");
      const drafts = Array.isArray(all)
        ? all.filter((item) => item?.publicationStatus !== "published")
        : [];
      if (drafts.length) {
        const names = drafts.slice(0, 3).map((m) => m.title).join(", ");
        const more = drafts.length > 3 ? ` (+${drafts.length - 3} more)` : "";
        setMessage(
          `Signed in, but Play Now only lists Published modules. You have ${drafts.length} draft${drafts.length === 1 ? "" : "s"} (${names}${more}). In AMBA, set Publication to Published and refresh full syndication.`,
          "error"
        );
      } else {
        setMessage("No modules in this AMBA account yet.");
      }
    }
  } catch (error) {
    setConnected(false);
    const msg = error instanceof Error ? error.message : "Could not connect to AMBA.";
    const needsSignIn = /sign-in/i.test(msg);
    const stackHint = `GM uses ${apiBaseUrl}. Sign in opens AMBA and leaves that app open. This screen checks for the session.`;
    if (silent && needsSignIn) {
      setMessage(`Sign in to AMBA in this browser, then connect. ${stackHint}`);
    } else if (needsSignIn) {
      setMessage(`${msg} ${stackHint}`);
    } else {
      setMessage(msg, "error");
    }
  } finally {
    connectButton.disabled = false;
  }
}
connectButton.addEventListener("click", () => void loadModules());
$("refresh-button").addEventListener("click", () => void loadModules());

let sessionWatch = 0;
function watchForSession() {
  if (sessionWatch) return;
  const tick = () => {
    const waiting = !$("connect-panel").classList.contains("hidden");
    if (!waiting) {
      window.clearInterval(sessionWatch);
      sessionWatch = 0;
      return;
    }
    if (document.hidden || connectButton.disabled) return;
    void loadModules({ silent: true });
  };
  document.addEventListener("visibilitychange", tick);
  sessionWatch = window.setInterval(tick, 4000);
}

watchForSession();
void loadModules({ silent: true });
