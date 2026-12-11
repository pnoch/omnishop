import { describe, expect, it } from "vitest";
import { decodeXml, findNode, parseNodes } from "../lib/android-device-check";

const XML = `<hierarchy rotation="0">
  <node index="0" text="Settings" content-desc="" checked="false" bounds="[24,120][300,180]" />
  <node index="1" text="" content-desc="Enable background refresh" checked="true" bounds="[900,400][980,440]" />
  <node index="2" text="Alerts &amp; Reminders" content-desc="" checked="false" bounds="[24,200][400,260]" />
  <node index="3" text="" content-desc="" checked="false" bounds="[0,0][0,0]" />
</hierarchy>`;

describe("android device-check UI parsing", () => {
  it("reads text, content descriptions, bounds and centers", () => {
    const nodes = parseNodes(XML);
    expect(nodes).toHaveLength(3);
    const settings = findNode(nodes, "Settings")!;
    expect(settings.cx).toBe(162);
    expect(settings.cy).toBe(150);
    expect(settings.width).toBe(276);
    expect(settings.height).toBe(60);
    expect(findNode(nodes, "Enable background refresh")?.checked).toBe(true);
  });

  it("decodes entities in labels", () => {
    expect(decodeXml("Alerts &amp; Reminders")).toBe("Alerts & Reminders");
    expect(findNode(parseNodes(XML), "Alerts & Reminders")).not.toBeNull();
  });

  it("matches exactly by default and by substring only when asked", () => {
    const nodes = parseNodes(XML);
    expect(findNode(nodes, "Setting")).toBeNull();
    expect(findNode(nodes, "Setting", { exact: false })?.label).toBe("Settings");
    expect(findNode(nodes, "Missing")).toBeNull();
  });

  it("ignores unlabeled nodes", () => {
    expect(parseNodes(XML).some((node) => node.label.length === 0)).toBe(false);
  });
});
