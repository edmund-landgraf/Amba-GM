import { availableDegrees, degreeLabels } from "./outcomes.js";

// Normalize explicitly authored choices for display. Preserve source IDs.
export function projectAuthoredChoices({ id, title, choices } = {}) {
  const nonempty = value => typeof value === "string" && value.trim().length > 0;
  if (![id, title].every(nonempty) || !Array.isArray(choices)) return null;
  const seen = new Set();
  const projected = [];
  for (const choice of choices) {
    if (!choice || ![choice.id, choice.label, choice.text].every(nonempty) || seen.has(choice.id)) return null;
    seen.add(choice.id);
    projected.push({ id: choice.id, label: choice.label, text: choice.text });
  }
  return projected.length ? { id, title, choices: projected } : null;
}

// The current AMBA signed runtime accepts PF2e degree IDs. Keep this adapter
// separate from the display model until AMBA publishes a general choice contract.
export function projectCheckChoices(table) {
  return projectAuthoredChoices({
    id: table?.id,
    title: table?.title,
    choices: availableDegrees(table).map(degree => ({
      id: degree, label: degreeLabels[degree], text: table.degrees[degree],
    })),
  });
}

// Proposed optional payload on a frozen GM artifact. Ignore unknown versions
// and malformed data. This projection never grants permission to record.
export function publishedArtifactChoices(entry) {
  const data = entry?.data;
  if (!data || data.broken || entry.page?.metadata?.shortcutBroken) return null;
  const source = data.resolvedSource || data;
  const definition = source.payload?.gmChoices;
  if (definition?.version !== 1 || !Array.isArray(definition.choices)) return null;
  return projectAuthoredChoices({
    id: source.id,
    title: source.title,
    choices: definition.choices.map(choice => choice && ({
      id: choice.id, label: choice.label, text: choice.deliveryText,
    })),
  });
}
