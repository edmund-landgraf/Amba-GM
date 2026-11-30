import { element, button } from "../../components/dom.js";

// A section plan is only a view projection of heading order. It is never a
// checkpoint, story event, or persistent identifier.
export function planNarrativeSections(entries) {
  if (!Array.isArray(entries)) return null;
  const headings = entries.flatMap((entry, index) => entry?.level ? [{ ...entry, index }] : []);
  if (headings.length < 2 || headings.some(h => !Number.isInteger(h.level) || h.level < 1 || h.level > 6 || (typeof h.label !== "string" || !h.label.trim()) || h.unsafe)) return null;
  // A single leading title may precede the repeated section level. All
  // headings of a higher level must be in the preamble, not interleaved.
  for (let level = Math.min(...headings.map(h => h.level)); level <= 6; level++) {
    const starts = headings.filter(h => h.level === level);
    if (starts.length < 2) continue;
    const first = starts[0].index;
    const higher = headings.filter(h => h.level < level);
    if (higher.some(h => h.index >= first) || higher.length > 1) return null;
    // A lower-level heading before the first section is ambiguous: preserve
    // the authored view rather than silently attaching it to the wrong phase.
    if (headings.some(h => h.level > level && h.index < first)) return null;
    return starts.map((h, i) => ({ start: h.index, end: starts[i + 1]?.index ?? entries.length, label: h.label.trim() }));
  }
  return null;
}

const headingLevel = node => /^h[1-6]$/.test(node.localName || "") ? Number(node.localName[1]) : 0;
const neutralWrapper = node => ["div", "section", "article"].includes(node.localName) && !node.classList.length;

function entriesFor(nodes) {
  return nodes.map(node => {
    const level = headingLevel(node);
    if (!level) return null;
    // Moving a semantically marked heading or a heading with an interactive
    // child into a summary can change its meaning or swallow its controls.
    return { level, label: node.textContent, unsafe: Boolean(node.classList.length || node.querySelector("a,button,input,select,textarea,summary,details,[tabindex],img,.gm-only,.gm-note,.secret,.spoiler,.gm-read-aloud,.read-aloud,.readaloud")) };
  });
}
function findSectionRoot(container, depth = 0) {
  if (depth > 8) return null;
  const nodes = [...container.childNodes];
  const entries = entriesFor(nodes);
  const plan = planNarrativeSections(entries);
  if (plan) return { container, nodes, plan };
  // Do not reinterpret malformed headings or headings that carry semantic
  // privacy/narration classes. Search only neutral structural wrappers.
  const direct = entries.filter(Boolean);
  if (direct.length > 1 || direct.some(h => h.unsafe || !h.label?.trim())) return null;
  const nested = [...container.children].filter(neutralWrapper).map(child => findSectionRoot(child, depth + 1)).filter(Boolean);
  // Multiple independent narrative documents have no unambiguous single
  // section sequence. Leave the full sanitized narrative intact.
  return nested.length === 1 ? nested[0] : null;
}

/**
 * Move existing sanitized nodes, never clone or reparse them. Native details
 * retain authored heading nodes, links, media controls, tables and privacy
 * classes. The optional state belongs to this location's workspace only.
 */
export function mountNarrativeSections(content, state = {}) {
  if (!content) return null;
  const found = findSectionRoot(content);
  if (!found) return null;
  const { container, nodes, plan } = found;
  const token = Symbol("narrative mount");
  state.mountToken = token;
  const toolbar = element("div");
  toolbar.className = "gm-narrative-navigation";
  toolbar.setAttribute("role", "group");
  toolbar.setAttribute("aria-label", "Narrative sections");
  const select = element("select");
  select.setAttribute("aria-label", "Jump to narrative section");
  for (const [index, section] of plan.entries()) {
    const option = element("option", section.label);
    option.value = String(index);
    select.append(option);
  }
  let details = [];
  let full = Boolean(state.full);
  let expanded = new Set(Array.isArray(state.expanded) ? state.expanded.filter(i => Number.isInteger(i) && i >= 0 && i < plan.length) : [0]);
  let selected = Number.isInteger(state.selected) && state.selected >= 0 && state.selected < plan.length ? state.selected : 0;
  select.value = String(selected);
  function remember() {
    if (state.mountToken !== token) return;
    if (!full && details.length) expanded = new Set(details.flatMap((d, i) => d.open ? [i] : []));
    state.expanded = [...expanded];
    state.selected = selected;
    state.full = full;
  }
  const jump = button("Jump", () => {
    if (full) return;
    selected = Number(select.value);
    const target = details[selected];
    if (!target) return;
    target.open = true;
    remember();
    target.firstElementChild.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  });
  const expand = button("Expand all", () => {
    for (const detail of details) detail.open = true;
    remember();
  });
  const collapse = button("Collapse all", () => {
    for (const detail of details) detail.open = false;
    remember();
  });
  const toggle = button("Full narrative", () => {
    remember();
    full = !full;
    paint();
  });
  function paint() {
    // Both modes use the same DOM objects and preserve the authored order.
    if (full) {
      container.replaceChildren(...nodes);
      details = [];
    } else {
      details = plan.map((section, i) => {
        const detail = element("details");
        detail.className = "gm-narrative-section";
        detail.open = expanded.has(i);
        const summary = element("summary");
        summary.append(nodes[section.start]);
        detail.append(summary, ...nodes.slice(section.start + 1, section.end));
        detail.addEventListener("toggle", () => {
          if (!full && details[i] === detail) remember();
        });
        return detail;
      });
      container.replaceChildren(...nodes.slice(0, plan[0].start), ...details);
    }
    toggle.setAttribute("aria-pressed", String(full));
    for (const control of [select, jump, expand, collapse]) control.disabled = full;
    remember();
  }
  select.addEventListener("change", () => { selected = Number(select.value); remember(); });
  toolbar.append(select, jump, expand, collapse, toggle);
  content.before(toolbar);
  paint();
  return { state, sectionCount: plan.length };
}
