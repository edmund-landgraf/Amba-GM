// Deployment preflight only: never open, migrate, move or delete SQLite.
import { lstatSync, statSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";

function entry(path) {
  try { return lstatSync(path); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function check(envPath, requestedDir) {
  if (!envPath || !requestedDir || !process.env.HOME) throw new Error("Missing preflight paths.");
  const envFile = resolve(envPath);
  const envEntry = entry(envFile);
  if (envEntry && !envEntry.isFile()) throw new Error("GM_ENV must be a regular file, not a symlink.");
  const configured = new Map();
  if (envEntry) {
    // Match the GM server's simple, non-executing .env parser. Check every
    // data-dir occurrence, even those shadowed by the running environment.
    for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const index = trimmed.indexOf("=");
      if (index < 0) continue;
      const key = trimmed.slice(0, index).trim();
      if (key !== "AMBA_GM_DATA_DIR" && key !== "AMBA_GM_RUNTIME_BACKEND") continue;
      const values = configured.get(key) || [];
      values.push(trimmed.slice(index + 1).trim());
      configured.set(key, values);
    }
  }
  const root = dirname(envFile);
  const legacyCwd = process.env.AMBA_GM_LEGACY_CWD;
  if (legacyCwd && !isAbsolute(legacyCwd)) throw new Error("AMBA_GM_LEGACY_CWD must be absolute.");
  const bases = new Set([root, process.cwd(), ...(legacyCwd ? [legacyCwd] : [])]);
  const dirs = new Set([resolve(process.env.HOME, "amba-gm-data"), resolve(root, ".data")]);
  for (const raw of [requestedDir, process.env.AMBA_GM_DATA_DIR, ...(configured.get("AMBA_GM_DATA_DIR") || [])]) {
    if (!raw) continue;
    // Also check unquoted spelling for a service manager that parses dotenv.
    const values = /^(['"]).*\1$/.test(raw) ? [raw, raw.slice(1, -1)] : [raw];
    for (const value of values) for (const base of bases) dirs.add(resolve(base, value));
  }
  for (const dir of dirs) {
    const info = entry(dir);
    if (!info) continue;
    if (!statSync(dir).isDirectory()) throw new Error("Legacy data path is not a directory: " + dir);
    for (const name of ["campaigns.sqlite", "campaigns.sqlite-wal", "campaigns.sqlite-shm", "campaigns.sqlite-journal"]) {
      const path = resolve(dir, name);
      if (entry(path)) throw new Error("Existing SQLite artifact: " + path + ". Stop; a reviewed migration or verified empty-store retirement is required. Preserve the files offline.");
    }
  }
  // A missing or legacy config cannot prove there is no service-managed store.
  // This acknowledgement is never an override for a detected artifact.
  if (configured.get("AMBA_GM_RUNTIME_BACKEND")?.[0] !== "postgres" &&
      process.env.AMBA_GM_LEGACY_INVENTORY_VERIFIED !== "yes") {
    throw new Error("Verify the actual service data directory, stop legacy writes and drain grants, then set AMBA_GM_LEGACY_INVENTORY_VERIFIED=yes. This does not override detected SQLite artifacts.");
  }
}

try {
  check(process.argv[2], process.argv[3]);
  console.log("SQLite cutover preflight: no artifacts in known legacy paths.");
} catch (error) {
  console.error("PostgreSQL cutover refused: " + error.message);
  process.exitCode = 1;
}
