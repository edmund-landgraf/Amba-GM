import { element, button } from "../../components/dom.js";
import { READ_ALOUD_CLASSES } from "./read-aloud.js";

const mounted = new WeakSet();
const interactive = "a,button,input,select,textarea,details,summary,img,table";
const speech = READ_ALOUD_CLASSES.map(name => "." + name).join(",");
const normalize = text => text.trim().toLowerCase().replace(/[.?!…:]+$/u, "").trim();

/** Conservative, presentation-only classification of sanitized authored Q&A. */
export function isDialogueHeader(question, answer) {
  const q = normalize(question), a = normalize(answer);
  return /^(question|questions|if the party asks|if asked|if the pcs ask)$/.test(q) &&
    /^(answer|answers|reply|replies|response|responses|(?:the )?[\p{L}][\p{L} -]{0,60} (?:replies|answers|responds|says))$/u.test(a);
}

export function mountPreparedDialogue(content) {
  if (!content) return;
  for (const table of [...content.querySelectorAll("table")]) {
    if (mounted.has(table) || table.parentElement?.closest("table") ||
        table.closest(speech) || table.querySelector(speech) || table.querySelector("table")) continue;
    const rows = [...table.rows];
    const header = rows[0];
    if (rows.length < 2 || !header || header.cells.length !== 2 ||
        [...header.cells].some(cell => cell.localName !== "th") ||
        (!table.classList.contains("prepared-dialogue") && !isDialogueHeader(header.cells[0].textContent, header.cells[1].textContent))) continue;
    if (rows.some(row => row.cells.length !== 2 || [...row.cells].some(cell => cell.colSpan !== 1 || cell.rowSpan !== 1))) continue;
    const data = rows.slice(1);
    if (data.some(row => [...row.cells].some(cell => cell.localName !== "td" || !cell.textContent.trim()) ||
        row.cells[0].querySelector(interactive))) continue;
    mounted.add(table);
    const wrapper = element("div");
    wrapper.className = "gm-prepared-dialogue";
    for (const name of table.classList) wrapper.classList.add(name);
    const toolbar = element("div");
    toolbar.className = "gm-dialogue-toolbar";
    const label = element("strong", "Prepared dialogue (" + data.length + ")");
    const toggle = button("Full table", () => paint(!full));
    toolbar.append(label, toggle);
    const list = element("div");
    list.className = "gm-dialogue-questions";
    const entries = data.map(row => {
      const [question, answer] = [...row.cells];
      const detail = element("details"), summary = element("summary"), response = element("div");
      response.className = "gm-dialogue-answer";
      // Keep the original sanitized nodes, including links and privacy classes.
      // Copy cell-level semantics to the projection; nothing is shared or spoken.
      for (const name of question.classList) summary.classList.add(name);
      for (const name of answer.classList) response.classList.add(name);
      for (const name of row.classList) detail.classList.add(name);
      for (const name of row.parentElement.classList) detail.classList.add(name);
      detail.append(summary, response);
      list.append(detail);
      return { question, answer, summary, response };
    });
    let full = true;
    function paint(showTable) {
      full = showTable;
      for (const entry of entries) {
        const { question, answer, summary, response } = entry;
        if (full) { question.append(...summary.childNodes); answer.append(...response.childNodes); }
        else { summary.append(...question.childNodes); response.append(...answer.childNodes); }
      }
      table.hidden = !full;
      list.hidden = full;
      toggle.textContent = full ? "Expandable questions" : "Full table";
      toggle.setAttribute("aria-pressed", String(full));
    }
    table.before(wrapper);
    wrapper.append(toolbar, list, table);
    paint(false);
  }
}
