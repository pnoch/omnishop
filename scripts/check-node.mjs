#!/usr/bin/env node
// Fails fast when the shell's Node is older than package.json engines.node.
//
// The default login shell on the dev machine is Node 20, while this repo needs
// Node >=22.13 (jsdom 31 needs ^22.22.2). Without this guard the mismatch
// surfaces deep inside a test worker as "Cannot read properties of undefined
// (reading 'bind')", which looks like a code failure instead of a shell setup
// problem. Runs on preinstall and preverify, so no dependencies are needed.
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const match = /^>=\s*(\d+)\.(\d+)/.exec(pkg.engines?.node ?? "");
if (!match) {
  console.error("check-node: package.json engines.node must start with >=x.y");
  process.exit(1);
}

const required = [Number(match[1]), Number(match[2])];
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < required[0] || (major === required[0] && minor < required[1])) {
  console.error(
    `check-node: this repo needs Node >= ${required[0]}.${required[1]}; ` +
      `running ${process.versions.node}.\n` +
      "Switch first (nvm use 22, or see HANDOVER §7), then retry.",
  );
  process.exit(1);
}
