import { element, button } from "../../components/dom.js";
import { containsPage } from "../../domain/story-tree.js";

export function renderStoryTree(nodes, { published, pages, forceOpen, expandTarget, getCurrentId, resumePage, onChoose }, depth = 0) {
  const list = element("ul");
  for (const node of nodes) {
    const item = element("li");
    const count = published.artifactsFor(node.pageId || node.id).length;
    const title = [node.areaCode, node.title].filter(Boolean).join(" ") + " (" + count + ")";
    let row = item;
    if (node.children?.length) {
      const branch = element("details");
      branch.open = forceOpen || depth <= 1 || containsPage(node, expandTarget || getCurrentId() || resumePage);
      const summary = element("summary");
      branch.append(summary);
      const populate = () => {
        if (branch.open && branch.children.length === 1) branch.append(renderStoryTree(node.children, { published, pages, forceOpen, expandTarget, getCurrentId, resumePage, onChoose }, depth + 1));
      };
      branch.addEventListener("toggle", populate);
      populate();
      item.append(branch);
      row = summary;
    }
    if (node.pageId && Object.hasOwn(pages, node.pageId)) {
      const choice = button(title, () => {
        onChoose(node, choice);
      });
      choice.dataset.pageId = node.pageId;
      const nodeKind = node.typeKey || node.kind;
      if (nodeKind) choice.dataset.node = nodeKind;
      row.append(choice);
    } else row.append(document.createTextNode(title));
    list.append(item);
  }
  return list;
}
