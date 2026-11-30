import { element, button } from "../../components/dom.js";

// Explicit published semantics, not italics, arbitrary "read" classes,
// generic boxed text, or a nearby heading. Missing markers stay readable.
export const READ_ALOUD_CLASSES = ["read-aloud", "readaloud", "gm-read-aloud", "amba-md-descriptive"];
export const PRIVATE_CLASSES = ["gm-only", "gm-note", "secret", "spoiler", "gm", "designer-note", "dmhelp",
  "sidebar-note", "sidebar-callout", "rules-note", "prep-note", "amba-checklist__note",
  "amba-md-gm", "amba-md-note", "amba-md-warning", "amba-md-clue", "amba-md-treasure",
  "warning-note", "danger-note", "warning", "danger", "rule", "todo"];
const selectorFor = classes => classes.map(name => "." + name).join(",");
const readSelector = selectorFor(READ_ALOUD_CLASSES);
const privateSelector = selectorFor(PRIVATE_CLASSES);
// Never place a second button inside a reference, disclosure summary or label.
// Markers on those elements remain readable without a narration action.
const interactiveSelector = "a,button,summary,label,input,select,textarea,[contenteditable],[role=button],[role=link]";
const passageTags = new Set("article section aside header div span p blockquote strong em b i small li dd dt figure figcaption td th".split(" "));
const mounted = new WeakSet();
const normalize = text => text.replace(/\s+/g, " ").trim();
export const SPEECH_LIMIT = 8000;

function authoredTitle(node) {
  if (!node) return null;
  const heading = /^h[1-6]$/.test(node.localName);
  const label = normalize(node.textContent);
  if (heading && label) return label;
  const strong = node.localName === "strong" || node.localName === "b" ? node :
    node.localName === "p" && node.children.length === 1 && ["strong", "b"].includes(node.firstElementChild.localName) &&
    normalize(node.firstElementChild.textContent) === label ? node.firstElementChild : null;
  // Only an entire standalone, explicitly labelled line is a title.
  return strong && /^read[\s-]*aloud(?:\s*[:—–-]\s*.+)?$/i.test(label) ? label : null;
}

/** Derive speech from a private-filtered clone of an explicitly marked passage.
 * Never modify authored nodes, or take text from a surrounding instruction.
 */
export function collectReadAlouds(content) {
  if (!content) return [];
  const result = [];
  for (const passage of content.querySelectorAll(readSelector)) {
    if (!passageTags.has(passage.localName) || passage.closest(privateSelector + "," + interactiveSelector) || passage.parentElement?.closest(readSelector)) continue;
    const clone = passage.cloneNode(true);
    clone.querySelectorAll(privateSelector + ",.gm-read-aloud-controls,input,select,textarea").forEach(node => node.replaceWith(" "));
    const first = clone.firstElementChild;
    // Do not mistake a heading following leading prose for the passage title.
    const leadingText = first && [...clone.childNodes].slice(0, [...clone.childNodes].indexOf(first)).some(node => normalize(node.textContent));
    const title = !leadingText && authoredTitle(first);
    if (title) first.replaceWith(" ");
    // Preserve boundaries for adjacent block elements and line breaks.
    clone.querySelectorAll("p,div,section,article,aside,blockquote,br,li,dt,dd,tr,td,th,h1,h2,h3,h4,h5,h6").forEach(node => {
      node.prepend(" "); node.append(" ");
    });
    const text = normalize(clone.textContent);
    if (text) result.push({ passage, title: title || "Read-aloud " + (result.length + 1), text });
  }
  return result;
}

/** Presentation only; the single playback owner remains media-controls. */
export function mountReadAlouds(content, { voices, getVoice, changeVoice, toggle, stop }) {
  if (!content || mounted.has(content)) return;
  const passages = collectReadAlouds(content);
  if (!passages.length) return;
  mounted.add(content);
  const toolbar = element("div"); toolbar.className = "gm-voice-toolbar";
  toolbar.setAttribute("role", "group"); toolbar.setAttribute("aria-label", "Read-aloud narration");
  const select = element("select");
  select.setAttribute("aria-label", "AMBA read-aloud voice");
  for (const [id, , label] of voices) {
    const option = element("option", label); option.value = id; select.append(option);
  }
  select.value = getVoice();
  select.addEventListener("change", () => changeVoice(select.value));
  const stopAll = button("Stop narration", stop);
  stopAll.disabled = true;
  const now = element("span");
  now.setAttribute("role", "status");
  toolbar.append(element("strong", "Read-alouds (" + passages.length + ")"), select, stopAll, now);
  content.before(toolbar);
  for (const { passage, title, text } of passages) {
    // Phrasing content is valid inside both paragraph and inline markers.
    const bar = element("span"); bar.className = "gm-read-aloud-controls";
    bar.setAttribute("role", "group"); bar.setAttribute("aria-label", title);
    const name = element("strong", title); name.className = "gm-read-aloud-title";
    const status = element("span"); status.setAttribute("role", "status");
    const view = { title, text, update(state, message = "") {
      const active = state === "loading" || state === "playing";
      play.textContent = active ? "Stop" : "Play read-aloud";
      play.setAttribute("aria-label", (active ? "Stop " : "Play ") + title);
      bar.dataset.narrationState = state;
      status.textContent = message;
      stopAll.disabled = !active;
      now.textContent = active ? (state === "loading" ? "Loading: " : "Playing: ") + title : "";
    } };
    const play = button("Play read-aloud", () => toggle(view));
    play.setAttribute("aria-label", "Play " + title);
    if (text.length > SPEECH_LIMIT) {
      play.disabled = true;
      status.textContent = "Audio unavailable: passage exceeds 8,000 characters.";
    }
    bar.append(name, play, status); passage.prepend(bar);
  }
}
