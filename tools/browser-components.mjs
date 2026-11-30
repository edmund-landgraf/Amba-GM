// Local browser component regression: uses the committed modules and fixture data,
// no local HTTP listener, AMBA account, remote service or GitHub Actions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../public/src/", import.meta.url));
const urls = new Map();
function moduleUrl(file) {
  const path = resolve(root, file);
  if (urls.has(path)) return urls.get(path);
  // Rewrite only static relative import specifiers so actual source modules
  // can be executed in an isolated browser document without a network server.
  const source = readFileSync(path, "utf8").replace(/(from\s+")([.][^"\n]+)(")/g,
    (_, prefix, name, suffix) => prefix + moduleUrl(resolve(dirname(path), name)) + suffix);
  const url = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  urls.set(path, url);
  return url;
}
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => route.abort());
  await page.setContent('<main id="narrative"></main><section id="viewer"></section>');
  await page.evaluate(async modules => {
    window.AMBA_GM_CONFIG = { apiBaseUrl: "https://amba.example/api/v1" };
    const [renderer, media, viewer, published] = await Promise.all(modules.map(url => import(url)));
    Object.assign(window, renderer, media, viewer, published);
  }, ["pages/play/published-content.js", "pages/play/media-controls.js", "pages/play/artifact-viewer.js", "domain/published-adventure.js"].map(moduleUrl));

  const narration = await page.evaluate(async () => {
    const host = document.querySelector("#narrative");
    const requests = [];
    window.fetch = async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      return new Response("unavailable", { status: 502 });
    };
    const bodyHtml = '<p>GM guidance</p><script>window.executed=true</script><a href="javascript:alert(1)">bad</a>' +
      '<div class="amba-md-descriptive"><h5>Read aloud</h5><p>The chamber is silent.</p><div class="amba-md-gm">Private secret.</div>' +
      '<address class="gm-only">Secret address.</address><a class="gm-note" href="https://example.test/">Private link.</a>' +
      '<p><span class="secret">Private hint.</span></p></div><div class="read-aloud gm-only">Hidden passage.</div>' +
      '<p><em>Ordinary italics</em></p><label><input type="checkbox">Objective</label>';
    const content = window.renderPublishedContent(host, { title: "Scene", bodyHtml });
    const media = window.createMediaControls();
    media.enter("scene");
    media.decorateNarrative(content);
    const selector = host.querySelector("select");
    selector.value = "en-GB-SoniaNeural";
    selector.dispatchEvent(new Event("change"));
    host.querySelector(".gm-read-aloud-controls button").click();
    await new Promise(resolve => setTimeout(resolve, 0));
    return {
      requests, playCount: host.querySelectorAll(".gm-read-aloud-controls button").length,
      scriptExecuted: Boolean(window.executed), unsafeLink: Boolean(host.querySelector('a[href^="javascript:"]')),
      privateStillReadable: host.textContent.includes("Secret address.") && host.textContent.includes("Private link."),
      disabled: host.querySelector("input").disabled,
      feedback: host.querySelector(".gm-read-aloud-controls [role=status]").textContent,
    };
  });
  assert.deepEqual(narration.requests, [{ url: "https://amba.example/api/v1/tts/speak", body: { text: "The chamber is silent.", gender: "female", voiceId: "en-GB-SoniaNeural" } }]);
  assert.equal(narration.playCount, 1);
  assert.equal(narration.scriptExecuted, false);
  assert.equal(narration.unsafeLink, false);
  assert.equal(narration.privateStillReadable, true);
  assert.equal(narration.disabled, true);
  assert.equal(narration.feedback, "AMBA speech audio is unavailable.");
  console.log("PASS: sanitized content, private markers, exact voice and passage, checkbox fallback and TTS error");

  // EWR-02: synthetic Freshwater Hollow-shaped narrative, not a live publication.
  const sections = await page.evaluate(async module => {
    const { createNarrativeSections } = await import(module);
    const host = document.querySelector("#narrative");
    const controller = createNarrativeSections();
    const titles = ["Arrival at the spring", "The warning against fire", "Speaking with the Shades", "Passage granted", "Provocation and escalation", "Searching the hollow", "The Springstone Cache"];
    const bodyHtml = '<article><h2>Freshwater Hollow</h2><p>Opening context</p>' + titles.map((title, i) =>
      '<h3>' + title + '</h3><p>Guidance ' + i + '</p>' +
      (i === 0 ? '<div class="read-aloud"><p>First passage.</p><span class="gm-only">Secret.</span></div>' :
        i === 2 ? '<table><tr><td>Dialogue</td><td>Response</td></tr></table><a href="/reference">Consult NPC</a>' :
        i === 5 ? '<h4>Nested heading</h4><p>Nested text</p>' : '')).join("") + '</article>';
    const clicks = [];
    const options = { baseUrl: "https://amba.example", resolveReference: () => ({ kind: "internal", id: "npc" }), openReference: id => clicks.push(id) };
    function render(id, html = bodyHtml) {
      host.replaceChildren();
      const content = window.renderPublishedContent(host, { title: "Hollow", bodyHtml: html }, options);
      const original = content.innerHTML;
      controller.mount(content, id);
      return { content, original };
    }
    const { content, original } = render("hollow");
    const disclosures = () => [...content.querySelectorAll(".gm-narrative-section")];
    const control = text => [...host.querySelectorAll("button")].find(node => node.textContent === text);
    const initial = disclosures().map(d => d.open);
    const labels = disclosures().map(d => d.firstElementChild.textContent);
    const link = content.querySelector(".gm-reference-link");
    const select = host.querySelector("select");
    select.value = "2"; select.dispatchEvent(new Event("change"));
    const jumped = disclosures()[2].open && document.activeElement === disclosures()[2].firstElementChild;
    link.click();
    control("Expand all").click();
    const allOpen = disclosures().every(d => d.open);
    control("Collapse all").click();
    const allClosed = disclosures().every(d => !d.open);
    disclosures()[4].open = true;
    control("Full narrative").click();
    const full = content.innerHTML === original && !content.querySelector(".gm-narrative-section") && content.querySelector(".gm-reference-link") === link;
    control("Show sections").click();
    const restored = disclosures().map(d => d.open);
    controller.capture();
    const short = render("short", "<h3>Only heading</h3><p>Short encounter</p>");
    const shortFallback = short.content.innerHTML === short.original && !host.querySelector(".gm-narrative-tools");
    const resumed = render("hollow").content;
    const resumedState = [...resumed.querySelectorAll(".gm-narrative-section")].map(d => d.open);
    const ambiguous = render("ambiguous", '<div><h3>A</h3><p>a</p><h3>B</h3><p>b</p><h3>C</h3><p>c</p></div><div><h3>D</h3><h3>E</h3><h3>F</h3></div>');
    const ambiguousFallback = ambiguous.content.innerHTML === ambiguous.original;
    const privateOnly = render("private", '<div class="gm-only"><h3>A</h3><h3>B</h3><h3>C</h3></div>');
    const privateFallback = privateOnly.content.innerHTML === privateOnly.original;
    const interactive = render("interactive", '<h3><a href="/reference">A</a></h3><h3>B</h3><h3>C</h3>');
    const interactiveFallback = interactive.content.innerHTML === interactive.original;
    const mixed = render("mixed", "<h3>A</h3><h3>B</h3><h3>C</h3><h2>New major section</h2>");
    const mixedFallback = mixed.content.innerHTML === mixed.original;
    return { labels, initial, jumped, clicks, allOpen, allClosed, full, restored, resumedState, shortFallback, ambiguousFallback, privateFallback, interactiveFallback, mixedFallback };
  }, moduleUrl("pages/play/narrative-sections.js"));
  assert.equal(sections.labels.length, 7);
  assert.equal(sections.labels[6], "The Springstone Cache");
  assert.deepEqual(sections.initial, [true, false, false, false, false, false, false]);
  assert.deepEqual(sections.restored, [false, false, false, false, true, false, false]);
  assert.deepEqual(sections.resumedState, sections.restored);
  assert.deepEqual(sections.clicks, ["npc"]);
  for (const key of ["jumped", "allOpen", "allClosed", "full", "shortFallback", "ambiguousFallback", "privateFallback", "interactiveFallback", "mixedFallback"]) assert.equal(sections[key], true, key);
  console.log("PASS: narrative sections, jump, full fidelity, per-location state and conservative fallback");

  const view = await page.evaluate(() => {
    const host = document.querySelector("#viewer");
    const narrative = document.querySelector("#narrative");
    const moduleId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const scene = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const room = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const map = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const table = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const rules = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const challenges = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"];
    const artifact = (id, title, typeKey) => ({ id, pageId: id, kind: "artifact", title, typeKey });
    const doc = (id, typeKey, title, bodyHtml, payload) => ({ title, bodyHtml, typeKey, gmArtifact: { id, typeKey, title, sortOrder: 0, payload } });
    const link = `<a href="/m/${moduleId}/a/${rules}?view=preview">Consult rules</a>`;
    const rollTable = (a, b) => `<table><tr><th>Roll (d2)</th><th>Encounter</th></tr><tr><td>1</td><td>${a}</td></tr><tr><td>2</td><td>${b}</td></tr></table>`;
    const snapshot = { moduleId, contractVersion: 2, tree: [{ id: moduleId, pageId: moduleId, kind: "module", title: "Adventure", children: [
      { kind: "section", typeKey: "acts", children: [{ id: scene, pageId: scene, kind: "container", typeKey: "scene", title: "Scene", children: [
        artifact(map, "Map", "map"),
        { id: room, pageId: room, kind: "container", typeKey: "encounter", title: "Room", children: [artifact(table, "Water tables", "random_table"), ...challenges.map((id, i) => artifact(id, "Challenge " + (i + 1), "challenge"))] },
      ] }] }, artifact(rules, "Gate rules", "article"),
    ] }], pages: {
      [moduleId]: { title: "Adventure", bodyHtml: "" },
      [scene]: { title: "Scene", bodyHtml: "<p>Scene information</p>" },
      [room]: { title: "Room", bodyHtml: `<p>Full GM guidance</p>${link}<section class="syndication-artifact" data-synd-content-id="${challenges[0]}">Duplicate artifact</section>`, metadata: { mapPlacement: { mapArtifactId: map, x: .25, y: .5, dotNumber: 1 } }, challenges: [{ id: "check" }] },
      [map]: doc(map, "map", "Map", '<img src="https://amba.example/map.webp" alt="Map">', { url: "/map.webp", mapPlacements: [{ containerId: room, x: .25, y: .5 }, { containerId: scene, x: .75, y: .5 }] }),
      [table]: doc(table, "random_table", "Water tables", rollTable("Quiet water", "Crab") + rollTable("Quiet hall", "Scamp"), { die: "1d2" }),
      [rules]: doc(rules, "article", "Gate rules", "<p>Published rules</p>", {}),
      ...Object.fromEntries(challenges.map((id, i) => [id, doc(id, "challenge", "Challenge " + (i + 1), `<p>Full challenge ${i + 1}</p>`, {})])),
    } };
    const index = window.indexPublishedAdventure(snapshot);
    const checkIds = [];
    const viewer = window.createArtifactViewer(snapshot, index, "https://amba.example/syndicate/full", { renderChecks: (parent, id) => { checkIds.push(id); parent.append("Canonical checks"); } });
    narrative.replaceChildren();
    window.renderPublishedContent(narrative, snapshot.pages[room], viewer.narrativeOptions(room));
    viewer.mount(host, room);
    const click = (text, parent = host) => {
      const node = [...parent.querySelectorAll("button")].find(item => item.textContent === text);
      if (!node) throw new Error("Missing button: " + text);
      node.click();
    };
    const currentPin = host.querySelector(".gm-map-current-pin")?.getAttribute("aria-label");
    host.querySelector(".gm-map-pin").click();
    const mapConsult = host.textContent.includes("Scene information");
    click("Back to references");
    const mapRestored = Boolean(host.querySelector(".gm-map-current-pin"));
    click("Challenges (3)");
    click("Challenge 3");
    const challengeVisible = host.textContent.includes("Full challenge 3") && !host.textContent.includes("Full challenge 1");
    click("Record published check");
    const checkVisible = host.textContent.includes("Canonical checks");
    click("Random tables (1)");
    const rollButtons = [...host.querySelectorAll(".gm-local-roll button")];
    rollButtons[0].click();
    const firstResult = host.querySelector(".gm-local-roll [role=status]").textContent;
    const secondEmpty = [...host.querySelectorAll(".gm-local-roll [role=status]")][1].textContent === "";
    click("Consult rules", narrative);
    const referenceVisible = host.textContent.includes("Published rules") && host.textContent.includes("Referenced by");
    click("Back to references");
    const tableRestored = host.querySelectorAll(".gm-local-roll button").length === 2;
    return { currentPin, mapConsult, mapRestored, challengeVisible, checkVisible, checkIds, rollCount: rollButtons.length, firstResult, secondEmpty, referenceVisible, tableRestored, narrativeVisible: narrative.textContent.includes("Full GM guidance"), duplicateHidden: !narrative.textContent.includes("Duplicate artifact") };
  });
  assert.equal(view.currentPin, "Current location: Room");
  for (const key of ["mapConsult", "mapRestored", "challengeVisible", "checkVisible", "secondEmpty", "referenceVisible", "tableRestored", "narrativeVisible", "duplicateHidden"]) assert.equal(view[key], true, key);
  assert.deepEqual(view.checkIds, ["cccccccc-cccc-4ccc-8ccc-cccccccccccc"]);
  assert.equal(view.rollCount, 2);
  assert.match(view.firstResult, /^(1 — Quiet water|2 — Crab) \(not recorded\)$/);
  assert.deepEqual(errors, []);
  console.log("PASS: inherited map, pin consultation, three challenges, canonical checks, independent rolls, references/backlinks and retained narrative");
  await page.evaluate(async ([workspaceUrl, campaignUrl]) => {
    const { openWorkspace } = await import(workspaceUrl);
    const { newCampaign, changeCampaign } = await import(campaignUrl);
    // The fixture document has no HTTPS origin. Supply test-only IDs if the
    // browser does not expose secure-context randomUUID here.
    let sequence = 0;
    if (!crypto.randomUUID) crypto.randomUUID = () => "fixture-" + (++sequence);
    window.confirm = () => true;
    const snapshot = { moduleId: "module", revision: "r1", contractVersion: 2,
      tree: [{ id: "module", pageId: "module", kind: "module", title: "Adventure", children: [
        { kind: "section", typeKey: "acts", children: [{ id: "act", pageId: "act", kind: "container", typeKey: "act", title: "Act", children: [
          { id: "scene", pageId: "scene", kind: "container", typeKey: "scene", title: "Scene", children: [
            { id: "room", pageId: "room", kind: "container", typeKey: "encounter", title: "Room", children: [
              { id: "note", pageId: "note", kind: "narrative", title: "Room note" },
              { id: "challenge", pageId: "challenge", kind: "artifact", typeKey: "challenge", title: "Challenge document" },
            ] },
          ] },
        ] }] }, { id: "pc", pageId: "pc", kind: "pc", title: "Kota" },
      ] }], pages: {
        module: { title: "Adventure", bodyHtml: "<p>Adventure overview</p>" }, act: { title: "Act", bodyHtml: "<p>Act guidance</p>" },
        scene: { title: "Scene", bodyHtml: "<p>Scene guidance</p>" }, room: { title: "Room", bodyHtml: "<h3>Arrival</h3><p>Room guidance</p><h3>Challenge</h3><p>Test guidance</p><h3>Departure</h3><p>Exit guidance</p>", challenges: [{ id: "check", title: "Room check", check: { dc: 16, skills: ["Nature"] }, degrees: { success: "It opens.", failure: "It stays shut." } }] },
        note: { title: "Room note", bodyHtml: "<p>Legacy narrative</p>" }, challenge: { title: "Challenge document", bodyHtml: "<p>Full challenge</p>", typeKey: "challenge" }, pc: { title: "Kota", bodyHtml: "" },
      } };
    let now = Date.parse("2026-11-30T00:00:00Z");
    const timestamp = () => new Date(++now).toISOString();
    let records = newCampaign([], { id: "campaign", name: "Fixture campaign", revision: snapshot.revision, now: timestamp() }).campaigns;
    records = changeCampaign(records, { id: "campaign", expectedVersion: records[0].version, revision: snapshot.revision, now: timestamp(), command: { type: "setParty", partyPcIds: ["pc"] } }).campaigns;
    window.fixtureWrites = [];
    window.fixtureFailPosition = false;
    window.fixtureCampaign = () => records[0];
    window.fixtureSnapshot = snapshot;
    const store = { change: async operation => {
      if (window.fixtureFailPosition && operation.command.type === "position") throw new Error("Fixture position save rejected.");
      const result = changeCampaign(records, { ...operation, now: timestamp() });
      records = result.campaigns;
      window.fixtureWrites.push(operation.command);
      return result.campaign;
    } };
    document.body.replaceChildren();
    const app = document.createElement("main"); app.id = "app";
    const anchor = document.createElement("div"); app.append(anchor); document.body.append(app);
    openWorkspace(snapshot, "Adventure", records[0], store, () => {}, "https://amba.example/syndicate/full", anchor);
  }, [moduleUrl("pages/play/index.js"), moduleUrl("domain/campaigns.js")]);
  const button = name => page.getByRole("button", { name, exact: true });
  const nav = page.getByRole("navigation", { name: "Story acts" });
  const heading = name => page.locator(".gm-layout > article").getByRole("heading", { name, exact: true });
  assert.equal(await nav.locator('[aria-current="page"]').textContent(), "Adventure (0)");
  await button("Start session 1").click();
  await button("End session 1").waitFor();
  await page.getByRole("searchbox", { name: "Search published scenes" }).fill("Room");
  await button("Room (1)").click();
  await heading("Room").waitFor();
  assert.equal(await nav.getByText("Room note", { exact: true }).count(), 0);
  assert.equal(await nav.getByText("Challenge document", { exact: true }).count(), 0);
  await button("Hide adventure tree").click();
  assert.equal(await nav.isVisible(), false);
  await button("Show adventure tree").click();
  const divider = page.getByRole("separator", { name: "Resize adventure tree" });
  await divider.focus(); await page.keyboard.press("End");
  assert.equal(await divider.getAttribute("aria-valuenow"), "420");
  await page.keyboard.press("Home"); assert.equal(await divider.getAttribute("aria-valuenow"), "180");
  await button("Record published check").click();
  await page.locator(".gm-narrative-section > summary").nth(1).click();
  await page.evaluate(() => { window.fixtureNarrative = document.querySelector(".gm-narrative-pane"); });
  const positionBefore = await page.evaluate(() => window.fixtureWrites.length);
  await button("Kota").click();
  assert.equal(await button("Success").getAttribute("aria-describedby"), "gm-degree-description-success");
  await button("Success").getByText("It opens.", { exact: true }).click();
  await heading("Kota · Room check · Success").waitFor();
  assert.equal(await page.evaluate(() => window.fixtureCampaign().outcomes[0].pageId), "room");
  assert.equal(await page.evaluate(() => document.querySelector(".gm-narrative-pane") === window.fixtureNarrative), true, "same-page result must retain narrative DOM");
  assert.equal(await page.locator(".gm-narrative-section").nth(1).evaluate(node => node.open), true);
  assert.equal(await page.evaluate(() => window.fixtureWrites.length), positionBefore + 1, "section toggles must never create campaign writes");
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await heading("Kota · Room check · Success").waitFor();
  await page.getByRole("tab", { name: "Run", exact: true }).click();
  assert.equal(await nav.locator('[aria-current="page"]').count(), 1, "Run must restore its selected tree node");
  assert.equal(await page.locator(".gm-narrative-section").nth(1).evaluate(node => node.open), true, "section state survives tab navigation");
  await page.getByRole("searchbox", { name: "Search published scenes" }).fill("");
  await button("Adventure (0)").click();
  await heading("Adventure").waitFor();
  await page.getByRole("tab", { name: "Campaign", exact: true }).click();
  const cards = page.locator(".place-card");
  assert.equal(await cards.count(), 2, "Root position and room outcome should both be visible");
  await page.evaluate(() => { window.fixtureFailPosition = true; });
  await cards.filter({ hasText: "Room" }).getByRole("button", { name: "Open in Run tab" }).click();
  await page.getByText(/Fixture position save rejected/).waitFor();
  await page.getByRole("tab", { name: "Run", exact: true }).click();
  await heading("Adventure").waitFor();
  assert.equal(await page.evaluate(() => window.fixtureCampaign().lastPageId), "module");
  await button("End session 1").click();
  await button("Start session 2").waitFor();
  assert.equal(await page.evaluate(() => window.fixtureCampaign().sessions.length), 1);
  await heading("Session and outcome history").waitFor();
  assert.equal(await page.getByRole("tab", { name: "History", exact: true }).getAttribute("aria-selected"), "true");
  await page.getByText("Correct result", { exact: true }).click();
  await button("Correct Room check to Failure").click();
  await heading("Kota · Room check · Failure").waitFor();
  await page.evaluate(async url => {
    const { renderCampaignDashboard } = await import(url);
    const dashboard = renderCampaignDashboard(window.fixtureCampaign(), window.fixtureSnapshot);
    dashboard.id = "fixture-dashboard";
    document.body.append(dashboard);
  }, moduleUrl("pages/campaigns/dashboard.js"));
  const dashboard = page.locator("#fixture-dashboard");
  await dashboard.getByRole("heading", { name: "Previous completed session" }).waitFor();
  await dashboard.locator(".campaign-chronicles > summary").click();
  await dashboard.locator(".chronicle-session > summary").click();
  await dashboard.getByText("It stays shut.", { exact: true }).waitFor();
  assert.equal(await dashboard.getByText("It opens.", { exact: true }).count(), 0);
  assert.equal(await dashboard.getByText("Adventure / Act / Scene / Room", { exact: true }).count(), 1);
  // Capture the generated Blob in the isolated browser. The server smoke
  // separately verifies an actual browser download.
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = blob => { window.fixtureExport = blob.text(); return create(blob); };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.fixtureExportName = this.download;
      else click.call(this);
    };
  });
  await dashboard.getByRole("button", { name: "Export session 1 chronicle" }).click();
  const exported = await page.evaluate(async () => ({ name: window.fixtureExportName, text: await window.fixtureExport }));
  assert.equal(exported.name, "amba-gm-session-1.txt");
  assert.match(exported.text, /GM-private/);
  assert.match(exported.text, /It stays shut\./);
  assert.doesNotMatch(exported.text, /It opens\./);
  assert.match(exported.text, /Adventure \/ Act \/ Scene \/ Room/);
  await button("Start session 2").click();
  await button("End session 2").waitFor();
  assert.equal(await page.locator(".session-chronicle").count(), 2);
  const groups = page.locator(".session-chronicle");
  assert.match(await groups.first().textContent(), /Session 2/);
  assert.doesNotMatch(await groups.first().textContent(), /It stays shut/);
  assert.match(await groups.nth(1).textContent(), /It stays shut/);
  assert.deepEqual(errors, []);
  console.log("PASS: workspace navigation and session flow; grouped history, correction, dashboard and private export");
} finally {
  await browser.close();
}
