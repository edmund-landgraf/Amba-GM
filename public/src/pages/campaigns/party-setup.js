import { element, button } from "../../components/dom.js";
import { collectPlayerCharacters } from "../../domain/story-tree.js";
import { readWgRosterPreview, partyMembersFromWg } from "../../domain/wg-roster.js";

/** Screen 2: AMBA pregens can be saved. Wanderer's Guide import is an explicit roster write for this playthrough. */
export function openPartySetup({ snapshot, moduleTitle, onContinue, onBack, lookupWgRoster, onImportWgRoster }) {
  const roster = collectPlayerCharacters(snapshot.tree);
  const selected = new Set(roster.map(([id]) => id));
  const root = element("section");
  root.className = "panel party-setup";
  root.append(element("h2", "Choose where the party's PCs come from"));
  root.append(element("p", moduleTitle + " · New campaign setup"));
  const layout = element("div");
  layout.className = "party-layout";
  const sources = element("div");
  sources.className = "party-sources";
  sources.append(Object.assign(element("p", "Character source"), { className: "label" }));
  for (const source of [
    { key: "wgui", mark: "W", title: "Wanderer's Guide", detail: lookupWgRoster ? "Look up a campaign ID, select PCs, then confirm Import selected." : "Campaign ID lookup is not available from this screen.", active: false },
    { key: "foundry", mark: "F", title: "Foundry", detail: "Not in this MVP — actor mapping comes later." },
    { key: "amba", mark: "A", title: "AMBA pregens", detail: "Use characters published with this adventure.", active: true },
  ]) {
    const card = element("div");
    card.className = "party-source" + (source.active ? " active" : source.key === "wgui" && lookupWgRoster ? "" : " disabled");
    const mark = element("span", source.mark);
    mark.className = "sourceicon";
    const copy = element("div");
    copy.append(element("strong", source.title), Object.assign(element("p", source.detail), { className: "muted" }));
    card.append(mark, copy);
    sources.append(card);
  }
  sources.append(Object.assign(element("p", "The published adventure is not copied or edited. Only this campaign's roster is selected."), { className: "notice" }));
  if (lookupWgRoster) {
    const lookup = element("div");
    lookup.className = "wg-roster-lookup";
    const field = element("input");
    field.type = "text";
    field.inputMode = "numeric";
    field.placeholder = "Wanderer's Guide campaign ID";
    field.setAttribute("aria-label", "Wanderer's Guide campaign ID");
    const status = element("p");
    status.className = "muted";
    status.textContent = "Looks up a campaign on the linked Wanderer's Guide account. Discovery does not change the saved party. Import requires an explicit confirm.";
    const results = element("div");
    results.className = "party-roster";
    let lookupGeneration = 0;
    field.addEventListener("input", () => {
      lookupGeneration++;
      results.replaceChildren();
      find.disabled = false;
      status.textContent = "Look up the entered campaign ID to see its roster. Discovery does not save.";
    });
    const find = button("Look up campaign", async () => {
      const campaignId = field.value.trim();
      const generation = ++lookupGeneration;
      results.replaceChildren();
      if (!/^[1-9]\d*$/.test(campaignId)) {
        status.textContent = "Enter a campaign ID.";
        return;
      }
      find.disabled = true;
      status.textContent = "Looking up campaign " + campaignId + "…";
      try {
        const preview = readWgRosterPreview(await lookupWgRoster(campaignId));
        if (generation !== lookupGeneration) return;
        if (!preview) {
          status.textContent = "Wanderer's Guide did not return a roster.";
          return;
        }
        if (!preview.length) {
          status.textContent = "That campaign has no characters you can see.";
          return;
        }
        status.textContent = preview.length + " character" + (preview.length === 1 ? "" : "s") + ". Nothing was saved.";
        const selectedIds = new Set();
        const count = element("p", "0 candidates selected. Confirm Import selected to write this playthrough's roster.");
        const boxes = [];
        let confirmImport;
        const refreshCount = () => {
          count.textContent = selectedIds.size + (selectedIds.size === 1 ? " candidate" : " candidates") + " selected. Confirm Import selected to write this playthrough's roster.";
          if (confirmImport) confirmImport.disabled = !selectedIds.size || !onImportWgRoster;
        };
        const all = button("Select all candidates", () => {
          for (const [id, box] of boxes) { box.checked = true; selectedIds.add(id); }
          refreshCount();
        });
        confirmImport = button("Import selected", async () => {
          if (!onImportWgRoster || !selectedIds.size) return;
          confirmImport.disabled = true;
          status.textContent = "Importing selected characters into this playthrough…";
          try {
            const members = partyMembersFromWg(preview, { campaignId, importedAt: new Date().toISOString(), selectedIds });
            await onImportWgRoster(members, campaignId);
          } catch (error) {
            status.textContent = error instanceof Error ? error.message : "Could not import that roster.";
            confirmImport.disabled = false;
          }
        });
        confirmImport.disabled = true;
        results.append(all);
        for (const pc of preview) {
          const bits = [pc.ancestry, pc.className, pc.level == null ? "" : "level " + pc.level].filter(Boolean).join(" · ");
          const row = element("label");
          row.className = "party-row";
          const box = element("input");
          box.type = "checkbox";
          box.checked = false;
          box.addEventListener("change", () => {
            if (box.checked) selectedIds.add(pc.id);
            else selectedIds.delete(pc.id);
            refreshCount();
          });
          boxes.push([pc.id, box]);
          row.append(box, element("span", pc.name + (bits ? " - " + bits : "")));
          results.append(row);
        }
        results.append(count, confirmImport);
      } catch (error) {
        if (generation !== lookupGeneration) return;
        status.textContent = error instanceof Error ? error.message : "Could not look up that campaign.";
      } finally {
        if (generation === lookupGeneration) find.disabled = false;
      }
    });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        find.click();
      }
    });
    lookup.append(field, find, status, results);
    sources.append(lookup);
  }
  const picker = element("div");
  picker.append(element("h3", "Select the party"));
  picker.append(Object.assign(element("p", "These are pregens from the published adventure. You can change the roster later."), { className: "muted" }));
  const list = element("div");
  list.className = "party-roster";
  const summary = element("p");
  summary.className = "muted";
  function refreshSummary() {
    summary.textContent = selected.size + " PC" + (selected.size === 1 ? "" : "s") + " selected";
  }
  for (const [id, name] of roster) {
    const row = element("label");
    row.className = "party-row";
    const box = element("input");
    box.type = "checkbox";
    box.checked = true;
    box.addEventListener("change", () => {
      if (box.checked) selected.add(id);
      else selected.delete(id);
      refreshSummary();
    });
    row.append(box, element("span", name));
    list.append(row);
  }
  if (!roster.length) list.append(element("p", "This publication has no dedicated PC pages. Outcomes will default to Party."));
  refreshSummary();
  picker.append(list, summary);
  layout.append(sources, picker);
  root.append(layout);
  const bar = element("div");
  bar.className = "row-actions";
  const importParty = button("Save AMBA pregen party", () => onContinue([...selected]));
  importParty.className = "button primary";
  bar.append(button("Back", onBack), importParty);
  root.append(bar);
  return root;
}
