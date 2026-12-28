#!/usr/bin/env bash
# Runs the studio on this computer without Docker: SQLite, files in var/, only for this computer unless infra/.env says otherwise.
set -euo pipefail
cd "$(dirname "$0")/.."
say() { printf '%s\n' "$*"; }
command -v node >/dev/null || { say "Node.js 22.13 or newer is needed."; exit 1; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' || { say "Node.js 22.13 or newer is needed (this is $(node -v))."; exit 1; }
PNPM=pnpm; command -v pnpm >/dev/null || PNPM="corepack pnpm"
for f in "${FFMPEG_PATH:-ffmpeg}" "${FFPROBE_PATH:-ffprobe}"; do command -v "$f" >/dev/null || say "! $f isn't here: exports and media uploads won't work until FFmpeg is installed."; done
[ -d node_modules ] || $PNPM install --frozen-lockfile
[ -f apps/web-studio/package.json ] && [ ! -f apps/web-studio/dist/index.html ] && $PNPM --filter "./apps/web-studio" build
# the settings of infra/.env (or FORGE_ENV_FILE) — read as data, never run as a script; what is already exported wins
E="${FORGE_ENV_FILE:-infra/.env}"; if [ -f "$E" ]; then while IFS= read -r l || [ -n "$l" ]; do l="${l%$'\r'}"; [[ "$l" =~ ^([A-Z][A-Z0-9_]*)=(.*)$ ]] || continue; k="${BASH_REMATCH[1]}"; v="${BASH_REMATCH[2]}"; v="${v%%[[:space:]]#*}"; [[ "$v" == \#* ]] && v=""; v="${v%"${v##*[![:space:]]}"}"; v="${v#"${v%%[![:space:]]*}"}"; v="${v%\"}"; v="${v#\"}"; [ -n "$v" ] && [ -z "${!k:-}" ] && export "$k=$v"; done < "$E"; fi
export FORGE_VAR_DIR="${FORGE_VAR_DIR:-$PWD/var}"
cd services/orchestrator && exec ./node_modules/.bin/tsx src/main.ts
