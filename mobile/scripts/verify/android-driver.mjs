import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildRouteUrl } from "./metro-manager.mjs";

export const ANDROID_DEVICE_MAP = {
  phone: "zayto_pixel_9",
  "small-phone": "zayto_small_phone",
  "large-phone": "zayto_pixel_9_pro_xl",
  tablet: "zayto_pixel_tablet",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function resolveAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Android", "Sdk") : null,
    process.env.HOME ? path.join(process.env.HOME, "Android", "Sdk") : null,
  ].filter(Boolean);

  for (const dir of candidates) {
    const ext = process.platform === "win32" ? ".exe" : "";
    const adb = path.join(dir, "platform-tools", `adb${ext}`);
    const emulator = path.join(dir, "emulator", `emulator${ext}`);
    if (fs.existsSync(adb) && fs.existsSync(emulator)) {
      return { sdkRoot: dir, adb, emulator };
    }
  }
  return null;
}

function runAdb(adb, args, options = {}) {
  return execFileSync(adb, args, {
    encoding: options.binary ? undefined : "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: options.timeout ?? 15000,
    maxBuffer: 50 * 1024 * 1024,
  });
}

function listRunningEmulators(adb) {
  const out = runAdb(adb, ["devices"]);
  const serials = [];
  for (const line of out.split(/\r?\n/)) {
    const match = /^(emulator-\d+)\s+device$/.exec(line.trim());
    if (match) serials.push(match[1]);
  }
  return serials;
}

function getAvdNameForSerial(adb, serial) {
  try {
    const out = runAdb(adb, ["-s", serial, "emu", "avd", "name"]);
    return out.split(/\r?\n/)[0]?.trim() ?? "";
  } catch {
    return "";
  }
}

function findRunningSerialForAvd(adb, avdName) {
  for (const serial of listRunningEmulators(adb)) {
    if (getAvdNameForSerial(adb, serial) === avdName) {
      return serial;
    }
  }
  return null;
}

async function bootOrReuseAvd(sdk, avdName, { headless = true, timeoutMs = 120000 }) {
  runAdb(sdk.adb, ["start-server"]);
  const existing = findRunningSerialForAvd(sdk.adb, avdName);
  if (existing) {
    console.log(`[android] Reusing running AVD ${avdName} (${existing})`);
    return { serial: existing, startedByUs: false, child: null };
  }

  const before = new Set(listRunningEmulators(sdk.adb));
  const args = ["-avd", avdName, "-no-audio", "-no-boot-anim"];
  if (headless) args.push("-no-window", "-gpu", "swiftshader_indirect");

  console.log(`[android] Booting AVD ${avdName}${headless ? " (headless)" : ""}...`);
  const child = spawn(sdk.emulator, args, {
    detached: false,
    stdio: "ignore",
    env: { ...process.env, ANDROID_HOME: sdk.sdkRoot, ANDROID_SDK_ROOT: sdk.sdkRoot },
  });

  const deadline = Date.now() + timeoutMs;
  let serial = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Android emulator for ${avdName} exited early (code ${child.exitCode})`);
    }
    if (!serial) {
      const current = listRunningEmulators(sdk.adb);
      serial =
        current.find((s) => !before.has(s) && getAvdNameForSerial(sdk.adb, s) === avdName) ??
        current.find((s) => !before.has(s)) ??
        null;
    }
    if (serial) {
      try {
        const booted = runAdb(sdk.adb, [
          "-s",
          serial,
          "shell",
          "getprop",
          "sys.boot_completed",
        ]).trim();
        if (booted === "1") {
          console.log(`[android] ${avdName} booted on ${serial}`);
          return { serial, startedByUs: true, child };
        }
      } catch {
        // Device still coming online.
      }
    }
    await sleep(2000);
  }

  child.kill("SIGTERM");
  throw new Error(`Timed out waiting for Android AVD ${avdName} to boot`);
}

function isPackageInstalled(adb, serial, pkgName) {
  try {
    const out = runAdb(adb, ["-s", serial, "shell", "pm", "list", "packages", pkgName]);
    return out.includes(`package:${pkgName}`);
  } catch {
    return false;
  }
}

function findButtonCenterInXml(xml, labels) {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`text="${escaped}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`);
    const match = re.exec(xml);
    if (match) {
      const cx = Math.round((Number(match[1]) + Number(match[3])) / 2);
      const cy = Math.round((Number(match[2]) + Number(match[4])) / 2);
      return { label, cx, cy };
    }
  }
  return null;
}

async function dismissTransientOverlays(adb, serial) {
  let dismissedAny = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      runAdb(adb, [
        "-s",
        serial,
        "shell",
        "uiautomator",
        "dump",
        "/sdcard/zayto_overlay_check.xml",
      ]);
      const xml = runAdb(adb, ["-s", serial, "shell", "cat", "/sdcard/zayto_overlay_check.xml"]);
      const button = findButtonCenterInXml(xml, ["Got it", "Continue"]);
      if (button) {
        runAdb(adb, ["-s", serial, "shell", "input", "tap", String(button.cx), String(button.cy)]);
        dismissedAny = true;
        await sleep(800);
        continue;
      }
      if (
        xml.includes("Open React Native dev menu") ||
        xml.includes("Toggle performance monitor")
      ) {
        runAdb(adb, ["-s", serial, "shell", "input", "keyevent", "KEYCODE_BACK"]);
        dismissedAny = true;
        await sleep(800);
        continue;
      }
      break;
    } catch {
      break;
    }
  }
  return dismissedAny;
}

function sanitizeRouteName(route) {
  if (route === "/" || route === "") return "home";
  return route.replace(/^\/+/, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
}

function tryRunMaestro(serial, flowPath, outDir) {
  try {
    execFileSync("maestro", ["--version"], {
      stdio: "ignore",
      shell: process.platform === "win32",
    });
  } catch {
    return { ran: false, note: "Maestro CLI not installed on PATH; skipped YAML flow." };
  }
  execFileSync("maestro", ["test", "--device", serial, flowPath], {
    cwd: outDir,
    stdio: "inherit",
    shell: process.platform === "win32",
    timeout: 180000,
  });
  return { ran: true };
}

export async function runAndroidVerification({
  devices,
  routes,
  mode,
  port,
  headless,
  keepAlive,
  initialWaitMs = 15000,
  waitMs,
  dumpUi,
  flowPath,
  outRoot,
}) {
  const sdk = resolveAndroidSdk();
  if (!sdk) {
    return [
      {
        platform: "android",
        status: "skipped",
        reason: "Android SDK not found (set ANDROID_HOME).",
      },
    ];
  }

  const results = [];
  for (const form of devices) {
    const avdName = ANDROID_DEVICE_MAP[form] ?? form;
    const targetDir = path.join(outRoot, `android-${form}`);
    fs.mkdirSync(targetDir, { recursive: true });

    let handle = null;
    try {
      handle = await bootOrReuseAvd(sdk, avdName, { headless });
      const { serial } = handle;

      try {
        runAdb(sdk.adb, ["-s", serial, "shell", "input", "keyevent", "KEYCODE_WAKEUP"]);
        runAdb(sdk.adb, ["-s", serial, "shell", "wm", "dismiss-keyguard"]);
      } catch {
        // Best-effort wake/unlock.
      }
      if (handle.startedByUs) {
        await sleep(3000);
      }

      runAdb(sdk.adb, ["-s", serial, "reverse", `tcp:${port}`, `tcp:${port}`]);
      runAdb(sdk.adb, ["-s", serial, "logcat", "-c"]);

      const expectedPkg = mode === "dev-client" ? "com.zayto.app" : "host.exp.exponent";
      const pkgInstalled = isPackageInstalled(sdk.adb, serial, expectedPkg);
      const warnings = [];
      if (!pkgInstalled) {
        warnings.push(
          `Package ${expectedPkg} is not installed on ${avdName}. ` +
            (mode === "expo-go"
              ? "Run 'npx expo start --android' once with the emulator open to install Expo Go."
              : "Run 'npm run android' once to install the Zayto dev-client build.")
        );
      }

      const screenshots = [];
      for (let idx = 0; idx < routes.length; idx += 1) {
        const route = routes[idx];
        const url = buildRouteUrl({ mode, host: "127.0.0.1", port, route });
        if (pkgInstalled) {
          runAdb(sdk.adb, [
            "-s",
            serial,
            "shell",
            "am",
            "start",
            "-a",
            "android.intent.action.VIEW",
            "-d",
            url,
          ]);
          await sleep(idx === 0 ? initialWaitMs : waitMs);
          if (await dismissTransientOverlays(sdk.adb, serial)) {
            await sleep(600);
          }
        }
        const fileBase = sanitizeRouteName(route);
        const pngPath = path.join(targetDir, `${fileBase}.png`);
        const pngBuffer = runAdb(sdk.adb, ["-s", serial, "exec-out", "screencap", "-p"], {
          binary: true,
        });
        fs.writeFileSync(pngPath, pngBuffer);
        screenshots.push({ route, url, screenshot: pngPath });

        if (dumpUi) {
          try {
            runAdb(sdk.adb, ["-s", serial, "shell", "uiautomator", "dump", "/sdcard/zayto_ui.xml"]);
            const xml = runAdb(sdk.adb, ["-s", serial, "shell", "cat", "/sdcard/zayto_ui.xml"]);
            fs.writeFileSync(path.join(targetDir, `${fileBase}.ui.xml`), xml, "utf8");
          } catch {
            warnings.push(`UI XML dump failed on route ${route}`);
          }
        }
      }

      let maestro = null;
      if (flowPath && pkgInstalled) {
        maestro = tryRunMaestro(serial, flowPath, targetDir);
      }

      const logcat = runAdb(sdk.adb, [
        "-s",
        serial,
        "logcat",
        "-d",
        "ReactNativeJS:E",
        "AndroidRuntime:E",
        "*:S",
      ]);
      if (logcat.trim().length > 0) {
        fs.writeFileSync(path.join(targetDir, "errors.log"), logcat, "utf8");
      }

      results.push({
        platform: "android",
        device: form,
        avd: avdName,
        serial,
        status: pkgInstalled ? "ok" : "needs_app_install",
        warnings,
        maestro,
        screenshots,
      });
    } catch (err) {
      results.push({
        platform: "android",
        device: form,
        avd: avdName,
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (handle?.startedByUs && !keepAlive) {
        try {
          runAdb(sdk.adb, ["-s", handle.serial, "emu", "kill"]);
        } catch {
          handle.child?.kill("SIGTERM");
        }
      }
    }
  }
  return results;
}
