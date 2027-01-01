import { effectiveType } from "./artifact-context.js";

const shareable = new Set(["handout", "letter", "treasure", "item"]);
const privateClass = /\b(gm-only|gm-note|secret|spoiler|amba-md-gm|designer-note|dmhelp|prep-note)\b/i;

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/** Player share is opt-in per artifact. GM narrative is never a player payload. */
export function playerSafePreview(entry) {
  const type = effectiveType(entry);
  if (!shareable.has(type)) {
    return { allowed: false, reason: "Only selected handouts, letters, treasure and items can be previewed for players." };
  }
  const html = entry.page?.bodyHtml;
  if (typeof html === "string" && privateClass.test(html)) {
    return { allowed: false, reason: "This document includes GM-only markup. Share only fully player-facing artifacts." };
  }
  const title = entry.title || entry.page?.title;
  if (!text(title)) return { allowed: false, reason: "Published title is missing." };
  return {
    allowed: true,
    payload: {
      type,
      title: title.trim(),
      sourceId: entry.id,
      bodyHtml: typeof html === "string" ? html : "",
    },
    delivery: "disabled",
  };
}

export function shareDestinations() {
  return [
    { id: "table", label: "Show at the table", enabled: false },
    { id: "foundry", label: "Foundry grant", enabled: false },
    { id: "discord", label: "Discord", enabled: false },
  ];
}
