import fs from "node:fs";
import path from "node:path";

const scriptSource = fs.readFileSync(
  path.resolve(__dirname, "../../../scripts/configure-android-release.mjs"),
  "utf8"
);
const regexMatch = scriptSource.match(/export const STRICT_SEMVER_RE = (\/.*\/);/);
if (!regexMatch) {
  throw new Error("Could not extract STRICT_SEMVER_RE from configure-android-release.mjs");
}
const STRICT_SEMVER_RE = new RegExp(regexMatch[1].slice(1, -1));

function parseAndValidateReleaseVersion(rawTag: string): string | null {
  const trimmed = rawTag.trim();
  const versionName = trimmed.startsWith("v") ? trimmed.slice(1) : trimmed;
  return STRICT_SEMVER_RE.test(versionName) ? versionName : null;
}

describe("configure-android-release.mjs STRICT_SEMVER_RE", () => {
  it("accepts clean semantic versions and prerelease tags", () => {
    expect(parseAndValidateReleaseVersion("v1.0.0")).toBe("1.0.0");
    expect(parseAndValidateReleaseVersion("1.2.3")).toBe("1.2.3");
    expect(parseAndValidateReleaseVersion("v2.4.1-beta.1")).toBe("2.4.1-beta.1");
    expect(parseAndValidateReleaseVersion("v1.0.0-rc.2")).toBe("1.0.0-rc.2");
  });

  it("rejects Groovy injection, quotes, path traversal, and trailing characters", () => {
    expect(parseAndValidateReleaseVersion('v1.0.0"${1+1}"')).toBeNull();
    expect(parseAndValidateReleaseVersion('v1.0.0" // comment')).toBeNull();
    expect(parseAndValidateReleaseVersion("v1.0.0/../../pwn")).toBeNull();
    expect(parseAndValidateReleaseVersion("v1.0.0\\evil")).toBeNull();
    expect(parseAndValidateReleaseVersion("v1.0.0 extra")).toBeNull();
    expect(parseAndValidateReleaseVersion("v1.0.0-")).toBeNull();
    expect(parseAndValidateReleaseVersion("")).toBeNull();
  });
});
