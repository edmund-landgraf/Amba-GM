import { $ } from "./dom.js";
import { THEMES, applyStoredTheme, applyTheme, readThemeId } from "./theme.js";

function setMenuOpen(open) {
  $("account-dropdown").hidden = !open;
  $("account-menu-button").setAttribute("aria-expanded", String(open));
}

function setSettingsOpen(open) {
  $("settings-modal").hidden = !open;
  if (open) $("settings-close").focus();
}

export function setAccountPicture(user) {
  const url = user?.pictureUrl || user?.user?.pictureUrl || user?.picture || "";
  const img = $("account-avatar-img");
  if (typeof url === "string" && url.trim()) {
    img.src = url.trim();
    img.hidden = false;
  } else {
    img.removeAttribute("src");
    img.hidden = true;
  }
}

function renderSwatches() {
  const group = $("theme-swatches");
  const selected = readThemeId();
  group.replaceChildren();
  for (const theme of THEMES) {
    const label = document.createElement("label");
    label.className = "theme-swatch";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "gm-theme";
    input.value = theme.id;
    input.checked = theme.id === selected;
    input.addEventListener("change", () => applyTheme(theme.id));
    const chip = document.createElement("span");
    chip.className = "theme-swatch-chip";
    chip.style.background = theme.accent;
    chip.setAttribute("aria-hidden", "true");
    label.append(input, chip, document.createTextNode(theme.label));
    group.append(label);
  }
}

export function initAccountMenu() {
  applyStoredTheme();
  renderSwatches();
  $("account-menu-button").addEventListener("click", (event) => {
    event.stopPropagation();
    setMenuOpen($("account-dropdown").hidden);
  });
  $("open-settings").addEventListener("click", () => {
    setMenuOpen(false);
    setSettingsOpen(true);
  });
  $("settings-close").addEventListener("click", () => setSettingsOpen(false));
  $("settings-modal").addEventListener("click", (event) => {
    if (event.target === $("settings-modal")) setSettingsOpen(false);
  });
  document.addEventListener("click", (event) => {
    if (!$("account-dropdown").hidden && !event.target.closest(".account-menu")) setMenuOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!$("settings-modal").hidden) setSettingsOpen(false);
    else setMenuOpen(false);
  });
}
