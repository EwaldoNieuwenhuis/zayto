import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Configures Android version metadata (pre-prebuild) and release signing (post-prebuild)
 * for CI/CD standalone offline builds without committing native android/ files.
 *
 * Usage:
 *   node scripts/configure-android-release.mjs --sync-version
 *   node scripts/configure-android-release.mjs --inject-signing
 */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, "..");

export const STRICT_SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?$/;

/**
 * Parses and strictly validates a release version tag (e.g. "v1.2.3" or "1.2.3-beta.1").
 * Rejects trailing characters, quotes, shell/Groovy metacharacters, and path separators.
 */
export function parseAndValidateReleaseVersion(rawTag) {
  if (typeof rawTag !== "string") {
    return null;
  }
  const trimmed = rawTag.trim();
  const versionName = trimmed.startsWith("v") ? trimmed.slice(1) : trimmed;
  if (!STRICT_SEMVER_RE.test(versionName)) {
    return null;
  }
  return versionName;
}

function runCli() {
  const mode = process.argv[2];

  if (mode === "--sync-version") {
    const rawTag = process.env.RELEASE_VERSION || "";
    const versionName = parseAndValidateReleaseVersion(rawTag);
    const versionCode = Number.parseInt(process.env.ANDROID_VERSION_CODE || "1", 10);

    if (!versionName) {
      console.error(
        `Invalid RELEASE_VERSION "${rawTag}". Expected strict semver like v1.0.0 or 1.0.0-beta.1.`
      );
      process.exit(1);
    }
    if (!Number.isInteger(versionCode) || versionCode < 1) {
      console.error(`Invalid ANDROID_VERSION_CODE "${process.env.ANDROID_VERSION_CODE}".`);
      process.exit(1);
    }

    const appJsonPath = path.join(mobileRoot, "app.json");
    const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
    appJson.expo.version = versionName;
    appJson.expo.android = {
      ...(appJson.expo.android ?? {}),
      versionCode,
    };
    appJson.expo.ios = {
      ...(appJson.expo.ios ?? {}),
      buildNumber: String(versionCode),
    };

    fs.writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`, "utf8");
    console.log(`Synced app.json: version=${versionName}, versionCode=${versionCode}`);
    process.exit(0);
  }

  if (mode === "--inject-signing") {
    const buildGradlePath = path.join(mobileRoot, "android", "app", "build.gradle");
    if (!fs.existsSync(buildGradlePath)) {
      console.error(
        `Missing ${buildGradlePath}. Run "npx expo prebuild --platform android" first.`
      );
      process.exit(1);
    }

    let gradle = fs.readFileSync(buildGradlePath, "utf8");

    if (!gradle.includes("signingConfigs {")) {
      console.error("Could not find signingConfigs block in android/app/build.gradle.");
      process.exit(1);
    }

    const releaseSigningBlock = `        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }`;

    if (!gradle.includes('System.getenv("ANDROID_KEYSTORE_PATH")')) {
      gradle = gradle.replace(
        /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\})/,
        `$1\n${releaseSigningBlock}`
      );
    }

    const updated = gradle.replace(
      /(release\s*\{[\s\S]*?signingConfig\s+)signingConfigs\.debug/,
      "$1signingConfigs.release"
    );

    if (updated === gradle) {
      console.error(
        "Failed to switch buildTypes.release from signingConfigs.debug to signingConfigs.release."
      );
      process.exit(1);
    }

    fs.writeFileSync(buildGradlePath, updated, "utf8");
    console.log("Injected production release signingConfig into android/app/build.gradle.");
    process.exit(0);
  }

  console.error(
    "Usage: node scripts/configure-android-release.mjs [--sync-version | --inject-signing]"
  );
  process.exit(1);
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectExecution) {
  runCli();
}
