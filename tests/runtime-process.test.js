import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const secret = randomBytes(32).toString("hex");
const moduleId = "fixture-module";
const revision = "fixture-revision";
const table = { id: "check", title: "Shrine", degrees: { success: "The symbol is visible.", failure: "No clue." } };

async function freePort() {
  const probe = createTcpServer();
  await new Promise((resolve, reject) => probe.once("error", reject).listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return port;
}

async function fixture(t, backend, data, apiBase = "") {
  const port = await freePort();
  const origin = "http://127.0.0.1:" + port;
  let child;
  let stderr = "";
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const stopped = new Promise(resolve => child.once("exit", resolve));
    child.kill();
    await stopped;
  }
  t.after(stop);
  async function start() {
    stderr = "";
    child = spawn(process.execPath, ["tools/dev-server.mjs"], {
      cwd: root, stdio: ["ignore", "ignore", "pipe"],
      env: { ...process.env, PORT: String(port), AMBA_GM_RUNTIME_BACKEND: backend,
        AMBA_GM_RUNTIME_ORIGIN: origin, AMBA_GM_API_BASE: apiBase,
        AMBA_GM_RUNTIME_SECRET: backend === "sqlite" ? secret : "", AMBA_GM_DATA_DIR: data },
    });
    child.stderr.on("data", chunk => { stderr += chunk; });
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null || child.signalCode !== null) break;
      try {
        const status = await fetch(origin + "/api/gm/status", { signal: AbortSignal.timeout(1000) });
        if (status.ok && (await status.json()).persistence === backend) return;
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.fail("GM process did not report expected backend: " + stderr);
  }
  async function execute(operation, owner = "gm-a", expectedStatus = 200) {
    const iat = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(JSON.stringify({ v: 1, aud: origin, sub: owner, moduleId, iat, exp: iat + 60, operation })).toString("base64url");
    const token = payload + "." + createHmac("sha256", Buffer.from(secret, "hex")).update(payload).digest("base64url");
    const response = await fetch(origin + "/api/gm/campaigns/execute", {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ token }), signal: AbortSignal.timeout(5000),
    });
    const result = await response.json();
    assert.equal(response.status, expectedStatus, JSON.stringify(result));
    return result.result;
  }
  await start();
  return { start, stop, execute };
}

test("real GM process: party, outcomes, restart, correction, removal, stale/replay and account isolation", async t => {
  const data = mkdtempSync(join(tmpdir(), "amba-gm-process-"));
  const f = await fixture(t, "sqlite", data);
  try {
    let campaign = await f.execute({ action: "create", id: "campaign-1", name: "Fixture", revision });
    const command = cmd => ({ action: "change", id: campaign.id, revision, expectedVersion: campaign.version, command: cmd });
    const change = async cmd => { campaign = await f.execute(command(cmd)); };
    await change({ type: "setParty", partyPcIds: ["pc1"] });
    await change({ type: "start", sessionId: "s1", pageId: "act1" });
    const accept = command({ type: "accept", sessionId: "s1", key: "o1", pageId: "enc1", table, pcId: "pc1", actor: "Kota", degree: "success" });
    campaign = await f.execute(accept);
    await f.execute(accept, "gm-a", 409);
    await f.execute({ ...accept, command: { type: "setParty", partyPcIds: [] } }, "gm-a", 409);
    await f.stop();
    await f.start();
    assert.deepEqual(await f.execute({ action: "list" }), [campaign]);
    assert.deepEqual(campaign.partyPcIds, ["pc1"]);
    assert.equal(campaign.outcomes[0].pcId, "pc1");
    assert.deepEqual(await f.execute({ action: "list" }, "gm-b"), []);
    await f.execute(command({ type: "setParty", partyPcIds: [] }), "gm-b", 409);
    assert.deepEqual(await f.execute({ action: "list" }), [campaign]);
    await change({ type: "end", sessionId: "s1" });
    await change({ type: "correct", key: "o1", pageId: "enc1", table, degree: "failure" });
    assert.equal(campaign.outcomes[0].outcomeText, "No clue.");
    await change({ type: "remove", key: "o1" });
    await f.stop();
    await f.start();
    assert.deepEqual(await f.execute({ action: "list" }), [campaign]);
    assert.deepEqual(campaign.outcomes, []);
    assert.deepEqual(campaign.partyPcIds, ["pc1"]);
  } finally { await f.stop(); rmSync(data, { recursive: true, force: true }); }
});

test("real PostgreSQL proxy process never opens or modifies the SQLite fixture and fails closed", async t => {
  const data = mkdtempSync(join(tmpdir(), "amba-gm-proxy-process-"));
  const path = join(data, "campaigns.sqlite");
  const bytes = Buffer.from("Existing legacy database fixture; never open in proxy mode");
  writeFileSync(path, bytes);
  let calls = 0;
  const upstream = createHttpServer(async (req, res) => {
    calls++;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    assert.deepEqual(Object.keys(body), ["token"]);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ result: [{ id: "remote" }] }));
  });
  await new Promise((resolve, reject) => upstream.once("error", reject).listen(0, "127.0.0.1", resolve));
  const apiBase = "http://127.0.0.1:" + upstream.address().port + "/api/v1";
  let f;
  try {
    f = await fixture(t, "postgres", data, apiBase);
    assert.deepEqual(await f.execute({ action: "list" }), [{ id: "remote" }]);
    await f.stop();
    await f.start();
    assert.deepEqual(await f.execute({ action: "list" }), [{ id: "remote" }]);
    assert.equal(calls, 2);
    await new Promise(resolve => upstream.close(resolve));
    await f.execute({ action: "list" }, "gm-a", 502);
    assert.deepEqual(readFileSync(path), bytes);
    assert.deepEqual(readdirSync(data), ["campaigns.sqlite"]);
  } finally {
    await f?.stop();
    if (upstream.listening) await new Promise(resolve => upstream.close(resolve));
    rmSync(data, { recursive: true, force: true });
  }
});
