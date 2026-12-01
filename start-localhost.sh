#!/usr/bin/env bash
set -euo pipefail

# Starts the Zayto Expo development server for both desktop localhost and mobile devices.

PORT=8081
HOST_MODE="localhost"
HOST_IP=""
CLEAR_CACHE=0
OPEN_WEB=0
FORCE_INSTALL=0

usage() {
  cat <<'EOF'
Usage: ./start-localhost.sh [options]

Options:
  -p, --port <number>       Port for the Metro dev server (default: 8081)
  -m, --host <mode>         Host mode: localhost (default), lan, or tunnel
      --lan                 Shortcut for --host lan
      --tunnel              Shortcut for --host tunnel
      --localhost           Shortcut for --host localhost
      --ip <ipv4>           Explicit LAN IPv4 for REACT_NATIVE_PACKAGER_HOSTNAME
  -w, --web                 Automatically open the desktop web browser
  -c, --clear               Clear the Expo/Metro bundler cache
      --install             Force npm install before starting
  -h, --help                Show this help message
EOF
}

detect_lan_ip() {
  if command -v ip >/dev/null 2>&1; then
    ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i <= NF; i++) if ($i == "src") { print $(i+1); exit }}'
    return
  fi
  if command -v ipconfig >/dev/null 2>&1 && command -v powershell.exe >/dev/null 2>&1; then
    powershell.exe -NoProfile -Command '
      $r = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -AddressFamily IPv4 -ErrorAction SilentlyContinue | Sort-Object RouteMetric, InterfaceMetric | Select-Object -First 1
      if ($r) {
        (Get-NetIPAddress -InterfaceIndex $r.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" } | Select-Object -First 1).IPAddress
      }
    ' 2>/dev/null | tr -d '\r'
    return
  fi
  if command -v hostname >/dev/null 2>&1; then
    hostname -I 2>/dev/null | awk '{print $1}'
    return
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -p|--port)
      if [[ $# -lt 2 ]]; then
        echo "Error: --port requires a value." >&2
        exit 1
      fi
      PORT="$2"
      shift 2
      ;;
    -m|--host)
      if [[ $# -lt 2 ]]; then
        echo "Error: --host requires a value (lan, tunnel, or localhost)." >&2
        exit 1
      fi
      HOST_MODE="$2"
      shift 2
      ;;
    --lan)
      HOST_MODE="lan"
      shift
      ;;
    --tunnel)
      HOST_MODE="tunnel"
      shift
      ;;
    --localhost)
      HOST_MODE="localhost"
      shift
      ;;
    --ip)
      if [[ $# -lt 2 ]]; then
        echo "Error: --ip requires an IPv4 address." >&2
        exit 1
      fi
      HOST_IP="$2"
      shift 2
      ;;
    -w|--web)
      OPEN_WEB=1
      shift
      ;;
    -c|--clear)
      CLEAR_CACHE=1
      shift
      ;;
    --install)
      FORCE_INSTALL=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: Unknown option '$1'." >&2
      usage >&2
      exit 1
      ;;
  esac
done

case "${HOST_MODE}" in
  lan|tunnel|localhost) ;;
  *)
    echo "Error: Invalid --host '${HOST_MODE}'. Expected: lan, tunnel, or localhost." >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="${SCRIPT_DIR}/mobile"

if [[ ! -d "${MOBILE_DIR}" ]]; then
  echo "Error: Mobile directory not found at: ${MOBILE_DIR}" >&2
  exit 1
fi

for tool in node npm npx; do
  if ! command -v "${tool}" >/dev/null 2>&1; then
    echo "Error: Required tool '${tool}' was not found on PATH. Please install Node.js." >&2
    exit 1
  fi
done

cd "${MOBILE_DIR}"

if [[ "${FORCE_INSTALL}" -eq 1 || ! -d "${MOBILE_DIR}/node_modules" ]]; then
  echo "[zayto] Installing npm dependencies in ${MOBILE_DIR}..."
  npm install
fi

EXPO_ARGS=(expo start --port "${PORT}")

case "${HOST_MODE}" in
  lan)
    RESOLVED_IP="${HOST_IP:-$(detect_lan_ip || true)}"
    if [[ -n "${RESOLVED_IP}" ]]; then
      export REACT_NATIVE_PACKAGER_HOSTNAME="${RESOLVED_IP}"
      echo "[zayto] Desktop URL: http://localhost:${PORT}"
      echo "[zayto] Mobile URL (same Wi-Fi/LAN): http://${RESOLVED_IP}:${PORT}"
      echo "[zayto] Expo Go LAN host: ${RESOLVED_IP} (if phone cannot connect, allow port ${PORT} in firewall or use --tunnel)"
    else
      unset REACT_NATIVE_PACKAGER_HOSTNAME || true
      echo "[zayto] Starting in LAN mode (auto-detecting host IP)..."
    fi
    EXPO_ARGS+=(--lan)
    ;;
  tunnel)
    unset REACT_NATIVE_PACKAGER_HOSTNAME || true
    echo "[zayto] Starting in Tunnel mode (works across networks and firewalls)"
    EXPO_ARGS+=(--tunnel)
    ;;
  localhost)
    export REACT_NATIVE_PACKAGER_HOSTNAME="localhost"
    echo "[zayto] Starting in Localhost-only mode: http://localhost:${PORT}"
    EXPO_ARGS+=(--localhost)
    ;;
esac

if [[ "${OPEN_WEB}" -eq 1 ]]; then
  EXPO_ARGS+=(--web)
fi
if [[ "${CLEAR_CACHE}" -eq 1 ]]; then
  EXPO_ARGS+=(--clear)
fi

echo "[zayto] Command: npx ${EXPO_ARGS[*]}"

exec npx "${EXPO_ARGS[@]}"
