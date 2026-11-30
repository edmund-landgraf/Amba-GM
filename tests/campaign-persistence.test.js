import test from "node:test";
import assert from "node:assert/strict";
import { resolveCampaignPersistence } from "../public/src/services/campaign-persistence.js";

const production = "https://amba-gm.unwhelm.online";
const local = "http://127.0.0.1:3010";
const status = (persistence, code = 200) => async (url, options) => {
  assert.equal(url, "/api/gm/status");
  assert.equal(options.cache, "no-store");
  return new Response(JSON.stringify({ persistence }), { status: code });
};
const failures = [
  status("postgres", 503),
  status(undefined),
  status("unknown"),
  async () => { throw new Error("network failure"); },
  async () => new Response("invalid JSON"),
];

test("production accepts only the PostgreSQL status", async () => {
  assert.equal(await resolveCampaignPersistence(production, status("postgres")), "postgres");
  for (const origin of [production, "http://amba-gm.unwhelm.online"]) {
    for (const probe of [status("sqlite"), status("none"), ...failures]) {
      await assert.rejects(resolveCampaignPersistence(origin, probe), /requires AMBA PostgreSQL/);
    }
  }
});

test("local development supports both server modes and explicit browser-only mode", async () => {
  for (const [mode, expected] of [["postgres", "postgres"], ["sqlite", "sqlite"], ["none", "browser"]]) {
    assert.equal(await resolveCampaignPersistence(local, status(mode)), expected);
  }
});

test("unknown or failed status never silently selects writable browser storage", async () => {
  for (const probe of failures) {
    await assert.rejects(resolveCampaignPersistence(local, probe), /status is unavailable/);
  }
});
