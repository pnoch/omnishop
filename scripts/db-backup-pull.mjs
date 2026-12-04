import { spawnSync } from "node:child_process";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

/**
 * Mirror the encrypted production backups onto this machine.
 *
 * `nightly-backup.yml` publishes each dump to the rolling `db-backups` release,
 * but a release asset still lives in the same GitHub account as the repo. That
 * covers a bad deploy or expired artifacts; it does not cover losing the
 * account. A copy on a different machine does, so this pulls the newest dumps
 * into a local directory.
 *
 * Every download is checked against the SHA-256 GitHub recorded at upload, the
 * `Salted__` header that proves it is encrypted, and — when BACKUP_PASSPHRASE is
 * set — a decrypt-and-count-tables pass. A file that fails any check is deleted
 * rather than left behind to look like a backup.
 *
 * Usage:
 *   pnpm db:backup:pull [--dir=backups/offsite] [--keep=14] [--repo=owner/name]
 *
 * The passphrase is never required: without it the digest and header checks
 * still prove the bytes are the ones GitHub stored and that they are ciphertext.
 */

const TAG = "db-backups";
const ENC_MAGIC = Buffer.from("Salted__");
const MIN_TABLES = 20;
const ASSET_PATTERN = /^omnishop-\d{8}-\d{6}\.sql\.gz(\.enc)?$/;

function argValue(name, fallback) {
  const prefix = `${name}=`;
  const hit = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function fail(message) {
  console.error(`db:backup:pull: ${message}`);
  process.exit(1);
}

function gh(args) {
  // `gh` shells out to git, which reads the system gitconfig. Some setups have
  // a broken one that makes every gh call fail; ignoring it is always safe.
  const result = spawnSync("gh", args, {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1" },
  });
  if (result.error) fail(`could not run gh (${result.error.message})`);
  return result;
}

function repoSlug() {
  const explicit = argValue("--repo", process.env.GH_REPO ?? "");
  if (explicit) return explicit;
  const remote = spawnSync("git", ["remote", "get-url", "origin"], {
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1" },
  });
  const url = (remote.stdout ?? "").trim();
  const match = /github\.com[:/]+([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url);
  if (!match) fail("could not infer the repo; pass --repo=owner/name");
  return `${match[1]}/${match[2]}`;
}

function listAssets(repo) {
  const result = gh(["api", `repos/${repo}/releases/tags/${TAG}`]);
  if (result.status !== 0) {
    if (/not found|404/i.test(result.stderr ?? "")) {
      fail(
        `no "${TAG}" release in ${repo} yet — the nightly job creates it on its first run`,
      );
    }
    fail((result.stderr || "gh api failed").trim());
  }
  const release = JSON.parse(result.stdout);
  const assets = (release.assets ?? [])
    .filter((asset) => ASSET_PATTERN.test(asset.name))
    .map((asset) => ({
      name: asset.name,
      size: asset.size,
      // GitHub records a digest only for assets uploaded recently. A missing
      // digest downgrades the check to size + header, which is reported.
      digest:
        typeof asset.digest === "string" ? asset.digest.replace(/^sha256:/, "") : "",
    }));
  // Names carry the UTC timestamp, so a reverse sort is newest-first.
  return assets.sort((a, b) => b.name.localeCompare(a.name));
}

function fileSha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function isEncrypted(file) {
  const head = readFileSync(file).subarray(0, ENC_MAGIC.length);
  return head.equals(ENC_MAGIC);
}

function humanSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * Decrypt to stdout in memory and count the schema. The dumps are a few hundred
 * KB, so this stays cheap; a real restore into MySQL is a separate, deliberate
 * drill (`pnpm db:restore`).
 */
function decryptCheck(file) {
  if (spawnSync("openssl", ["version"], { encoding: "utf8" }).status !== 0) {
    return { skipped: true };
  }
  const result = spawnSync(
    "openssl",
    [
      "enc",
      "-d",
      "-aes-256-cbc",
      "-pbkdf2",
      "-iter",
      "200000",
      "-pass",
      "env:BACKUP_PASSPHRASE",
      "-in",
      file,
    ],
    { maxBuffer: 256 * 1024 * 1024 },
  );
  if (result.status !== 0) {
    return { error: (result.stderr ?? "").toString().trim() || "openssl failed" };
  }
  const sql = gunzipSync(result.stdout).toString("utf8");
  return { tables: (sql.match(/CREATE TABLE/g) ?? []).length };
}

const repo = repoSlug();
const dir = path.resolve(argValue("--dir", process.env.BACKUP_DIR ?? "backups/offsite"));
const keep = Math.max(
  1,
  Number(argValue("--keep", process.env.BACKUP_KEEP ?? "14")) || 14,
);
const passphrase = process.env.BACKUP_PASSPHRASE ?? "";

mkdirSync(dir, { recursive: true });

const assets = listAssets(repo);
if (assets.length === 0) fail(`the ${TAG} release has no backup assets`);

const wanted = assets.slice(0, keep);
console.log(
  `db:backup:pull: ${assets.length} dump(s) on ${repo} ${TAG}; mirroring the newest ${wanted.length}` +
    (passphrase ? " with a decrypt check" : ""),
);

let pulled = 0;
let skipped = 0;

for (const asset of wanted) {
  const file = path.join(dir, asset.name);
  const exists = existsSync(file);

  // Idempotent: a file that already matches GitHub's digest is not re-fetched.
  if (exists && asset.digest && fileSha256(file) === asset.digest) {
    skipped += 1;
    continue;
  }

  const download = gh([
    "release",
    "download",
    TAG,
    "--repo",
    repo,
    "--pattern",
    asset.name,
    "--dir",
    dir,
    "--clobber",
  ]);
  if (download.status !== 0) {
    fail(`could not download ${asset.name}: ${(download.stderr || "").trim()}`);
  }

  const drop = (reason) => {
    if (existsSync(file)) unlinkSync(file);
    fail(`rejected ${asset.name}: ${reason}`);
  };

  const actual = statSync(file).size;
  if (asset.size && actual !== asset.size) {
    drop(`expected ${asset.size} bytes, got ${actual}`);
  }
  if (asset.digest) {
    const digest = fileSha256(file);
    if (digest !== asset.digest) {
      drop(`sha256 ${digest.slice(0, 12)}… does not match GitHub's ${asset.digest.slice(0, 12)}…`);
    }
  }
  if (!isEncrypted(file)) {
    drop("file is not openssl ciphertext — refusing to keep a plaintext dump");
  }

  let detail = asset.digest ? "sha256 ok" : "size ok (GitHub recorded no digest)";
  if (passphrase) {
    const check = decryptCheck(file);
    if (check.error) drop(`does not decrypt with BACKUP_PASSPHRASE (${check.error})`);
    if (check.skipped) {
      detail += ", decrypt check skipped: openssl not installed";
    } else {
      if (check.tables < MIN_TABLES) drop(`decrypted dump has only ${check.tables} tables`);
      detail += `, ${check.tables} tables`;
    }
  }

  pulled += 1;
  console.log(`db:backup:pull: ${asset.name} (${humanSize(actual)}, ${detail})`);
}

// Prune anything local that is no longer among the newest `keep` — otherwise a
// directory that has been pulling for a year quietly fills the disk.
const keepNames = new Set(wanted.map((asset) => asset.name));
const pruned = readdirSync(dir)
  .filter((name) => ASSET_PATTERN.test(name) && !keepNames.has(name))
  .sort();
for (const name of pruned) unlinkSync(path.join(dir, name));

const local = readdirSync(dir).filter((name) => ASSET_PATTERN.test(name)).sort();
const bytes = local.reduce((sum, name) => sum + statSync(path.join(dir, name)).size, 0);
const newest = local.at(-1) ?? "none";

console.log(
  `db:backup:pull: ${pulled} pulled, ${skipped} already current, ${pruned.length} pruned → ` +
    `${local.length} dump(s), ${humanSize(bytes)} in ${path.relative(process.cwd(), dir)}`,
);
console.log(`db:backup:pull: newest ${newest}`);
console.log(
  "db:backup:pull: copy this directory to another disk or host; a copy on the same machine is not off-site.",
);
