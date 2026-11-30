import { element, button } from "../../components/dom.js";

const neutral = new Set(["article", "section", "div"]);
const headingRank = node => /^h[1-6]$/.test(node.localName || "") ? Number(node.localName[1]) : 0;

// Only group sibling headings in an unambiguous, neutral narrative wrapper.
// Never enter read-aloud, private, table, list or authored disclosure blocks.
export function planNarrativeSections(content) {
  if (!content) return null;
  const candidates = [];
  function scan(parent) {
    const nodes = [...parent.childNodes];
    const headings = nodes.filter(headingRank);
    const rank = [2, 3, 4].find(level => headings.filter(node => headingRank(node) === level).length >= 3);
    if (rank) {
      const starts = nodes.flatMap((node, index) => headingRank(node) === rank ? [index] : []);
      const safe = starts.every(index => {
        const node = nodes[index];
        return node.textContent.trim() && !node.classList.length &&
          !node.querySelector("a,button,input,select,textarea,img,[class],details");
      });
      if (!safe || nodes.slice(starts[0]).some(node => headingRank(node) && headingRank(node) < rank)) return;
      candidates.push({ parent, groups: starts.map((start, i) => nodes.slice(start, starts[i + 1] ?? nodes.length)) });
      return;
    }
    for (const node of parent.children) {
      if (neutral.has(node.localName) && !node.classList.length) scan(node);
    }
  }
  scan(content);
  return candidates.length === 1 ? candidates[0] : null;
}

// State belongs to this workspace only, not to the published snapshot or ledger.
export function createNarrativeSections() {
  const states = new Map();
  let current;
  function capture() {
    current?.capture();
  }
  function mount(content, pageId) {
    capture();
    current = undefined;
    const plan = planNarrativeSections(content);
    if (!plan) return;
    const { parent, groups } = plan;
    const state = states.get(pageId) || { full: false, open: new Set([0]) };
    states.set(pageId, state);
    const details = [];
    const toolbar = element("div");
    toolbar.className = "gm-narrative-tools";
    toolbar.setAttribute("role", "group");
    toolbar.setAttribute("aria-label", "Narrative section controls");

    function remember() {
      if (!state.full) state.open = new Set(details.flatMap((node, i) => node.open ? [i] : []));
    }
    function group() {
      groups.forEach((nodes, i) => {
        const disclosure = element("details");
        disclosure.className = "gm-narrative-section";
        disclosure.open = state.open.has(i);
        const summary = element("summary");
        // Move rather than copy: preserve headings, private classes, listeners and audio controls.
        parent.insertBefore(disclosure, nodes[0]);
        disclosure.append(summary);
        summary.append(nodes[0]);
        disclosure.append(...nodes.slice(1));
        details.push(disclosure);
      });
    }
    function ungroup() {
      details.forEach((disclosure, i) => {
        for (const node of groups[i]) parent.insertBefore(node, disclosure);
        disclosure.remove();
      });
      details.length = 0;
    }
    function refresh() {
      mode.textContent = state.full ? "Show sections" : "Full narrative";
      mode.setAttribute("aria-pressed", String(state.full));
      expand.disabled = collapse.disabled = state.full;
    }
    const mode = button("Full narrative", () => {
      if (state.full) {
        state.full = false;
        group();
      } else {
        remember();
        ungroup();
        state.full = true;
      }
      refresh();
    });
    const expand = button("Expand all", () => {
      details.forEach(node => { node.open = true; });
      remember();
    });
    const collapse = button("Collapse all", () => {
      details.forEach(node => { node.open = false; });
      remember();
    });
    const jump = element("select");
    jump.setAttribute("aria-label", "Jump to narrative section");
    const placeholder = element("option", "Jump to section…");
    placeholder.value = "";
    jump.append(placeholder);
    groups.forEach((nodes, i) => {
      const option = element("option", nodes[0].textContent.trim());
      option.value = String(i);
      jump.append(option);
    });
    jump.addEventListener("change", () => {
      if (jump.value === "") return;
      const i = Number(jump.value);
      if (!groups[i]) return;
      if (!state.full) {
        details[i].open = true;
        remember();
      }
      const target = state.full ? groups[i][0] : details[i].firstElementChild;
      if (state.full) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
      jump.value = "";
    });
    toolbar.append(mode, expand, collapse, jump);
    content.before(toolbar);
    if (!state.full) group();
    refresh();
    current = { capture: remember };
  }
  return { mount, capture };
}
