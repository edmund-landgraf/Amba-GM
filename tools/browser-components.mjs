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
} finally {
  await browser.close();
}
