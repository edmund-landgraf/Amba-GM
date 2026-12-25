import { element, button } from "../../components/dom.js";
import { referenceTone, safeMediaUrl } from "../../domain/artifact-context.js";
import { READ_ALOUD_CLASSES, PRIVATE_CLASSES } from "./read-aloud.js";
import { adventureProvider } from "../../services/adventure-provider.js";

const allowed = new Set("article section aside header div span p strong em b i small br hr blockquote h1 h2 h3 h4 h5 h6 ul ol li dl dt dd figure figcaption table caption thead tbody tfoot tr th td details summary pre code label".split(" "));
const semanticClasses = new Set("read-aloud readaloud boxed-text gm-note gm-only secret spoiler amba-checklist amba-checklist--generic amba-checklist--subsystem amba-checklist--takeaways amba-checklist--preparation amba-checklist__grid amba-checklist__section amba-checklist__item amba-checklist__note prep-checklist prep-section prep-check prep-note skill-challenge skill-challenge--pf2e dc-table stat-row check-result prepared-dialogue".split(" "));

export function renderPublishedContent(page, data, options = {}) {
  const base = options.baseUrl || new URL(adventureProvider.assetBaseUrl, location.href).origin;
  const media = value => safeMediaUrl(value, base);
  const illustration = !options.hideArt && media(data.artUrl);
  if (illustration) {
    const img = element("img");
    img.src = illustration;
    img.alt = data.title;
    page.append(img);
  }
  if (!data.bodyHtml) return null;
  const content = element("div");
  content.className = "gm-content";
  const source = element("template");
  source.innerHTML = data.bodyHtml;
  // Privacy markers must survive even if an authored element is not allowed
  // in the GM renderer. Otherwise flattening can make GM-only text speakable.
  function preserveSemantics(child, node) {
    for (const name of node.classList) {
      if (semanticClasses.has(name)) child.classList.add(name);
      if (name === "amba-md-descriptive") child.classList.add("gm-read-aloud", "amba-md-descriptive");
      if (name === "amba-md-gm") child.classList.add("gm-only");
      if (READ_ALOUD_CLASSES.includes(name)) child.classList.add("gm-read-aloud", name);
      if (PRIVATE_CLASSES.includes(name.toLowerCase())) child.classList.add("gm-only", name.toLowerCase());
    }
    // Hidden authored text remains visible to the GM, but is never spoken.
    if (node.hasAttribute("hidden") || node.hasAttribute("inert") || node.getAttribute("aria-hidden")?.trim().toLowerCase() === "true" ||
        node.style?.display === "none" || ["hidden", "collapse"].includes(node.style?.visibility) ||
        node.style?.contentVisibility === "hidden")
      child.classList.add("gm-only");
  }
  function copy(parent, nodes) {
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) { parent.append(node.textContent); continue; }
      const tag = node.localName;
      if (!tag || ["script","style","iframe","object","embed","form","template","svg"].includes(tag)) continue;
      const embeddedId = node.getAttribute("data-synd-content-id");
      if (embeddedId && node.classList.contains("syndication-artifact") && options.excludeArtifacts?.has(embeddedId)) continue;
      if (tag === "img") {
        const url = media(node.getAttribute("src"));
        if (url) {
          const img = element("img");
          img.src = url;
          img.alt = node.getAttribute("alt") || "";
          img.loading = "lazy";
          preserveSemantics(img, node);
          parent.append(img);
        }
      } else if (tag === "a" || (tag === "span" && node.classList.contains("amba-node-ref") && node.hasAttribute("data-node-id"))) {
        const href = node.getAttribute("href");
        const link = options.resolveReference?.(href, node.getAttribute("data-node-id"));
        let child;
        if (link?.kind === "internal" && options.openReference) {
          child = button("", () => options.openReference(link.id));
          child.className = "gm-reference-link";
        } else if (link?.kind === "external" || (!link && media(href))) {
          child = element("a");
          child.href = link?.href || media(href);
          child.target = "_blank";
          child.rel = "noopener noreferrer";
        } else {
          child = element("span");
          child.title = "Reference unavailable in this publication";
        }
        preserveSemantics(child, node);
        const tone = referenceTone(href) || (link?.kind === "internal" ? options.referenceTone?.(link.id) : "") || "";
        if (tone) child.dataset.tone = tone;
        if (link?.kind === "unavailable") child.classList.add("gm-reference-unavailable");
        copy(child, node.childNodes);
        parent.append(child);
      } else if (tag === "input" && node.getAttribute("type")?.toLowerCase() === "checkbox") {
        const input = element("input");
        input.type = "checkbox";
        input.checked = node.hasAttribute("checked");
        input.disabled = true;
        input.title = "Published checklist — campaign tracking is not implemented";
        preserveSemantics(input, node);
        parent.append(input);
      } else if (allowed.has(tag)) {
        const child = element(tag);
        preserveSemantics(child, node);
        if (tag === "td" || tag === "th") {
          for (const attr of ["colspan", "rowspan"]) {
            const value = Number(node.getAttribute(attr));
            if (Number.isInteger(value) && value >= 1 && value <= 100) child.setAttribute(attr, String(value));
          }
        }
        if (tag === "details" && node.hasAttribute("open")) child.open = true;
        copy(child, node.childNodes);
        parent.append(child);
      } else {
        const wrapper = element("span");
        preserveSemantics(wrapper, node);
        if (wrapper.classList.length) {
          copy(wrapper, node.childNodes);
          parent.append(wrapper);
        } else copy(parent, node.childNodes);
      }
    }
  }
  copy(content, source.content.childNodes);
  page.append(content);
  return content;
}
