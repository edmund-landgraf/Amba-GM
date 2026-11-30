import { element, button } from "../../components/dom.js";
import { apiBaseUrl } from "../../services/amba.js";
import { safeMediaUrl } from "../../domain/artifact-context.js";

// Exact voice IDs supported by AMBA's cloudTtsVoices registry.
const voices = [
  ["en-US-GuyNeural", "male", "Male — US"],
  ["en-GB-RyanNeural", "male", "Male — UK"],
  ["storyteller-male", "male", "Male — Australia"],
  ["en-US-AriaNeural", "female", "Female — US"],
  ["en-GB-SoniaNeural", "female", "Female — UK"],
  ["storyteller-female", "female", "Female — Australia"],
];
const privateSelector = ".gm-only,.gm-note,.secret,.spoiler";
const readSelector = ".read-aloud,.readaloud,.gm-read-aloud";
export function createMediaControls() {
  const base = new URL(apiBaseUrl, location.href).origin;
  let voiceId = voices[0][0], request, narration, objectUrl, activeButton;
  let ambient = [], currentPage, ambientPlaying = false, ambientGeneration = 0;
  function stopSpeech() {
    request?.abort(); request = undefined;
    if (narration) { narration.pause(); narration.src = ""; narration = undefined; }
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = undefined; }
    if (activeButton) { activeButton.textContent = "Play read-aloud"; activeButton = undefined; }
  }
  function stopAmbient() {
    ambientGeneration++;
    for (const audio of ambient) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
    ambient = []; ambientPlaying = false;
  }
  function stop() { stopSpeech(); stopAmbient(); currentPage = undefined; }
  function enter(id) {
    if (id !== currentPage) { stop(); currentPage = id; }
    else stopSpeech();
  }
  function decorateNarrative(content) {
    if (!content) return;
    const passages = [...content.querySelectorAll(readSelector)].filter(node =>
      !node.closest(privateSelector) && !node.parentElement?.closest(readSelector));
    if (!passages.length) return;
    const selector = element("select");
    selector.setAttribute("aria-label", "AMBA read-aloud voice");
    for (const [id, , label] of voices) {
      const option = element("option", label); option.value = id; selector.append(option);
    }
    selector.value = voiceId;
    selector.addEventListener("change", () => { stopSpeech(); voiceId = selector.value; });
    const toolbar = element("div"); toolbar.className = "gm-voice-toolbar";
    toolbar.append(element("span", "Read-aloud voice"), selector);
    content.before(toolbar);
    for (const [i, passage] of passages.entries()) {
      const clone = passage.cloneNode(true);
      clone.querySelectorAll(privateSelector).forEach(node => node.remove());
      if (passage.classList.contains("amba-md-descriptive") && clone.firstElementChild?.localName === "h5") clone.firstElementChild.remove();
      // Preserve spaces between block elements without reading GM-only text.
      clone.querySelectorAll("p,div,br,li").forEach(node => node.append(" "));
      const text = clone.textContent.replace(/\s+/g, " ").trim();
      if (!text) continue;
      const bar = element("div"); bar.className = "gm-read-aloud-controls";
      bar.append(element("strong", i === 0 ? "Opening read-aloud" : "Read-aloud " + (i + 1)));
      const status = element("span"); status.setAttribute("role", "status");
      const play = button("Play read-aloud", async () => {
        if (activeButton === play) { stopSpeech(); status.textContent = ""; return; }
        stopSpeech(); activeButton = play; play.textContent = "Stop";
        status.textContent = "Loading audio…";
        const controller = new AbortController(); request = controller;
        const chosen = voices.find(v => v[0] === voiceId) || voices[0];
        try {
          if (text.length > 8000) throw new Error("This passage exceeds AMBA's 8,000-character speech limit.");
          const response = await fetch(apiBaseUrl + "/tts/speak", {
            method: "POST", credentials: "include", signal: controller.signal,
            headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
            body: JSON.stringify({ text, gender: chosen[1], voiceId: chosen[0] }),
          });
          if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) throw new Error("AMBA speech audio is unavailable.");
          const blob = await response.blob();
          if (controller.signal.aborted || request !== controller) return;
          objectUrl = URL.createObjectURL(blob); narration = new Audio(objectUrl);
          narration.addEventListener("ended", () => { if (request === controller) { stopSpeech(); status.textContent = ""; } });
          narration.addEventListener("error", () => { if (request === controller) { stopSpeech(); status.textContent = "Audio could not play."; } });
          await narration.play();
          if (request === controller) status.textContent = "";
        } catch (error) {
          if (controller.signal.aborted || request !== controller) return;
          stopSpeech(); status.textContent = error.message || "Playback failed.";
        }
      });
      bar.append(play, status); passage.prepend(bar);
    }
  }
  function render(parent, data) {
    const art = safeMediaUrl(data.artUrl || data.presentation?.artUrl, base);
    const scope = data.soundscape || data.metadata?.soundscape;
    const baked = data.presentation?.layers;
    const layers = Array.isArray(baked) && baked.length ? baked : Array.isArray(scope?.layers) ? scope.layers : [];
    const master = typeof scope?.masterVolume === "number" ? Math.max(0, Math.min(1, scope.masterVolume)) : .8;
    const playable = layers.flatMap(layer => {
      const src = safeMediaUrl(layer?.src || layer?.previewUrl, base);
      if (!src) return [];
      const volume = typeof layer.volume === "number" && Number.isFinite(layer.volume) ? Math.max(0, Math.min(1, layer.volume)) : .5;
      return [{ src, volume: layer.src ? volume : volume * master, loop: layer.loop !== false }];
    });
    if (!art && !layers.length) return;
    const bar = element("div"); bar.className = "gm-media-toolbar";
    if (art) {
      const dialog = element("dialog");
      const img = element("img"); img.src = art; img.alt = data.title || "Background artwork"; img.loading = "lazy";
      dialog.append(button("Close artwork", () => dialog.close()), img);
      bar.append(button("Background artwork", () => dialog.showModal()), dialog);
    }
    if (layers.length) {
      const status = element("span"); status.setAttribute("role", "status");
      const control = button(ambientPlaying ? "Stop ambient audio" : "Play ambient audio", async () => {
        if (ambientPlaying) { stopAmbient(); control.textContent = "Play ambient audio"; status.textContent = ""; return; }
        const generation = ++ambientGeneration;
        ambient = playable.map(layer => {
          const audio = new Audio(layer.src); audio.loop = layer.loop; audio.volume = layer.volume; return audio;
        });
        ambientPlaying = true; control.textContent = "Stop ambient audio";
        const results = await Promise.allSettled(ambient.map(audio => audio.play()));
        if (generation !== ambientGeneration) return;
        if (results.every(result => result.status === "rejected")) {
          stopAmbient(); control.textContent = "Play ambient audio"; status.textContent = "Ambient audio unavailable.";
        } else if (results.some(result => result.status === "rejected")) status.textContent = "Some ambient layers could not play.";
      });
      control.disabled = !playable.length;
      if (!playable.length) status.textContent = "No published playable ambient layers.";
      bar.append(control, status);
    }
    parent.append(bar);
  }
  return { enter, stop, render, decorateNarrative };
}
