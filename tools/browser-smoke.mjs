// Browser smoke against a disposable, mocked AMBA publication; no production calls.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const probe = createServer();
await new Promise((resolve, reject) => probe.once("error", reject).listen(0, "127.0.0.1", resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const origin = "http://127.0.0.1:" + port;
const moduleId = "module-smoke";
const revision = "2026-11-27T00:00:00Z";
const snapshot = {
  moduleId, revision, contractVersion: 2,
  tree: [{ kind: "module", children: [
    { typeKey: "acts", children: [{ kind: "container", typeKey: "act", title: "Act 1", pageId: "act1",
      children: [{ kind: "container", typeKey: "scene", title: "Scene 1", pageId: "scene1", children: [
        { id: "enc1", kind: "container", typeKey: "encounter", title: "Shrine encounter", pageId: "enc1", children: [
          { id: "11111111-1111-4111-8111-111111111111", pageId: "11111111-1111-4111-8111-111111111111", kind: "artifact", typeKey: "challenge", title: "Shrine document" },
          { id: "22222222-2222-4222-8222-222222222222", pageId: "22222222-2222-4222-8222-222222222222", kind: "artifact", typeKey: "random_table", title: "Water tables" }
        ] }
      ] }] }] },
    { kind: "pc", title: "Kota", pageId: "pc1" },
    { kind: "pc", title: "Other pregen", pageId: "pc2" }
  ] }],
  pages: {
    act1: { title: "Act 1", challenges: [] },
    scene1: { title: "Scene 1", challenges: [] },
    enc1: { title: "Shrine encounter", bodyHtml: '<p>Full GM guidance remains visible.</p><div class="amba-md-descriptive"><h5>Read aloud</h5><p>The chamber is silent.</p><div class="amba-md-gm">Private secret.</div></div><a data-node-id="33333333-3333-4333-8333-333333333333" href="/syndicate/smoke/n/33333333-3333-4333-8333-333333333333">Consult gate rules</a><section class="syndication-artifact" data-synd-content-id="11111111-1111-4111-8111-111111111111"><p>Duplicate embedded artifact</p></section>', challenges: [{
      id: "check1", title: "Shrine check", check: { skills: ["Nature"], dc: 16 },
      degrees: { success: "The symbol is visible.", failure: "No useful clue." }
    }, { id: "check2", title: "Crossing check", check: { skills: ["Athletics"], dc: 15 }, degrees: { success: "The crossing is safe." } },
    { id: "check3", title: "Runoff check", check: { skills: ["Crafting"], dc: 17 }, degrees: { success: "The runoff is diverted." } }] },
    "11111111-1111-4111-8111-111111111111": { title: "Shrine document", typeKey: "challenge", bodyHtml: "<h3>Full local challenge</h3><p>Check Nature DC 16.</p>", gmArtifact: { id: "11111111-1111-4111-8111-111111111111", typeKey: "challenge", payload: {} } },
    "22222222-2222-4222-8222-222222222222": { title: "Water tables", typeKey: "random_table", bodyHtml: "<h3>Stream</h3><table><thead><tr><th>Roll (d2)</th><th>Encounter</th></tr></thead><tbody><tr><td>1</td><td>Quiet water</td></tr><tr><td>2</td><td>Crab</td></tr></tbody></table><h3>Mansion</h3><table><thead><tr><th>Roll (d2)</th><th>Encounter</th></tr></thead><tbody><tr><td>1</td><td>Quiet hall</td></tr><tr><td>2</td><td>Scamp</td></tr></tbody></table>", gmArtifact: { id: "22222222-2222-4222-8222-222222222222", typeKey: "random_table", payload: { die: "1d2", tableCount: 2 } } },
    "33333333-3333-4333-8333-333333333333": { title: "Gate rules", bodyHtml: "<p>Published gate rules.</p>" },
    pc1: { title: "Kota", challenges: [] },
    pc2: { title: "Other pregen", challenges: [] }
  }
};
const secret = "a".repeat(64);
const data = mkdtempSync(join(tmpdir(), "amba-gm-browser-"));
const startServer = () => spawn(process.execPath, ["tools/dev-server.mjs"], {
  env: { ...process.env, PORT: String(port), AMBA_GM_RUNTIME_BACKEND: "sqlite", AMBA_GM_RUNTIME_SECRET: secret, AMBA_GM_RUNTIME_ORIGIN: origin, AMBA_GM_DATA_DIR: data }, stdio: "inherit"
});
let server = startServer();
let browser;
let page;
async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) throw new Error("Local GM server exited before readiness.");
    try {
      const status = await fetch(origin + "/api/gm/status");
      if (status.ok && (await status.json()).persistence === "sqlite") return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.fail("Local GM server did not report SQLite fixture persistence.");
}
const errors = [];
async function newPage(ownerId = "gm-smoke") {
  const context = await browser.newContext();
  await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.accept());
  await context.route("**/config.js", route => route.fulfill({
    contentType: "application/javascript",
    body: 'window.AMBA_GM_CONFIG = ' + JSON.stringify({ apiBaseUrl: origin + "/api/v1", appUrl: origin }) + ';'
  }));
  await context.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/tts/speak")) {
      return route.fulfill({ status: 502, json: { error: "Mock speech unavailable" } });
    }
    if (path.endsWith("/gm-runtime-authorize")) {
      const { ownerId: requestedOwner, ...operation } = route.request().postDataJSON();
      if (requestedOwner !== ownerId) return route.fulfill({ status: 403, json: { error: "Wrong account" } });
      if (operation.command?.type === "accept" || operation.command?.type === "correct") {
        const cmd = operation.command;
        const table = snapshot.pages[cmd.pageId]?.challenges.find(t => t.id === cmd.tableId);
        if (!table?.degrees[cmd.degree]) return route.fulfill({ status: 409, json: { error: "Wrong source" } });
        delete cmd.tableId;
        cmd.table = { id: table.id, title: table.title, degrees: { [cmd.degree]: table.degrees[cmd.degree] } };
        if (cmd.type === "accept") cmd.actor = cmd.pcId === "pc1" ? "Kota" : "Party";
      }
      const iat = Math.floor(Date.now() / 1000);
      const payload = Buffer.from(JSON.stringify({ v: 1, aud: origin, sub: ownerId, moduleId, iat, exp: iat + 60, operation })).toString("base64url");
      return route.fulfill({ json: { token: payload + "." + createHmac("sha256", Buffer.from(secret, "hex")).update(payload).digest("base64url") } });
    }
    const responses = {
      "/api/v1/auth/me": { user: { id: ownerId } },
      "/api/v1/modules": [{ id: moduleId, title: "Smoke adventure", publicationStatus: "published" }],
      ["/api/v1/modules/" + moduleId + "/syndication"]: { syndications: { full: { url: origin + "/syndicate/smoke", publishedPageIds: Object.keys(snapshot.pages) } } },
      ["/api/v1/modules/" + moduleId + "/syndication/gm"]: snapshot
    };
    if (!Object.hasOwn(responses, path)) return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: responses[path] });
  });
  return page;
}
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
  page = await newPage();
  const button = name => page.getByRole("button", { name, exact: true });
  const visible = async locator => locator.waitFor({ state: "visible", timeout: 10000 });
  const history = () => page.getByRole("tab", { name: "History", exact: true });
  const campaignButton = (name, action) => page.getByRole("heading", { name, exact: true }).locator("..").getByRole("button", { name: action, exact: true });
  async function chooseModule() {
    await page.goto(origin);
    await visible(page.locator("#module-panel"));
    await page.locator("#module-list").getByRole("button", { name: /Smoke adventure/ }).click();
    await button("Open GM overview").click();
    await button("Manage campaigns").click();
    await visible(button("Start a new game"));
  }
  await chooseModule();
  await page.getByRole("textbox", { name: "New campaign name" }).fill("First table");
  await button("Start a new game").click();
  await campaignButton("First table", "Resume campaign").click();
  await page.getByRole("checkbox", { name: "Kota", exact: true }).check();
  await page.getByRole("checkbox", { name: "Other pregen", exact: true }).uncheck();
  await button("Import PCs to campaign").click();
  await button("Start session 1").click();
  await visible(button("End session 1"));
  assert.equal(await button("Other pregen").count(), 0, "Only selected pregens are shown");
  await page.getByRole("searchbox", { name: "Search published scenes" }).fill("Shrine encounter");
  await button("Shrine encounter (2)").click();
  await visible(page.getByRole("heading", { name: "Shrine encounter", exact: true }));
  await visible(page.getByText("Full GM guidance remains visible.", { exact: true }));
  await button("Hide adventure tree").click();
  assert.equal(await page.getByRole("navigation", { name: "Story acts" }).isVisible(), false);
  await visible(button("End session 1"));
  await button("Show adventure tree").click();
  const splitter = page.getByRole("separator", { name: "Resize adventure tree" });
  await splitter.focus();
  await page.keyboard.press("End");
  assert.equal(await splitter.getAttribute("aria-valuenow"), "420");
  await page.keyboard.press("Home");
  assert.equal(await splitter.getAttribute("aria-valuenow"), "180");
  await page.getByLabel("AMBA read-aloud voice").selectOption("en-GB-SoniaNeural");
  const speech = page.waitForRequest(req => new URL(req.url()).pathname.endsWith("/tts/speak"));
  await button("Play read-aloud").click();
  const speechPayload = (await speech).postDataJSON();
  assert.deepEqual(speechPayload, { text: "The chamber is silent.", gender: "female", voiceId: "en-GB-SoniaNeural" });
  await visible(page.getByText("AMBA speech audio is unavailable.", { exact: true }));
  await visible(page.getByText("Check Nature DC 16.", { exact: true }));
  assert.equal(await page.getByText("Duplicate embedded artifact").count(), 0);
  await button("Random tables (1)").click();
  assert.equal(await button("Roll d2").count(), 2);
  await button("Roll d2").first().click();
  await visible(page.locator(".gm-local-roll").first().getByRole("status").getByText(/not recorded/));
  await button("Consult gate rules").click();
  await visible(page.getByText("Published gate rules.", { exact: true }));
  await visible(page.getByText("Full GM guidance remains visible.", { exact: true }));
  await button("Back to references").click();
  await button("Checks").click();
  const publishedCheck = title => page.getByRole("button", { name: new RegExp("^" + title + "(?: — |$)") });
  await publishedCheck("Runoff check").click();
  await visible(page.getByText("The runoff is diverted.", { exact: true }));
  assert.equal(await page.getByText("The symbol is visible.", { exact: true }).isVisible(), false);
  await publishedCheck("Crossing check").click();
  await visible(page.getByText("The crossing is safe.", { exact: true }));
  await publishedCheck("Shrine check").click();
  await button("Kota").click();
  await button("Success").getByText("The symbol is visible.", { exact: true }).click();
  await visible(page.getByRole("heading", { name: "Kota · Shrine check · Success", exact: true }));
  console.log("PASS: auto-connect, campaign creation, selected pregens, session start, navigation and accepted outcome");

  // Verify data remains after process restart and in a fresh browser profile.
  await page.context().close();
  const stopped = new Promise(resolve => server.once("exit", resolve));
  server.kill();
  await stopped;
  server = startServer();
  await waitForServer();
  page = await newPage();
  await chooseModule();
  await campaignButton("First table", "Resume session 1").click();
  await visible(button("Kota"));
  assert.equal(await button("Other pregen").count(), 0, "Persisted roster is restored");
  const first = await page.evaluate(async ({ moduleId }) => {
    const { serverCampaignStore } = await import("/src/services/server-campaign-store.js");
    return (await serverCampaignStore("gm-smoke", moduleId).list()).find(c => c.name === "First table");
  }, { moduleId });
  assert.deepEqual(first.partyPcIds, ["pc1"]);
  await visible(page.getByRole("heading", { name: "Shrine encounter", exact: true }));
  await button("Checks").click();
  await visible(page.getByRole("heading", { name: "Kota · Shrine check · Success", exact: true }));
  await button("End session 1").click();
  await visible(button("Start session 2"));
  await visible(page.getByRole("heading", { name: "Session and outcome history", exact: true }));
  await visible(page.getByRole("heading", { name: "Session 1 · Completed", exact: true }));
  await page.getByText("Correct result", { exact: true }).click();
  await button("Correct Shrine check to Failure").click();
  await visible(page.getByRole("heading", { name: "Kota · Shrine check · Failure", exact: true }));
  await button("Back to campaigns").click();
  const firstCard = page.locator(".campaign-card").filter({ has: page.getByRole("heading", { name: "First table", exact: true }) });
  await visible(firstCard.getByRole("heading", { name: "Previous completed session", exact: true }));
  await visible(firstCard.getByText("Act 1 / Scene 1 / Shrine encounter", { exact: true }));
  await firstCard.locator(".campaign-chronicles > summary").click();
  await firstCard.locator(".chronicle-session > summary").click();
  await visible(firstCard.getByText("No useful clue.", { exact: true }));
  assert.equal(await firstCard.getByText("The symbol is visible.", { exact: true }).count(), 0);
  const download = page.waitForEvent("download");
  await firstCard.getByRole("button", { name: "Export session 1 chronicle" }).click();
  const exported = await download;
  assert.equal(exported.suggestedFilename(), "amba-gm-session-1.txt");
  const { readFileSync } = await import("node:fs");
  const exportedText = readFileSync(await exported.path(), "utf8");
  assert.match(exportedText, /No useful clue\./);
  assert.doesNotMatch(exportedText, /The symbol is visible/);
  await firstCard.getByRole("button", { name: "Resume campaign", exact: true }).click();
  await button("Start session 2").click();
  await visible(button("End session 2"));
  await button("Remove outcome").click();
  await visible(page.getByText("No accepted outcomes yet.", { exact: true }).first());
  await page.reload();
  await visible(page.locator("#module-panel"));
  await button("Open GM overview").click();
  await button("Manage campaigns").click();
  await campaignButton("First table", "Resume session 2").click();
  await history().click();
  await visible(page.getByText("No accepted outcomes yet.", { exact: true }).first());
  assert.equal(await button("Other pregen").count(), 0);
  console.log("PASS: restart, fresh browser, persisted roster, resumed history, correction, removal and reload");

  await button("Back to campaigns").click();
  await page.getByRole("textbox", { name: "New campaign name" }).fill("Second table");
  await button("Start a new game").click();
  await campaignButton("Second table", "Resume campaign").click();
  await button("Import PCs to campaign").click();
  await visible(button("Start session 1"));
  await history().click();
  await visible(page.getByText("No accepted outcomes yet.", { exact: true }).first());
  console.log("PASS: second campaign isolated from first");

  const concurrent = await page.evaluate(async ({ moduleId, revision }) => {
    const { serverCampaignStore } = await import("/src/services/server-campaign-store.js");
    const a = serverCampaignStore("gm-smoke", moduleId);
    const b = serverCampaignStore("gm-smoke", moduleId);
    const c = await a.create({ id: "c", name: "Concurrent test", revision });
    const make = sessionId => ({
      id: c.id, revision: c.revision, expectedVersion: c.version, command: { type: "start", sessionId }
    });
    const results = await Promise.allSettled([a.change(make("s1")), b.change(make("s2"))]);
    const rows = await a.list();
    return { statuses: results.map(r => r.status).sort(), count: rows.find(row => row.id === c.id).sessions.length };
  }, { moduleId, revision });
  assert.deepEqual(concurrent, { statuses: ["fulfilled", "rejected"], count: 1 });
  console.log("PASS: server transactions reject stale concurrent writes");
  await page.context().close();
  page = await newPage("gm-other");
  await chooseModule();
  await visible(page.getByText("No campaigns yet. Create one for this publication.", { exact: true }));
  const foreign = await page.evaluate(async ({ moduleId, first }) => {
    const { serverCampaignStore } = await import("/src/services/server-campaign-store.js");
    const other = serverCampaignStore("gm-other", moduleId);
    try {
      await other.change({ id: first.id, revision: first.revision, expectedVersion: first.version, command: { type: "setParty", partyPcIds: [] } });
      return "unexpected write";
    } catch (error) { return error.message; }
  }, { moduleId, first });
  assert.equal(foreign, "Campaign publication does not match.");
  assert.deepEqual(errors, []);
  console.log("PASS: second AMBA account cannot list or write the private campaign; no uncaught page errors");
} catch (error) {
  if (page && !page.isClosed()) console.error("Page at failure:", await page.locator("body").innerText().catch(() => "unavailable"));
  throw error;
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null && server.signalCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill();
    await stopped;
  }
  rmSync(data, { recursive: true, force: true });
}
