import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runAndroidVerification } from "./verify/android-driver.mjs";
import { runIosVerification } from "./verify/ios-driver.mjs";
import { ensureMetro } from "./verify/metro-manager.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(mobileRoot, "..");

function printHelp() {
  console.log(`Zayto Multi-Device Visual Verification Harness

Usage:
  node scripts/verify-devices.mjs [options]

Options:
  --platforms <list>   Comma-separated platforms: android,ios (default: android,ios)
  --devices <list>     Comma-separated form factors: phone,tablet,small-phone,large-phone (default: phone,tablet)
  --all-android        Verify all 4 Android AVDs (small-phone,phone,large-phone,tablet)
  --routes <list>      Comma-separated Expo Router paths (default: /,/learn,/dictionary,/stats)
  --mode <mode>        Launch mode: expo-go | dev-client (default: expo-go)
  --port <number>          Metro bundler port (default: 8081)
  --initial-wait-ms <num>  Settle wait in ms for first route cold bundle (default: 15000)
  --wait-ms <number>       Settle wait in ms after subsequent routes (default: 4500)
  --headless           Run Android emulators without a GUI window
  --keep-alive         Leave newly booted emulators/simulators running after exit
  --dump-ui            Dump Android uiautomator XML alongside PNG screenshots
  --flow <path>        Optional Maestro YAML flow to execute per device
  --skip-metro         Do not start Metro (useful for offline smoke checks)
  --out <dir>          Output directory (default: <repo>/.verify/latest)
  --help               Show this help text
`);
}

function parseArgs(argv) {
  const opts = {
    platforms: ["android", "ios"],
    devices: ["phone", "tablet"],
    routes: ["/", "/learn", "/dictionary", "/stats"],
    mode: "expo-go",
    port: 8081,
    initialWaitMs: 15000,
    waitMs: 4500,
    headless: false,
    keepAlive: false,
    dumpUi: false,
    flowPath: null,
    skipMetro: false,
    outRoot: path.join(repoRoot, ".verify", "latest"),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--platforms") {
      opts.platforms = (argv[++i] ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === "--devices") {
      opts.devices = (argv[++i] ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === "--all-android") {
      opts.devices = ["small-phone", "phone", "large-phone", "tablet"];
    } else if (arg === "--routes") {
      opts.routes = (argv[++i] ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === "--mode") {
      const val = argv[++i];
      if (val !== "expo-go" && val !== "dev-client") {
        throw new Error(`Invalid --mode "${val}". Expected "expo-go" or "dev-client".`);
      }
      opts.mode = val;
    } else if (arg === "--port") {
      opts.port = Number(argv[++i]);
    } else if (arg === "--initial-wait-ms") {
      opts.initialWaitMs = Number(argv[++i]);
    } else if (arg === "--wait-ms") {
      opts.waitMs = Number(argv[++i]);
    } else if (arg === "--headless") {
      opts.headless = true;
    } else if (arg === "--keep-alive") {
      opts.keepAlive = true;
    } else if (arg === "--dump-ui") {
      opts.dumpUi = true;
    } else if (arg === "--flow") {
      opts.flowPath = path.resolve(mobileRoot, argv[++i] ?? "");
    } else if (arg === "--skip-metro") {
      opts.skipMetro = true;
    } else if (arg === "--out") {
      opts.outRoot = path.resolve(mobileRoot, argv[++i] ?? "");
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outRoot, { recursive: true });

  let metro = null;
  const results = [];

  try {
    if (!opts.skipMetro) {
      const hostType = opts.platforms.includes("ios") ? "lan" : "localhost";
      metro = await ensureMetro({ mobileRoot, mode: opts.mode, hostType, port: opts.port });
    }

    if (opts.platforms.includes("android")) {
      const androidRes = await runAndroidVerification({
        devices: opts.devices,
        routes: opts.routes,
        mode: opts.mode,
        port: opts.port,
        headless: opts.headless,
        keepAlive: opts.keepAlive,
        initialWaitMs: opts.initialWaitMs,
        waitMs: opts.waitMs,
        dumpUi: opts.dumpUi,
        flowPath: opts.flowPath,
        outRoot: opts.outRoot,
      });
      results.push(...androidRes);
    }

    if (opts.platforms.includes("ios")) {
      const iosDevices = opts.devices.filter((d) => d === "phone" || d === "tablet");
      const iosRes = await runIosVerification({
        devices: iosDevices.length > 0 ? iosDevices : ["phone", "tablet"],
        routes: opts.routes,
        mode: opts.mode,
        port: opts.port,
        headless: opts.headless,
        keepAlive: opts.keepAlive,
        initialWaitMs: opts.initialWaitMs,
        waitMs: opts.waitMs,
        flowPath: opts.flowPath,
        outRoot: opts.outRoot,
      });
      results.push(...iosRes);
    }
  } finally {
    if (metro) {
      await metro.stop();
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    mode: opts.mode,
    routes: opts.routes,
    results,
  };

  const reportPath = path.join(opts.outRoot, "report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");

  console.log(`\nVerification report written to: ${reportPath}`);
  for (const r of results) {
    const label = r.device ? `${r.platform}:${r.device}` : r.platform;
    console.log(
      `  - [${r.status}] ${label}${r.reason ? ` (${r.reason})` : ""}${r.error ? ` (${r.error})` : ""}`
    );
    if (r.warnings?.length) {
      for (const w of r.warnings) console.log(`      warning: ${w}`);
    }
  }

  const hasHardError = results.some((r) => r.status === "error");
  process.exit(hasHardError ? 1 : 0);
}

main().catch((err) => {
  console.error("Verification harness failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
