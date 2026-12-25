/** Display rows from the read-only AMBA roster preview. Extra fields are ignored. */
export function readWgRosterPreview(body) {
  if (!body || !Array.isArray(body.characters)) return null;
  const seen = new Set();
  return body.characters.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const id = typeof row.id === "string" && row.id.trim() ? row.id.trim() : "";
    const name = typeof row.name === "string" && row.name.trim() ? row.name.trim() : "";
    if (!id || !name || seen.has(id)) return [];
    seen.add(id);
    return [{
      id,
      name,
      level: typeof row.level === "number" ? row.level : null,
      ancestry: typeof row.ancestry === "string" ? row.ancestry : "",
      className: typeof row.className === "string" ? row.className : "",
    }];
  });
}
