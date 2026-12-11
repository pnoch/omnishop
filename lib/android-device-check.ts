/**
 * Parsing for `scripts/android-device-check.ts`.
 *
 * Kept separate from the CLI so the UI-tree parsing (which is the part that
 * silently goes wrong when a screen changes) has real tests. The CLI only adds
 * adb calls.
 */

export interface UiNode {
  text: string;
  desc: string;
  label: string;
  checked: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

export function decodeXml(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos);/g, (entity) => ENTITIES[entity] ?? entity);
}

function attr(tag: string, name: string): string {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return match ? decodeXml(match[1]!) : "";
}

/** Every labelled node with a real rectangle, in document order. */
export function parseNodes(xml: string): UiNode[] {
  const nodes: UiNode[] = [];
  for (const match of xml.matchAll(/<node\b[^>]*>/g)) {
    const tag = match[0];
    const bounds = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(attr(tag, "bounds"));
    if (!bounds) continue;
    const x1 = Number(bounds[1]);
    const y1 = Number(bounds[2]);
    const x2 = Number(bounds[3]);
    const y2 = Number(bounds[4]);
    const text = attr(tag, "text").trim();
    const desc = attr(tag, "content-desc").trim();
    const label = text || desc;
    if (!label) continue;
    nodes.push({
      text,
      desc,
      label,
      checked: attr(tag, "checked") === "true",
      x1,
      y1,
      x2,
      y2,
      cx: Math.round((x1 + x2) / 2),
      cy: Math.round((y1 + y2) / 2),
      width: x2 - x1,
      height: y2 - y1,
    });
  }
  return nodes;
}

/**
 * Exact match by default: "Settings" must not select "Settings sections" or
 * "Open settings". Callers that want a substring opt in.
 */
export function findNode(
  nodes: UiNode[],
  label: string,
  { exact = true }: { exact?: boolean } = {},
): UiNode | null {
  return (
    nodes.find(
      (node) =>
        (exact ? node.label === label : node.label.includes(label)) &&
        node.width > 0 &&
        node.height > 0,
    ) ?? null
  );
}
