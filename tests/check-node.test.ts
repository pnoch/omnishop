import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it.each([
  ["22.22.1", 1],
  ["22.22.2", 0],
  ["23.0.0", 1],
  ["24.14.9", 1],
  ["24.15.0", 0],
  ["25.0.0", 1],
  ["26.0.0", 0],
] as const)(
  "checks Node %s against the toolchain requirements",
  (version, status) => {
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
    Object.defineProperty(process.versions, 'node', {value: '${version}'});
    await import('./scripts/check-node.mjs');
  `,
      ],
      { encoding: "utf8" },
    );
    expect(result.status, result.stderr).toBe(status);
    if (status)
      expect(result.stderr).toContain("check-node: this repo needs Node");
  },
);
