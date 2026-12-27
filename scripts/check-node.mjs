#!/usr/bin/env node
// Fails fast when the shell's Node is older than package.json engines.node.
//
// The default login shell on the dev machine is Node 20, while this repo needs
// a newer runtime for jsdom 31. Without this guard the mismatch
// surfaces deep inside a test worker as "Cannot read properties of undefined
// (reading 'bind')", which looks like a code failure instead of a shell setup
// problem. Runs on preinstall and preverify, so no dependencies are needed.
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const [major, minor, patch] = process.versions.node.split(".").map(Number);
// Preinstall runs before semver is available. Support only our stable, nonzero major ranges.
const supported = pkg.engines.node.split("||").some((range) => {
  const match = /^(\^|>=)([1-9]\d*)\.(\d+)\.(\d+)$/.exec(range.trim());
  if (!match) throw new Error(`check-node: unsupported Node range ${range}`);
  const [, operator, x, y, z] = match;
  if (major !== Number(x)) return operator === ">=" && major > Number(x);
  return minor > Number(y) || (minor === Number(y) && patch >= Number(z));
});
if (!supported) {
  console.error(
    `check-node: this repo needs Node ${pkg.engines.node}; ` +
      `running ${process.versions.node}.\n` +
      "Switch first (nvm use 22, or see HANDOVER §7), then retry.",
  );
  process.exit(1);
}
