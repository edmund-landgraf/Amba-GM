const kinds = Object.freeze({
  checklist: "checklist",
  reward: "reward",
  hazard: "hazard",
  table: "table",
});

const text = value => typeof value === "string" && value.trim().length > 0;
const unique = values => new Set(values).size === values.length;

export const mechanicKinds = kinds;

export function validateMechanics(rows) {
  if (rows === undefined) return [];
  if (!Array.isArray(rows) || !unique(rows.map(row => row?.key))) throw new Error("Invalid mechanics ledger.");
  for (const row of rows) {
    if (!row || !text(row.key) || !text(row.pageId) || !text(row.sourceId) || !Object.hasOwn(kinds, row.kind) ||
        !text(row.label) || !text(row.sessionId) || !text(row.recordedAt) || !Number.isFinite(Date.parse(row.recordedAt))) {
      throw new Error("Invalid mechanics record.");
    }
    if (row.kind === "table") {
      if (!text(row.resultText) || (row.roll != null && !(Number.isInteger(row.roll) && row.roll >= 1))) {
        throw new Error("Invalid table result.");
      }
    }
    if (row.kind === "reward" && row.xp != null && !(Number.isInteger(row.xp) && row.xp >= 0 && row.xp <= 1000000)) {
      throw new Error("Invalid reward amount.");
    }
  }
  return rows;
}

function requireActive(campaign, sessionId) {
  const session = campaign.sessions.find(s => s.id === sessionId && s.endedAt === null);
  if (!session) throw new Error("Start a session before recording a GM mechanic.");
  return session;
}

export function applyMechanic(campaign, command, now) {
  const mechanics = validateMechanics(campaign.mechanics);
  switch (command.type) {
    case "recordMechanic": {
      requireActive(campaign, command.sessionId);
      if (mechanics.some(row => row.key === command.key)) throw new Error("Mechanic already recorded.");
      if (!text(command.key) || !text(command.pageId) || !text(command.sourceId) || !Object.hasOwn(kinds, command.kind) ||
          !text(command.label)) throw new Error("Invalid mechanic identity.");
      const row = {
        key: command.key,
        kind: command.kind,
        pageId: command.pageId,
        sourceId: command.sourceId,
        label: command.label.trim(),
        sessionId: command.sessionId,
        recordedAt: now,
      };
      if (command.kind === "table") {
        if (!text(command.resultText)) throw new Error("A table result needs authored text.");
        row.resultText = command.resultText.trim();
        if (command.roll != null) row.roll = command.roll;
        if (command.manual) row.manual = true;
      }
      if (command.kind === "reward" && command.xp != null) row.xp = command.xp;
      if (command.kind === "checklist" && text(command.itemId)) row.itemId = command.itemId;
      if (command.kind === "hazard" && text(command.disposition)) row.disposition = command.disposition;
      return { ...campaign, mechanics: [...mechanics, row] };
    }
    case "removeMechanic": {
      if (!mechanics.some(row => row.key === command.key)) throw new Error("The selected mechanic no longer exists.");
      return { ...campaign, mechanics: mechanics.filter(row => row.key !== command.key) };
    }
    default:
      throw new Error("Unknown mechanic operation.");
  }
}

export function awardedXp(mechanics) {
  return validateMechanics(mechanics).reduce((sum, row) => sum + (row.kind === "reward" && Number.isInteger(row.xp) ? row.xp : 0), 0);
}

export function activityFromMechanics(mechanics) {
  return validateMechanics(mechanics).slice().sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
}
