import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, statSync, rmSync, symlinkSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const script = fileURLToPath(new URL("../tools/update-vps-env.sh", import.meta.url));
function fixture(t) {
  const home = mkdtempSync(resolve(tmpdir(), "gm-cutover-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const gm = resolve(home, "gm");
  mkdirSync(gm);
  const path = resolve(gm, ".env");
  const initial = "# preserve me\nAMBA_GM_RUNTIME_BACKEND=sqlite\nAMBA_GM_RUNTIME_SECRET=" + "a".repeat(64) + "\n";
  const env = { PATH: process.env.PATH, HOME: home, GM_ENV: path, AMBA_GM_LEGACY_INVENTORY_VERIFIED: "yes" };
  const run = overrides => spawnSync("bash", [script], { cwd: gm, env: { ...env, ...overrides }, encoding: "utf8" });
  const assertBlocked = (result, original = initial) => {
    assert.notEqual(result.status, 0, result.stdout);
    assert.equal(readFileSync(path, "utf8"), original);
    assert.doesNotMatch(result.stdout + result.stderr, /a{64}/);
  };
  writeFileSync(path, initial, { mode: 0o600 });
  return { home, gm, path, initial, run, assertBlocked };
}
const options = { skip: process.platform === "win32" ? "VPS Bash script" : false };

test("cutover requires an operator inventory and renders private proxy config", options, t => {
  const f = fixture(t);
  f.assertBlocked(f.run({ AMBA_GM_LEGACY_INVENTORY_VERIFIED: "" }));
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const config = readFileSync(f.path, "utf8");
  assert.match(config, /AMBA_GM_RUNTIME_BACKEND=postgres/);
  assert.match(config, /AMBA_GM_API_BASE=https:\/\/amba.unwhelm.online\/api\/v1/);
  assert.doesNotMatch(config + result.stdout, /AMBA_GM_RUNTIME_SECRET|a{64}/);
  assert.equal(statSync(f.path).mode & 0o777, 0o600);
  assert.equal(f.run({ AMBA_GM_LEGACY_INVENTORY_VERIFIED: "" }).status, 0);
});

test("legacy SQLite history blocks cutover even with operator confirmation", options, t => {
  const f = fixture(t);
  const dir = resolve(f.home, "amba-gm-data");
  mkdirSync(dir);
  const dbPath = resolve(dir, "campaigns.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE campaign_collections(data TEXT); INSERT INTO campaign_collections VALUES ('history');");
  db.close();
  const before = readFileSync(dbPath);
  f.assertBlocked(f.run());
  assert.deepEqual(readFileSync(dbPath), before);
});

for (const suffix of ["", "-wal", "-shm", "-journal"]) {
  test("custom .env relative SQLite artifact " + (suffix || "main") + " blocks cutover even when overridden", options, t => {
    const f = fixture(t);
    const original = f.initial + "  AMBA_GM_DATA_DIR = legacy data\n";
    writeFileSync(f.path, original);
    const dir = resolve(f.gm, "legacy data");
    mkdirSync(dir);
    const artifact = resolve(dir, "campaigns.sqlite" + suffix);
    writeFileSync(artifact, "preserve");
    f.assertBlocked(f.run({ AMBA_GM_DATA_DIR: resolve(f.home, "other") }), original);
    assert.equal(readFileSync(artifact, "utf8"), "preserve");
  });
}

test("explicit service directory, repo .data and dangling SQLite symlink block", options, t => {
  const f = fixture(t);
  const dir = resolve(f.home, "service");
  mkdirSync(dir);
  const data = resolve(dir, "data");
  mkdirSync(data);
  const file = resolve(data, "campaigns.sqlite-wal");
  writeFileSync(file, "");
  f.assertBlocked(f.run({ AMBA_GM_LEGACY_CWD: dir, AMBA_GM_DATA_DIR: "data" }));
  rmSync(file);
  const dot = resolve(f.gm, ".data");
  mkdirSync(dot);
  const link = resolve(dot, "campaigns.sqlite");
  symlinkSync(resolve(dot, "missing"), link);
  f.assertBlocked(f.run());
  rmSync(link);
  assert.equal(f.run().status, 0);
});

test("invalid backend leaves configuration untouched and explicit SQLite still works", options, t => {
  const f = fixture(t);
  f.assertBlocked(f.run({ AMBA_GM_RUNTIME_BACKEND: "typo" }));
  const amba = resolve(f.home, "amba.env");
  writeFileSync(amba, "AMBA_GM_RUNTIME_SECRET=" + "b".repeat(64) + "\n");
  const result = f.run({ AMBA_ENV: amba, AMBA_GM_RUNTIME_BACKEND: "sqlite" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(f.path, "utf8"), /AMBA_GM_RUNTIME_BACKEND=sqlite/);
  assert.doesNotMatch(result.stdout + result.stderr, /b{64}/);
  assert.ok(existsSync(resolve(f.home, "amba-gm-data")));
});
