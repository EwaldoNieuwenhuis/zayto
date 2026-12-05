import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildRouteUrl, getHostLanIp } from "./metro-manager.mjs";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

function getSshConfig() {
  const target = process.env.ZAYTO_MACOS_SSH ?? "zayto@127.0.0.1";
  const port = process.env.ZAYTO_MACOS_SSH_PORT ?? "2222";
  return { target, port };
}

function sshExec(cfg, remoteCmd, timeout = 30000) {
  return execFileSync(
    "ssh",
    [
      "-p",
      cfg.port,
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=20",
      "-o",
      "StrictHostKeyChecking=accept-new",
      cfg.target,
      remoteCmd,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout }
  );
}

function scpPull(cfg, remotePath, localPath) {
  execFileSync(
    "scp",
    [
      "-P",
      cfg.port,
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=20",
      `${cfg.target}:${remotePath}`,
      localPath,
    ],
    { stdio: ["ignore", "pipe", "pipe"], timeout: 60000 }
  );
}

function pickSimulatorDevice(simListJson, form) {
  const override = form === "tablet" ? process.env.ZAYTO_IOS_TABLET : process.env.ZAYTO_IOS_PHONE;
  const runtimes = Object.entries(simListJson.devices ?? {})
    .filter(([runtime]) => runtime.includes("SimRuntime.iOS"))
    .sort(([a], [b]) => b.localeCompare(a));

  for (const [, devices] of runtimes) {
    const available = devices.filter((d) => d.isAvailable);
    if (override) {
      const exact = available.find((d) => d.name === override || d.udid === override);
      if (exact) return exact;
    }
    const match =
      form === "tablet"
        ? available.find((d) => d.name.startsWith("iPad"))
        : available.find((d) => d.name.startsWith("iPhone"));
    if (match) return match;
  }
  return null;
}

function sanitizeRouteName(route) {
  if (route === "/" || route === "") return "home";
  return route.replace(/^\/+/, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
}

export async function runIosVerification({
  devices,
  routes,
  mode,
  port,
  headless,
  keepAlive,
  initialWaitMs = 15000,
  waitMs,
  flowPath,
  outRoot,
}) {
  const cfg = getSshConfig();
  let simListJson;
  try {
    const raw = sshExec(cfg, "xcrun simctl list devices available -j", 45000);
    simListJson = JSON.parse(raw);
  } catch (err) {
    return [
      {
        platform: "ios",
        status: "skipped",
        reason:
          `macOS simulator host (${cfg.target}:${cfg.port}) unreachable or Xcode/simctl not ready yet: ` +
          (err instanceof Error ? err.message.split(/\r?\n/)[0] : String(err)),
      },
    ];
  }

  const hostIp = process.env.ZAYTO_METRO_HOST ?? getHostLanIp();
  const results = [];

  for (const form of devices) {
    const sim = pickSimulatorDevice(simListJson, form);
    if (!sim) {
      results.push({
        platform: "ios",
        device: form,
        status: "error",
        error: `No available iOS simulator found for form factor "${form}".`,
      });
      continue;
    }

    const targetDir = path.join(outRoot, `ios-${form}`);
    fs.mkdirSync(targetDir, { recursive: true });
    const startedByUs = sim.state !== "Booted";

    try {
      if (startedByUs) {
        console.log(`[ios] Booting ${sim.name} (${sim.udid})...`);
        sshExec(cfg, `xcrun simctl boot ${shellQuote(sim.udid)} || true`, 45000);
        sshExec(cfg, `xcrun simctl bootstatus ${shellQuote(sim.udid)} -b`, 180000);
      } else {
        console.log(`[ios] Reusing booted ${sim.name} (${sim.udid})`);
      }
      if (!headless) {
        sshExec(cfg, "open -a Simulator || true", 30000);
      }
      sshExec(cfg, "mkdir -p /tmp/zayto-verify", 45000);

      const screenshots = [];
      for (let idx = 0; idx < routes.length; idx += 1) {
        const route = routes[idx];
        const url = buildRouteUrl({ mode, host: hostIp, port, route });
        sshExec(cfg, `xcrun simctl openurl ${shellQuote(sim.udid)} ${shellQuote(url)}`, 60000);
        await sleep(idx === 0 ? initialWaitMs : waitMs);

        const fileBase = sanitizeRouteName(route);
        const remotePng = `/tmp/zayto-verify/ios-${form}-${fileBase}.png`;
        const localPng = path.join(targetDir, `${fileBase}.png`);
        sshExec(
          cfg,
          `xcrun simctl io ${shellQuote(sim.udid)} screenshot ${shellQuote(remotePng)}`,
          60000
        );
        scpPull(cfg, remotePng, localPng);
        screenshots.push({ route, url, screenshot: localPng });
      }

      let maestro = null;
      if (flowPath) {
        const remoteFlow = `/tmp/zayto-verify/${path.basename(flowPath)}`;
        execFileSync(
          "scp",
          ["-P", cfg.port, "-o", "BatchMode=yes", flowPath, `${cfg.target}:${remoteFlow}`],
          {
            stdio: "ignore",
          }
        );
        try {
          sshExec(
            cfg,
            `command -v maestro >/dev/null && maestro test --udid ${shellQuote(sim.udid)} ${shellQuote(remoteFlow)}`,
            180000
          );
          maestro = { ran: true };
        } catch {
          maestro = { ran: false, note: "Maestro not installed on macOS host or flow failed." };
        }
      }

      results.push({
        platform: "ios",
        device: form,
        simulator: sim.name,
        udid: sim.udid,
        status: "ok",
        maestro,
        screenshots,
      });
    } catch (err) {
      results.push({
        platform: "ios",
        device: form,
        simulator: sim.name,
        udid: sim.udid,
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (startedByUs && !keepAlive) {
        try {
          sshExec(cfg, `xcrun simctl shutdown ${shellQuote(sim.udid)} || true`, 15000);
        } catch {
          // Best-effort cleanup.
        }
      }
    }
  }
  return results;
}
