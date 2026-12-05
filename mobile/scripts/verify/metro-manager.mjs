import { spawn } from "node:child_process";

const DEFAULT_PORT = 8081;

/**
 * Builds an Expo Go (`exp://`) or native dev-client (`zayto://`) URL for a route.
 */
export function buildRouteUrl({ mode, host, port = DEFAULT_PORT, route = "/" }) {
  const normalized = route.startsWith("/") ? route : `/${route}`;
  if (mode === "dev-client") {
    const trimmed = normalized.replace(/^\/+/, "");
    return `zayto://${trimmed}`;
  }
  if (normalized === "/") {
    return `exp://${host}:${port}`;
  }
  return `exp://${host}:${port}/--${normalized}`;
}

export async function isMetroRunning(port = DEFAULT_PORT) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`http://127.0.0.1:${port}/status`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const text = await res.text();
    return text.includes("packager-status:running");
  } catch {
    return false;
  }
}

/**
 * Ensures an Expo/Metro server is running on the requested port.
 * Returns a handle whose `stop()` only shuts down a process started by this call.
 */
export async function ensureMetro({
  mobileRoot,
  mode = "expo-go",
  port = DEFAULT_PORT,
  timeoutMs = 45000,
}) {
  if (await isMetroRunning(port)) {
    console.log(`[metro] Reusing running Metro server on port ${port}`);
    return { startedByUs: false, port, stop: async () => {} };
  }

  const args = ["expo", "start", "--localhost", "--port", String(port)];
  if (mode === "dev-client") {
    args.push("--dev-client");
  }

  console.log(`[metro] Starting Metro (${mode}) on port ${port}...`);
  const child = spawn("npx", args, {
    cwd: mobileRoot,
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CI: "1", BROWSER: "none" },
  });

  let recentLogs = "";
  const appendLog = (chunk) => {
    recentLogs = (recentLogs + chunk.toString()).slice(-2000);
  };
  child.stdout?.on("data", appendLog);
  child.stderr?.on("data", appendLog);

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Metro exited early (code ${child.exitCode}):\n${recentLogs}`);
    }
    if (await isMetroRunning(port)) {
      console.log(`[metro] Ready on port ${port}`);
      return {
        startedByUs: true,
        port,
        stop: async () => {
          if (child.exitCode === null) {
            child.kill("SIGTERM");
          }
        },
      };
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  child.kill("SIGTERM");
  throw new Error(`Timed out waiting for Metro on port ${port}:\n${recentLogs}`);
}
