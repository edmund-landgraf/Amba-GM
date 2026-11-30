// Production campaigns must never be created in a browser or on a GM SQLite server.
const productionHost = "amba-gm.unwhelm.online";

export async function resolveCampaignPersistence(origin, fetchStatus = fetch) {
  const production = new URL(origin).hostname === productionHost;
  let persistence;
  try {
    const response = await fetchStatus("/api/gm/status", { cache: "no-store" });
    if (response.ok) persistence = (await response.json())?.persistence;
  } catch { /* Unknown status is not permission to write. */ }
  if (production && persistence !== "postgres") {
    throw new Error("Production campaign storage requires AMBA PostgreSQL. Saved campaigns are unavailable; Browse adventure remains a temporary preview.");
  }
  if (persistence === "postgres" || persistence === "sqlite") return persistence;
  // Only an explicit development status enables the existing browser store.
  if (!production && persistence === "none") return "browser";
  throw new Error("Campaign storage status is unavailable. Retry or use Browse adventure; no local campaign was created.");
}
