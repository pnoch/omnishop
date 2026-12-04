import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";

// The point of db:backup:pull is that a bad download must never masquerade as a
// backup, so these drive the real script against a stub `gh` and assert the
// rejection paths, not just the happy one.

const SCRIPT = path.resolve("scripts/db-backup-pull.mjs");
const hasOpenssl = spawnSync("openssl", ["version"]).status === 0;

// Minimal `gh`: serve the canned release JSON, and satisfy `release download`
// by copying the fixture. Anything else is a bug in the script under test.
const FAKE_GH = `#!/usr/bin/env node
const { copyFileSync, mkdirSync, readFileSync } = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
if (args[0] === "api") {
  if (process.env.FAKE_GH_ERROR) {
    process.stderr.write(process.env.FAKE_GH_ERROR + "\\n");
    process.exit(1);
  }
  process.stdout.write(readFileSync(process.env.FAKE_GH_RELEASE, "utf8"));
  process.exit(0);
}
if (args[0] === "release" && args[1] === "download") {
  const pattern = args[args.indexOf("--pattern") + 1];
  const dir = args[args.indexOf("--dir") + 1];
  mkdirSync(dir, { recursive: true });
  copyFileSync(path.join(process.env.FAKE_GH_ASSETS, pattern), path.join(dir, pattern));
  process.exit(0);
}
process.stderr.write("fake gh: unhandled " + args.join(" ") + "\\n");
process.exit(1);
`;

function sha256(body: Buffer): string {
  return createHash("sha256").update(body).digest("hex");
}

/** Bytes that pass the `Salted__` check without being a real encryption. */
function fakeCiphertext(): Buffer {
  return Buffer.concat([
    Buffer.from("Salted__"),
    Buffer.from("0123456789abcdef"),
    Buffer.from("not really ciphertext but the right header"),
  ]);
}

interface Fixture {
  name: string;
  body: Buffer;
  /** Override the digest the release claims, to simulate a corrupt download. */
  digest?: string;
}

const roots: string[] = [];

function workspace(assets: Fixture[]) {
  const root = mkdtempSync(path.join(tmpdir(), "omnishop-pull-"));
  roots.push(root);
  const bin = path.join(root, "bin");
  const assetDir = path.join(root, "assets");
  mkdirSync(bin);
  mkdirSync(assetDir);
  const gh = path.join(bin, "gh");
  writeFileSync(gh, FAKE_GH);
  chmodSync(gh, 0o755);

  for (const asset of assets) {
    writeFileSync(path.join(assetDir, asset.name), asset.body);
  }
  const releasePath = path.join(root, "release.json");
  writeFileSync(
    releasePath,
    JSON.stringify({
      assets: assets.map((asset) => ({
        name: asset.name,
        size: asset.body.length,
        digest: asset.digest ?? `sha256:${sha256(asset.body)}`,
      })),
    }),
  );

  return { root, bin, assetDir, releasePath, out: path.join(root, "out") };
}

function run(
  ws: ReturnType<typeof workspace>,
  args: string[] = [],
  env: Record<string, string> = {},
) {
  return spawnSync(
    process.execPath,
    [SCRIPT, "--repo=test/owner", `--dir=${ws.out}`, ...args],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${ws.bin}${path.delimiter}${process.env.PATH ?? ""}`,
        FAKE_GH_ASSETS: ws.assetDir,
        FAKE_GH_RELEASE: ws.releasePath,
        BACKUP_DIR: "",
        BACKUP_KEEP: "",
        BACKUP_PASSPHRASE: "",
        ...env,
      },
    },
  );
}

function outFiles(ws: ReturnType<typeof workspace>): string[] {
  if (!existsSync(ws.out)) return [];
  return readdirSync(ws.out).sort();
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("db:backup:pull", () => {
  it("pulls every asset and prunes one that fell out of the window", () => {
    const ws = workspace([
      { name: "omnishop-20261202-000000.sql.gz.enc", body: fakeCiphertext() },
      { name: "omnishop-20261203-000000.sql.gz.enc", body: fakeCiphertext() },
    ]);
    mkdirSync(ws.out, { recursive: true });
    writeFileSync(path.join(ws.out, "omnishop-20261101-000000.sql.gz.enc"), "stale");

    const result = run(ws);

    expect(result.status, result.stderr).toBe(0);
    expect(outFiles(ws)).toEqual([
      "omnishop-20261202-000000.sql.gz.enc",
      "omnishop-20261203-000000.sql.gz.enc",
    ]);
    expect(result.stdout).toContain("2 pulled");
    expect(result.stdout).toContain("1 pruned");
  });

  it("does not re-download a dump that already matches the digest", () => {
    const ws = workspace([
      { name: "omnishop-20261203-000000.sql.gz.enc", body: fakeCiphertext() },
    ]);
    expect(run(ws).status).toBe(0);

    const second = run(ws);

    expect(second.status).toBe(0);
    expect(second.stdout).toContain("0 pulled, 1 already current");
  });

  it("rejects a download whose bytes do not match the recorded digest", () => {
    const ws = workspace([
      {
        name: "omnishop-20261203-000000.sql.gz.enc",
        body: fakeCiphertext(),
        digest: `sha256:${"0".repeat(64)}`,
      },
    ]);

    const result = run(ws);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("does not match");
    expect(outFiles(ws)).toEqual([]);
  });

  it("refuses to keep a dump that is not ciphertext", () => {
    const ws = workspace([
      { name: "omnishop-20261203-000000.sql.gz.enc", body: Buffer.from("CREATE TABLE users") },
    ]);

    const result = run(ws);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("not openssl ciphertext");
    expect(outFiles(ws)).toEqual([]);
  });

  it.skipIf(!hasOpenssl)("decrypts with the passphrase and counts the schema", () => {
    const root = mkdtempSync(path.join(tmpdir(), "omnishop-enc-"));
    roots.push(root);
    const plain = path.join(root, "dump.sql.gz");
    writeFileSync(
      plain,
      gzipSync(
        Buffer.from(
          Array.from({ length: 25 }, (_, i) => `CREATE TABLE t${i} (id int);`).join("\n"),
        ),
      ),
    );
    const encrypted = spawnSync(
      "openssl",
      [
        "enc",
        "-aes-256-cbc",
        "-pbkdf2",
        "-iter",
        "200000",
        "-pass",
        "env:ENC_PASS",
        "-in",
        plain,
      ],
      { env: { ...process.env, ENC_PASS: "correct horse" }, maxBuffer: 64 * 1024 * 1024 },
    );
    expect(encrypted.status).toBe(0);

    const name = "omnishop-20261203-000000.sql.gz.enc";
    const ws = workspace([{ name, body: encrypted.stdout }]);

    const good = run(ws, [], { BACKUP_PASSPHRASE: "correct horse" });
    expect(good.status, good.stderr).toBe(0);
    expect(good.stdout).toContain("25 tables");
    expect(outFiles(ws)).toEqual([name]);

    rmSync(ws.out, { recursive: true, force: true });
    const bad = run(ws, [], { BACKUP_PASSPHRASE: "wrong passphrase" });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("does not decrypt");
    expect(outFiles(ws)).toEqual([]);
  });

  it("fails clearly when the release has nothing to mirror yet", () => {
    const ws = workspace([]);

    const result = run(ws);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("no backup assets");
  });

  it("explains a missing release instead of reporting a download failure", () => {
    const ws = workspace([]);

    const result = run(ws, [], { FAKE_GH_ERROR: "gh: Not Found (HTTP 404)" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('no "db-backups" release');
  });
});
