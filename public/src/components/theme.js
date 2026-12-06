/** Same eight accents as AMBA (`uiAccentPref`). Button fill uses the darker stop so white label text stays readable. */
export const THEME_PREF_KEY = "ambaGm.theme";

export const THEMES = [
  { id: "gold", label: "Gold", accent: "#c9a227", button: "#8a7020", bar: "#2e2810", mark: "#f3e7c0" },
  { id: "lemon", label: "Lemon", accent: "#e8d44a", button: "#8a7a18", bar: "#2c2a10", mark: "#f7f3c4" },
  { id: "peach", label: "Peach", accent: "#f4b478", button: "#a86a32", bar: "#3a2618", mark: "#f8e4d0" },
  { id: "coral", label: "Coral", accent: "#f09a88", button: "#a85848", bar: "#3a201c", mark: "#f8ddd8" },
  { id: "mint", label: "Mint", accent: "#86dca0", button: "#2f7a48", bar: "#163428", mark: "#d4f0de" },
  { id: "sky", label: "Sky", accent: "#7cc8f0", button: "#3a74a0", bar: "#163044", mark: "#d4ecf8" },
  { id: "lilac", label: "Lilac", accent: "#c8b4f4", button: "#7058a8", bar: "#241c38", mark: "#ebe4f8" },
  { id: "rose", label: "Rose", accent: "#f4a0c0", button: "#a05070", bar: "#3a1828", mark: "#f8dce6" },
];

const BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]));

export function readThemeId() {
  try {
    const stored = localStorage.getItem(THEME_PREF_KEY);
    return BY_ID.has(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function applyTheme(id) {
  const theme = BY_ID.get(id);
  if (!theme) return;
  const root = document.documentElement;
  root.style.setProperty("--green", theme.button);
  root.style.setProperty("--green-dark", theme.bar);
  root.style.setProperty("--mark", theme.mark);
  root.style.setProperty("--gold", theme.accent);
  try {
    localStorage.setItem(THEME_PREF_KEY, id);
  } catch {
    // private browsing
  }
}

export function applyStoredTheme() {
  const id = readThemeId();
  if (id) applyTheme(id);
}
