/**
 * Parsing for `scripts/android-preflight.ts`.
 *
 * The CLI shells out to aapt/apksigner; these pure functions turn their output
 * into the facts the release gate compares. Kept separate so malformed or
 * changed tool output is caught by tests, not by a false PASS.
 */

export interface Badging {
  packageName: string;
  versionCode: number;
  versionName: string;
  sdkVersion: number | null;
  targetSdkVersion: number | null;
  abis: string[];
  label: string | null;
}

export function parseBadging(output: string): Badging | null {
  const pkg = output.match(
    /^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m,
  );
  if (!pkg) return null;
  const sdk = output.match(/^sdkVersion:'(\d+)'/m);
  const target = output.match(/^targetSdkVersion:'(\d+)'/m);
  const abis = output.match(/^native-code: (.+)$/m);
  const label = output.match(/^application-label:'([^']*)'/m);
  return {
    packageName: pkg[1]!,
    versionCode: Number(pkg[2]),
    versionName: pkg[3]!,
    sdkVersion: sdk ? Number(sdk[1]) : null,
    targetSdkVersion: target ? Number(target[1]) : null,
    abis: abis
      ? [...abis[1]!.matchAll(/'([^']+)'/g)].map((match) => match[1]!)
      : [],
    label: label ? label[1]! : null,
  };
}

export function parsePermissions(output: string): string[] {
  return [...output.matchAll(/^uses-permission: name='([^']+)'/gm)].map(
    (match) => match[1]!,
  );
}

export function parseSignerSha256(output: string): string | null {
  const match = output.match(/certificate SHA-256 digest: ([0-9a-fA-F:]+)/);
  return match ? match[1]!.replace(/:/g, "").toLowerCase() : null;
}

export function missingPermissions(
  actual: string[],
  required: string[],
): string[] {
  const have = new Set(actual);
  return required.filter((permission) => !have.has(permission));
}

const PRODUCTION_WEB_URL = "https://web.omnishop.siamcreations.app";
const DEV_BUNDLE_URL = /(?:localhost|127\.0\.0\.1|10\.0\.2\.2):3000/;

/** Rejects an artifact whose JS bundle points at a local dev server. */
export function productionUrlEmbedded(bundle: string): boolean {
  return bundle.includes(PRODUCTION_WEB_URL) && !DEV_BUNDLE_URL.test(bundle);
}

/**
 * `app.config.ts` is the source of the version code; the built artifact must
 * agree with it or the upload will be rejected as a reused/bumped code.
 */
export function versionCodeFromSource(source: string): number | null {
  const match = source.match(/versionCode:\s*(\d+)/);
  return match ? Number(match[1]) : null;
}
