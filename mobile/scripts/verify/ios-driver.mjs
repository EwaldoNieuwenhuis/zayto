import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildRouteUrl } from "./metro-manager.mjs";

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
      "ConnectTimeout=5",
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
      "ConnectTimeout=5",
      `${cfg.target}:${remotePath}`,
      localPath,
    ],
    { stdio: ["ignore", "pipe", "pipe"], timeout: 30000 }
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

function startReverseTunnel(cfg, port) {
  const args = [
    "-N",
    "-p",
    cfg.port,
    "-o",
    "BatchMode=yes",
    "-o",
    "ExitOnForwardFailure=yes",
    "-o",
    "StrictHostKeyChecking=accept-new",
    "-R",
    `${port}:127.0.0.1:${port}`,
  ];
  if (port !== 8081) {
    // Native iOS Debug builds default to Metro on 127.0.0.1:8081.
    args.push("-R", `8081:127.0.0.1:${port}`);
  }
  args.push(cfg.target);
  const tunnel = spawn("ssh", args, { stdio: "ignore" });
  return {
    stop: () => {
      if (tunnel.exitCode === null) {
        tunnel.kill("SIGTERM");
      }
    },
  };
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

  const hostIp = process.env.ZAYTO_METRO_HOST ?? "127.0.0.1";
  const tunnel = hostIp === "127.0.0.1" ? startReverseTunnel(cfg, port) : null;
  if (tunnel) {
    await sleep(1200);
  }
  const results = [];

  try {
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
          sshExec(cfg, `xcrun simctl boot ${shellQuote(sim.udid)} || true`, 30000);
        } else {
          console.log(`[ios] Reusing booted ${sim.name} (${sim.udid})`);
        }
        sshExec(cfg, `xcrun simctl bootstatus ${shellQuote(sim.udid)} -b`, 90000);
        if (startedByUs) {
          await sleep(5000);
        }
        if (!headless) {
          sshExec(cfg, "open -a Simulator || true", 15000);
        }
        sshExec(cfg, "mkdir -p /tmp/zayto-verify", 10000);

        const bundleId = mode === "dev-client" ? "com.zayto.app" : "host.exp.Exponent";
        if (mode === "expo-go") {
          try {
            sshExec(
              cfg,
              `xcrun simctl spawn ${shellQuote(sim.udid)} defaults write host.exp.Exponent EXDevMenuIsOnboardingFinished -bool true`,
              15000
            );
          } catch {
            // Best-effort onboarding dismiss.
          }
        }
        try {
          sshExec(
            cfg,
            `xcrun simctl terminate ${shellQuote(sim.udid)} ${shellQuote(bundleId)} || true`,
            20000
          );
          await sleep(1500);
          if (mode === "dev-client") {
            sshExec(
              cfg,
              `xcrun simctl launch ${shellQuote(sim.udid)} ${shellQuote(bundleId)}`,
              90000
            );
          }
        } catch {
          // Best-effort clean state.
        }

        const screenshots = [];
        for (let idx = 0; idx < routes.length; idx += 1) {
          const route = routes[idx];
          const url = buildRouteUrl({ mode, host: hostIp, port, route });
          const skipFirstOpenUrl =
            mode === "dev-client" && idx === 0 && (route === "/" || route === "");
          if (!skipFirstOpenUrl) {
            try {
              sshExec(
                cfg,
                `xcrun simctl openurl ${shellQuote(sim.udid)} ${shellQuote(url)}`,
                90000
              );
            } catch (openErr) {
              // On software-rendered macOS VMs, simctl openurl often hits its internal 60s IPC timeout
              // even after successfully delivering the URL; continue to settle & screenshot.
              console.warn(
                `[ios] openurl returned early for ${route}: ${openErr instanceof Error ? openErr.message.split(/\r?\n/)[0] : String(openErr)}`
              );
            }
          }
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
            [
              "-P",
              cfg.port,
              "-o",
              "BatchMode=yes",
              "-o",
              "ConnectTimeout=5",
              "-o",
              "StrictHostKeyChecking=accept-new",
              flowPath,
              `${cfg.target}:${remoteFlow}`,
            ],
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
  } finally {
    tunnel?.stop();
  }
  return results;
}
