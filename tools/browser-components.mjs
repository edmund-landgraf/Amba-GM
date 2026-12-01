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

  const context = await page.evaluate(async url => {
    const { mountPreparedDialogue } = await import(url);
    const host = document.querySelector("#narrative");
    const viewerHost = document.querySelector("#viewer");
    const ids = { room: "11111111-1111-4111-8111-111111111111", story: "22222222-2222-4222-8222-222222222222", npc: "33333333-3333-4333-8333-333333333333", npc2: "44444444-4444-4444-8444-444444444444", unrelated: "55555555-5555-4555-8555-555555555555", missing: "66666666-6666-4666-8666-666666666666" };
    const moduleId = "77777777-7777-4777-8777-777777777777";
    const href = id => "/m/" + moduleId + "/npc/" + id;
    const questions = ["Who are you?", "Why allow us inside?", "What is the Ember Key?", "What if we need light?", "Have others come this way?", "Where is the entrance?", "Can you close the rift?", "What if we refuse?"];
    const answers = questions.map((_, i) => "Authored reply " + (i + 1) + ".");
    const dialogue = '<table><thead><tr><th>If the party asks…</th><th>The Shade replies…</th></tr></thead><tbody>' +
      questions.map((q,i) => '<tr><td>'+q+'</td><td><em>'+answers[i]+'</em>'+(i===0?'<a href="'+href(ids.npc)+'">Veylan</a>':'')+'</td></tr>').join("")+'</tbody></table>';
    const narrative = '<p><a href="'+href(ids.npc)+'">Veylan</a> <span class="amba-node-ref" data-node-id="'+ids.npc2+'">Sivra</span> <a href="'+href(ids.missing)+'">Missing Shade</a></p>'+dialogue+
      '<table><tr><th>Roll</th><th>Result</th></tr><tr><td>1</td><td>Other</td></tr></table>'+
      '<table><tr><th>Question</th><th>Answer</th></tr><tr><td colspan="2">Ambiguous</td></tr></table>';
    const snapshot = {moduleId, tree: [{id:ids.room,kind:"container",title:"Hollow",children:[{id:ids.story,kind:"narrative",title:"Narrative"}]}, ...[ids.npc,ids.npc2,ids.unrelated].map(id=>({id,kind:"npc",title:id}))], pages:{
      [ids.room]:{title:"Hollow",bodyHtml:'<div data-synd-content-id="'+ids.story+'">'+narrative+'</div>'},
      [ids.story]:{title:"Narrative",bodyHtml:narrative},
      [ids.npc]:{title:"Veylan",bodyHtml:"<p>Published senior Shade.</p>"},
      [ids.npc2]:{title:"Sivra",bodyHtml:"<p>Published younger Shade.</p>"},
      [ids.unrelated]:{title:"Unrelated NPC",bodyHtml:"<p>Not here.</p>"}
    }};
    const index = window.indexPublishedAdventure(snapshot);
    const viewer = window.createArtifactViewer(snapshot,index,"https://amba.example/syndicate/token");
    const content = window.renderPublishedContent(host,snapshot.pages[ids.room],viewer.narrativeOptions(ids.room));
    mountPreparedDialogue(content); mountPreparedDialogue(content);
    viewer.mount(viewerHost,ids.room);
    const npcTab = [...viewerHost.querySelectorAll("button")].find(b=>b.textContent==="NPCs (2)");
    npcTab?.click();
    const names = [...viewerHost.querySelectorAll(".gm-npc-list button")].map(b=>b.textContent);
    const missing = viewerHost.textContent.includes("Missing Shade — unavailable in this publication");
    viewerHost.querySelector(".gm-npc-list button")?.click();
    const profile = viewerHost.textContent.includes("Published senior Shade.");
    viewerHost.querySelector(".gm-reference-back")?.click();
    const returned = viewerHost.querySelector(".gm-npc-list") !== null;
    const wrap = content.querySelector(".gm-prepared-dialogue");
    const details = [...wrap.querySelectorAll(".gm-dialogue-questions > details")];
    details.forEach(d=>d.open=true);
    const exactQuestions = details.map(d=>d.querySelector("summary").textContent);
    const exactAnswers = details.map(d=>d.querySelector(".gm-dialogue-answer em").textContent);
    details[0].querySelector(".gm-reference-link").click();
    const dialogueLink = viewerHost.textContent.includes("Published senior Shade.");
    const toggle = wrap.querySelector(".gm-dialogue-toolbar button");
    toggle.click();
    const original = !wrap.querySelector("table").hidden && [...wrap.querySelectorAll("tbody td em")].map(e=>e.textContent).join("|")===answers.join("|");
    toggle.click();
    const result={names,missing,profile,returned,dialogueLink,exactQuestions,exactAnswers,questions,answers,original,count:content.querySelectorAll(".gm-prepared-dialogue").length,allExpanded:details.every(d=>d.open)};
    host.replaceChildren(); viewerHost.replaceChildren();
    return result;
  }, moduleUrl("pages/play/prepared-dialogue.js"));
  assert.deepEqual(context.names, ["Veylan","Sivra"]);
  assert.deepEqual(context.exactQuestions, context.questions);
  assert.deepEqual(context.exactAnswers, context.answers);
  for (const key of ["missing","profile","returned","dialogueLink","original","allExpanded"]) assert.equal(context[key],true,key);
  assert.equal(context.count,1);
  assert.deepEqual(errors,[]);
  console.log("PASS: contextual published NPCs, unavailable references, eight exact dialogue replies and original table fallback");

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

  // EWR-03: explicit titles, privacy boundaries and cancellation races.
  const speech = await page.evaluate(async () => {
    const host = document.querySelector("#narrative");
    host.replaceChildren();
    const titles = ["Arrival at the spring", "The warning against fire", "Passage granted", "If the order is provoked", "After the Shades withdraw", "When the cache is found"];
    const bodyHtml = '<h2>Hollow</h2><p>Read only if the party agrees.</p>' +
      '<p><strong>Read aloud — unmarked</strong></p><p><em>Unmarked prose.</em></p>' +
      '<div class="read-summary">GM summary</div><div class="boxed-text">Generic box</div>' +
      '<div class="gm-only"><div class="readaloud">Private passage</div></div>' +
      '<div class="designer-note"><div class="read-aloud">Private designer passage</div></div>' +
      '<div class="amba-md-descriptive"><h5>' + titles[0] + '</h5><p>Welcome.<br>Step closer.</p>' +
      '<div class="amba-md-note"><div class="readaloud">Private note.</div></div>' +
      '<aside class="designer-note">Design secret.</aside><address hidden>Hidden secret.</address>' +
      '<span aria-hidden="true">Hidden hint.</span><span class="GM-ONLY">Uppercase secret.</span>' +
      '<span style="display: none !important">Display secret.</span><span style="visibility:hidden">Visibility secret.</span>' +
      '<span style="content-visibility:hidden">Content secret.</span><span inert>Inert secret.</span>' +
      '<p>Look at the spring.</p></div>' +
      '<div class="read-aloud"><p><strong>Read aloud — ' + titles[1] + '</strong></p><p>No flame.</p></div>' +
      titles.slice(2).map((title, i) => '<div class="readaloud"><h5>' + title + '</h5><p>Passage ' + i + '.</p></div>').join("") +
      '<div class="read-aloud"><div class="gm-note">Only private text.</div></div>' +
      '<div class="read-aloud"><p>' + "x".repeat(8001) + '</p></div>';
    const content = window.renderPublishedContent(host, { title: "Hollow", bodyHtml });
    const media = window.createMediaControls();
    media.enter("hollow");
    const requests = [], audio = [];
    const originalAudio = window.Audio, originalFetch = window.fetch;
    const originalRevoke = URL.revokeObjectURL.bind(URL);
    const revoked = [];
    URL.revokeObjectURL = value => { revoked.push(value); originalRevoke(value); };
    window.Audio = class extends EventTarget {
      constructor(src) { super(); this.src = src; this.paused = false; audio.push(this); }
      play() { return Promise.resolve(); }
      pause() { this.paused = true; }
    };
    window.fetch = (url, options) => new Promise(resolve => requests.push({ url, signal: options.signal, body: JSON.parse(options.body), resolve }));
    try {
      media.decorateNarrative(content);
      const bars = [...content.querySelectorAll(".gm-read-aloud-controls")];
      const buttons = bars.map(bar => bar.querySelector("button"));
      const labels = bars.map(bar => bar.querySelector(".gm-read-aloud-title").textContent);
      const globalStop = [...host.querySelectorAll("button")].find(b => b.textContent === "Stop narration");
      const selector = host.querySelector("select");
      const tick = () => new Promise(resolve => setTimeout(resolve, 0));
      const respond = request => request.resolve(new Response(new Blob(["audio"], { type: "audio/mpeg" }), { headers: { "Content-Type": "audio/mpeg" } }));
      const initial = requests.length === 0 && globalStop.disabled;
      const originalVisible = content.textContent.includes("Private note.") && content.textContent.includes("Design secret.") && content.textContent.includes("Read only if the party agrees.");
      buttons[0].click();
      const loading = bars[0].dataset.narrationState === "loading" && !globalStop.disabled;
      buttons[1].click();
      const cancelled = requests[0].signal.aborted && bars[0].dataset.narrationState === "idle";
      respond(requests[0]); await tick();
      const staleIgnored = audio.length === 0 && bars[1].dataset.narrationState === "loading";
      respond(requests[1]); await tick(); await tick();
      const playing = audio.length === 1 && bars[1].dataset.narrationState === "playing" && !globalStop.disabled;
      globalStop.click();
      const stopped = audio[0].paused && revoked.length === 1 && globalStop.disabled && bars[1].dataset.narrationState === "idle";
      buttons[2].click();
      selector.value = "en-GB-SoniaNeural"; selector.dispatchEvent(new Event("change"));
      const voiceCancelled = requests[2].signal.aborted && globalStop.disabled;
      respond(requests[2]); await tick();
      buttons[3].click();
      const voiceUsed = requests[3].body.voiceId === "en-GB-SoniaNeural";
      respond(requests[3]); await tick(); await tick();
      audio.at(-1).dispatchEvent(new Event("ended"));
      const ended = globalStop.disabled && bars[3].dataset.narrationState === "idle";
      buttons[4].click();
      media.enter("other");
      const navigationCancelled = requests[4].signal.aborted && globalStop.disabled;
      respond(requests[4]); await tick();
      buttons[6].click();
      const tooLong = buttons[6].disabled && requests.length === 5 && bars[6].textContent.includes("8,000 characters");
      return { labels, count: bars.length, originalVisible, initial, loading, cancelled, staleIgnored, playing, stopped, voiceCancelled, voiceUsed, ended, navigationCancelled, tooLong,
        payloads: requests.map(r => r.body.text), accessible: buttons[0].getAttribute("aria-label") === "Play " + titles[0] };
    } finally {
      media.stop(); window.Audio = originalAudio; window.fetch = originalFetch; URL.revokeObjectURL = originalRevoke;
    }
  });
  assert.equal(speech.count, 7, "six eligible passages and one over-limit passage");
  assert.deepEqual(speech.labels, ["Arrival at the spring", "Read aloud — The warning against fire", "Passage granted", "If the order is provoked", "After the Shades withdraw", "When the cache is found", "Read-aloud 7"]);
  assert.deepEqual(speech.payloads, ["Welcome. Step closer. Look at the spring.", "No flame.", "Passage 0.", "Passage 1.", "Passage 2."]);
  for (const key of ["originalVisible", "initial", "loading", "cancelled", "staleIgnored", "playing", "stopped", "voiceCancelled", "voiceUsed", "ended", "navigationCancelled", "tooLong", "accessible"]) assert.equal(speech[key], true, key);
  assert.deepEqual(errors, []);
  console.log("PASS: explicit narration titles, privacy filtering, over-limit fallback, single playback, stale responses, voice and navigation cancellation");

  // Inline and interactive markers must not introduce nested controls.
  const inlineNarration = await page.evaluate(async () => {
    const host = document.querySelector("#narrative");
    host.replaceChildren();
    let consulted = 0;
    const content = window.renderPublishedContent(host, { title: "Inline", bodyHtml:
      '<p class="read-aloud">An authored paragraph.</p><p><span class="readaloud">An authored span.</span></p>' +
      '<a class="read-aloud" href="/m/example">Reference label</a>' +
      '<a href="/m/example"><span class="read-aloud">Nested reference</span></a>' +
      '<details><summary class="read-aloud">Disclosure title</summary><p>Body</p></details>' +
      '<label class="read-aloud">Checklist label<input type="checkbox"></label>'
    }, { resolveReference: () => ({ kind: "internal", id: "reference" }), openReference: () => consulted++ });
    const media = window.createMediaControls();
    const requests = [];
    const originalFetch = window.fetch;
    window.fetch = async (_url, options) => {
      requests.push(JSON.parse(options.body).text);
      return new Response("unavailable", { status: 502 });
    };
    try {
      media.enter("inline");
      media.decorateNarrative(content);
      media.decorateNarrative(content);
      const bars = [...content.querySelectorAll(".gm-read-aloud-controls")];
      for (const bar of bars) {
        bar.querySelector("button").click();
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      const noNestedControls = !content.querySelector("button button,a button,summary button,label button,p > div,span > div");
      const consultedBefore = consulted;
      content.querySelector(".gm-reference-link").click();
      return { count: bars.length, toolbarCount: host.querySelectorAll(".gm-voice-toolbar").length,
        noNestedControls, consultedBefore, consulted, requests };
    } finally { media.stop(); window.fetch = originalFetch; }
  });
  assert.deepEqual(inlineNarration, { count: 2, toolbarCount: 1, noNestedControls: true, consultedBefore: 0, consulted: 1,
    requests: ["An authored paragraph.", "An authored span."] });
  assert.deepEqual(errors, []);
  console.log("PASS: valid inline narration controls, idempotent decoration and interactive reference isolation");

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
    click("Open location checks");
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
  // Section projection uses sanitized, live DOM nodes and no server requests.
  const sectionProjection = await page.evaluate(async url => {
    const { mountNarrativeSections, releaseNarrativeSections } = await import(url);
    const host = document.querySelector("#narrative");
    host.replaceChildren();
    const titles = ["Arrival at the spring", "The warning against fire", "Speaking with the Shades", "Passage granted", "Provocation and escalation", "Searching the hollow", "The Springstone Cache"];
    const bodyHtml = '<article><h2>The Freshwater Hollow</h2><p>Opening guidance</p>' +
      titles.map((title, i) => '<h3>' + title + '</h3><p>Body ' + i + '</p>' + (i === 2 ? '<h4>Prepared dialogue</h4><table><tr><td>Question</td><td>Reply</td></tr></table><a href="/m/module/npc/npc">Consult NPC</a>' : '') +
      (i === 0 ? '<div class="amba-md-descriptive"><p>Welcome.</p><p class="gm-only">Private clue.</p></div>' : '')).join("") + '</article>';
    let consulted = 0;
    const content = window.renderPublishedContent(host, { title: "Hollow", bodyHtml }, {
      baseUrl: "https://amba.example", resolveReference: () => ({ kind: "internal", id: "npc" }), openReference: () => consulted++,
    });
    const authored = content.innerHTML;
    const originalLink = content.querySelector(".gm-reference-link");
    const originalSecret = content.querySelector(".gm-only");
    const state = {};
    const mounted = mountNarrativeSections(content, state);
    const controls = host.querySelector(".gm-narrative-navigation");
    const button = label => [...controls.querySelectorAll("button")].find(b => b.textContent === label);
    const sections = () => [...content.querySelectorAll(".gm-narrative-section")];
    const labels = sections().map(d => d.querySelector("summary").textContent);
    const initiallyOpen = sections().map(d => d.open);
    const selector = controls.querySelector("select");
    selector.value = "2";
    selector.dispatchEvent(new Event("change"));
    button("Jump").click();
    const jumped = sections()[2].open && document.activeElement === sections()[2].firstElementChild;
    originalLink.click();
    button("Full narrative").click();
    const exactFull = content.innerHTML === authored && content.querySelector(".gm-reference-link") === originalLink && content.querySelector(".gm-only") === originalSecret;
    button("Full narrative").click();
    const restored = sections()[0].open && sections()[2].open && sections().length === 7;
    button("Collapse all").click();
    const collapsed = sections().every(d => !d.open);
    button("Expand all").click();
    const expanded = sections().every(d => d.open);
    const second = window.renderPublishedContent(host, { title: "Hollow", bodyHtml });
    mountNarrativeSections(second, state);
    const remounted = [...second.querySelectorAll(".gm-narrative-section")].every(d => d.open);
    const short = window.renderPublishedContent(host, { title: "Short", bodyHtml: "<p>Ordinary encounter</p>" });
    const shortOriginal = short.innerHTML;
    const shortFallback = !mountNarrativeSections(short, {}) && short.innerHTML === shortOriginal;
    const secret = window.renderPublishedContent(host, { title: "Secret", bodyHtml: '<div class="gm-only"><h3>Private A</h3><p>A</p><h3>Private B</h3><p>B</p></div>' });
    const secretOriginal = secret.innerHTML;
    const privateFallback = !mountNarrativeSections(secret, {}) && secret.innerHTML === secretOriginal;
    // No event-loop yield: native toggle events from the old mount are queued.
    const rapidState = {};
    const rapidFirst = window.renderPublishedContent(host, { title: "Hollow", bodyHtml });
    mountNarrativeSections(rapidFirst, rapidState);
    rapidFirst.querySelectorAll(".gm-narrative-section")[1].open = true;
    rapidFirst.remove();
    const rapidSecond = window.renderPublishedContent(host, { title: "Hollow", bodyHtml });
    mountNarrativeSections(rapidSecond, rapidState);
    const rapidRemount = rapidSecond.querySelectorAll(".gm-narrative-section")[1].open;
    rapidSecond.querySelectorAll(".gm-narrative-section")[2].open = true;
    releaseNarrativeSections(rapidState);
    const rapidRelease = rapidState.expanded.join(",") === "0,1,2" && !rapidState.mountToken;
    const rapidThird = window.renderPublishedContent(host, { title: "Hollow", bodyHtml });
    mountNarrativeSections(rapidThird, rapidState);
    const rapidRestored = rapidThird.querySelectorAll(".gm-narrative-section")[2].open;
    const fallback = html => {
      const content = window.renderPublishedContent(host, { title: "Mixed", bodyHtml: html });
      const original = content.innerHTML;
      return !mountNarrativeSections(content, {}) && content.innerHTML === original;
    };
    const mixedFallback = fallback('<h2>Title</h2><h3>One</h3><p>A</p><h3>Two</h3><p>B</p><div><h3>Independent document</h3><p>C</p></div>');
    const siblingFallback = fallback('<article><h3>One</h3><h3>Two</h3></article><div><h3>Independent document</h3><p>C</p></div>');
    const nestedContent = window.renderPublishedContent(host, { title: "Nested", bodyHtml: '<h3>One</h3><p>A</p><h3>Two</h3><div><h4>Subheading</h4><p>B</p></div>' });
    const nestedAllowed = mountNarrativeSections(nestedContent, {})?.sectionCount === 2;
    return { count: mounted.sectionCount, labels, initiallyOpen, jumped, consulted, exactFull, restored, collapsed, expanded, remounted, shortFallback, privateFallback, rapidRemount, rapidRelease, rapidRestored, mixedFallback, siblingFallback, nestedAllowed };
  }, moduleUrl("pages/play/narrative-sections.js"));
  assert.equal(sectionProjection.count, 7);
  assert.deepEqual(sectionProjection.labels, ["Arrival at the spring", "The warning against fire", "Speaking with the Shades", "Passage granted", "Provocation and escalation", "Searching the hollow", "The Springstone Cache"]);
  assert.deepEqual(sectionProjection.initiallyOpen, [true, false, false, false, false, false, false]);
  assert.equal(sectionProjection.consulted, 1);
  for (const key of ["jumped", "exactFull", "restored", "collapsed", "expanded", "remounted", "shortFallback", "privateFallback", "rapidRemount", "rapidRelease", "rapidRestored", "mixedFallback", "siblingFallback", "nestedAllowed"]) assert.equal(sectionProjection[key], true, key);
  assert.deepEqual(errors, []);
  console.log("PASS: seven narrative sections, original node identity, jump, full view, expand/collapse, remount and private fallback");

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
        scene: { title: "Scene", bodyHtml: "<p>Scene guidance</p>" }, room: { title: "Room", bodyHtml: "<h3>Arrival</h3><p>Room guidance</p><h3>Search</h3><p>Search guidance</p>", challenges: [{ id: "check", title: "Room check", check: { dc: 16, skills: ["Nature"] }, degrees: { success: "It opens.", failure: "It stays shut." } }] },
        note: { title: "Room note", bodyHtml: "<p>Legacy narrative</p>" }, challenge: { title: "Challenge document", bodyHtml: "<p>Full challenge</p><details><summary>Authored instructions</summary><p>Preserve these instructions.</p></details>", typeKey: "challenge", challenges: [{ id: "artifact-copy", title: "Room check", check: { dc: 16, skills: ["Nature"] }, degrees: { success: "It opens.", failure: "It stays shut." } }] }, pc: { title: "Kota", bodyHtml: "" },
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
  const sections = page.locator(".gm-narrative-section");
  assert.equal(await sections.count(), 2);
  assert.equal(await sections.nth(0).evaluate(node => node.open), true);
  assert.equal(await sections.nth(1).evaluate(node => node.open), false);
  await sections.nth(1).locator("summary").click();
  await sections.nth(1).evaluate(node => { node.dataset.retained = "yes"; });
  const beforeCheck = await page.evaluate(() => window.fixtureWrites.length);
  await heading("Record this challenge").waitFor();
  await page.getByText("Authored instructions", { exact: true }).click();
  await page.evaluate(() => { window.fixtureChallengeDocument = document.querySelector(".gm-artifact-body .gm-content"); });
  await button("Kota").click();
  assert.equal(await button("Success").getAttribute("aria-describedby"), "gm-degree-description-success");
  await button("Success").getByText("It opens.", { exact: true }).click();
  await heading("Kota · Room check · Success").waitFor();
  assert.equal(await page.evaluate(() => window.fixtureCampaign().outcomes[0].pageId), "room");
  assert.equal(await page.evaluate(() => window.fixtureCampaign().outcomes[0].tableId), "check");
  assert.equal(await page.locator(".gm-check-history > summary").textContent(), "Challenge log (1)");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("data-gm-check-action")), "degree:check:success", "recording restores focus to the canonical action");
  assert.equal(await page.evaluate(() => window.fixtureChallengeDocument === document.querySelector(".gm-artifact-body .gm-content") && window.fixtureChallengeDocument.querySelector("details").open), true, "recording preserves the authored document and disclosure state");
  assert.equal(await sections.nth(1).getAttribute("data-retained"), "yes", "same narrative DOM retained on record");
  assert.equal(await sections.nth(1).evaluate(node => node.open), true);
  assert.equal(await page.evaluate(() => window.fixtureWrites.length), beforeCheck + 1, "view controls must not record campaign events");
  // Force a same-task departure/return before the native toggle is delivered.
  const rapidRoundTrip = await page.evaluate(() => {
    const detail = document.querySelectorAll(".gm-narrative-section")[1];
    detail.open = false;
    const tab = name => [...document.querySelectorAll('[role="tab"]')].find(node => node.textContent === name);
    tab("History").click();
    tab("Run").click();
    return !document.querySelectorAll(".gm-narrative-section")[1].open;
  });
  assert.equal(rapidRoundTrip, true, "rapid tab round-trip captures pending expansion state");
  await sections.nth(1).locator("summary").click();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await heading("Kota · Room check · Success").waitFor();
  await page.getByRole("tab", { name: "Run", exact: true }).click();
  assert.equal(await nav.locator('[aria-current="page"]').count(), 1, "Run must restore its selected tree node");
  assert.equal(await sections.nth(1).evaluate(node => node.open), true, "section state survives leaving and returning to Run");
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
