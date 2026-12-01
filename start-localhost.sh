#!/usr/bin/env bash
set -euo pipefail

# Starts the Zayto Expo development server on localhost.

PORT=8081
CLEAR_CACHE=0
OPEN_WEB=1
FORCE_INSTALL=0

usage() {
  cat <<'EOF'
Usage: ./start-localhost.sh [options]

Options:
  -p, --port <number>   Port for the Metro dev server (default: 8081)
  -c, --clear           Clear the Expo/Metro bundler cache
      --no-web          Do not automatically open the web browser
      --install         Force npm install before starting
  -h, --help            Show this help message
EOF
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
    -c|--clear)
      CLEAR_CACHE=1
      shift
      ;;
    --no-web)
      OPEN_WEB=0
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

export REACT_NATIVE_PACKAGER_HOSTNAME="localhost"

EXPO_ARGS=(expo start --localhost --port "${PORT}")
if [[ "${OPEN_WEB}" -eq 1 ]]; then
  EXPO_ARGS+=(--web)
fi
if [[ "${CLEAR_CACHE}" -eq 1 ]]; then
  EXPO_ARGS+=(--clear)
fi

echo "[zayto] Starting Expo dev server on http://localhost:${PORT}"
echo "[zayto] Command: npx ${EXPO_ARGS[*]}"

exec npx "${EXPO_ARGS[@]}"
