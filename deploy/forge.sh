#!/bin/bash
# v388: the motion studio's server (SceneForge) on this VPS, in Docker beside the site: final renders, projects on the account, the phone
# as a camera. Without it the studio at /forge/ works on the customer's own device.
# Usage (as root):  bash /opt/nooi/deploy/forge.sh          → set up / update and start (2D renders)
#                   bash /opt/nooi/deploy/forge.sh --3d     → also Blender (needs ~4 GB more memory and a big first download)
#                   bash /opt/nooi/deploy/forge.sh --status · --off
set -u
APP="${APP:-/opt/nooi}"; ENV="$APP/.env"; DIR="${FORGE_DIR:-/opt/nooi-forge}"; FENV="$DIR/.env"; INFRA="$APP/scene-forge-studio/infra"; PROJ=nooi-forge; URL=http://127.0.0.1:8800
ok() { echo "  ✓ $*"; }; warn() { echo "  ⚠ $*"; }; die() { echo "  ✗ $*"; exit 1; }
[ -f "$ENV" ] || die "$ENV not found — install nooi first (deploy/install.sh)"; [ -f "$INFRA/docker-compose.yml" ] || die "$INFRA not found — update nooi first"
get_env() { grep -E "^$1=" "$2" 2>/dev/null | tail -1 | cut -d= -f2- | sed 's/[[:space:]]*#.*//;s/[[:space:]]*$//'; }
set_env() { local tmp; tmp="$(mktemp)"; grep -vE "^$1=" "$3" > "$tmp" 2>/dev/null; printf '%s=%s\n' "$1" "$2" >> "$tmp"; cat "$tmp" > "$3"; rm -f "$tmp"; }
del_env() { local tmp; tmp="$(mktemp)"; grep -vE "^$1=" "$2" > "$tmp" 2>/dev/null; cat "$tmp" > "$2"; rm -f "$tmp"; }
PORT="$(get_env PORT "$ENV")"; PORT="${PORT:-8080}"; SITE="$(get_env PUBLIC_BASE_URL "$ENV")"
dc() { docker compose -f "$INFRA/docker-compose.yml" --env-file "$FENV" -p "$PROJ" "$@"; }
case "${1:-}" in
  --status) curl -fsS --max-time 5 "$URL/ready" 2>/dev/null || echo "not running"; echo; command -v docker >/dev/null && docker ps --filter "name=$PROJ" --format '{{.Names}}: {{.Status}}'; exit 0;;
  --off) echo "▶ stopping the motion studio's server"; command -v docker >/dev/null && [ -f "$FENV" ] && install -m 600 "$FENV" "$INFRA/.env" && dc --profile blender down && ok "stopped (projects and files stay in the Docker volumes)"
    cp "$ENV" "$ENV.bak.$(date +%s)"; del_env FORGE_API_URL "$ENV"; systemctl restart nooi 2>/dev/null; ok "/forge/ goes on working on the customer's device"; exit 0;;
  ""|--3d) ;; *) die "unknown: $1";;
esac
echo "▶ 1/4 Docker"; command -v docker >/dev/null && docker compose version >/dev/null 2>&1 || die "Docker isn't here yet — run deploy/render.sh once (it installs it)"; ok "$(docker --version | cut -d, -f1)"
MEM="$(awk '/^MemTotal/{print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0)"; [ "$MEM" -ge 3500 ] || die "only ${MEM} MB of memory: the renderer needs 4 GB or more"; if [ "${1:-}" = "--3d" ] && [ "$MEM" -lt 11000 ]; then die "Blender beside the site needs about 12 GB of memory; this server has ${MEM} MB — start without --3d"; fi
echo "▶ 2/4 settings"; mkdir -p "$DIR"; chmod 700 "$DIR"
if [ ! -f "$FENV" ]; then install -m 600 "$INFRA/env.example" "$FENV"; set_env PG_PASSWORD "$(openssl rand -hex 24)" "$FENV"; set_env FORGE_SECRET_KEY "$(openssl rand -hex 32)" "$FENV"; set_env FORGE_PROXY_SECRET "$(openssl rand -hex 32)" "$FENV"; ok "settings made in $FENV (its secrets at random, never shown)"; else ok "settings kept: $FENV"; fi
# (a settings file made before v392 had comments beside its empty values: Docker took them for the values)
sed -E -i 's/^([A-Z0-9_]+=)[[:space:]]*#.*$/\1/; s/^([A-Z0-9_]+=[^[:space:]#]*)[[:space:]]+#.*$/\1/' "$FENV"
case "$SITE" in https://*) set_env FORGE_PUBLIC_URL "${SITE%/}/forge-api" "$FENV"; set_env FORGE_PAGE_URL "${SITE%/}/forge" "$FENV";; *) warn "PUBLIC_BASE_URL isn't https: a phone can't be the camera";; esac
[ -n "$(get_env FORGE_CONCURRENCY "$FENV")" ] || set_env FORGE_CONCURRENCY 1 "$FENV"; [ -n "$(get_env FORGE_MEM "$FENV")" ] || set_env FORGE_MEM "$(( MEM > 8000 ? 6 : MEM > 5500 ? 4 : 3 ))g" "$FENV"
PROF=""; if [ "${1:-}" = "--3d" ] || [ "$(get_env FORGE_3D "$FENV")" = 1 ]; then PROF="--profile blender"; set_env FORGE_3D 1 "$FENV"; set_env FORGE_WORKER 0 "$FENV"; fi
install -m 600 "$FENV" "$INFRA/.env"   # (the compose file reads it beside itself; the site's updates may clear that copy, never $FENV)
echo "▶ 3/4 start (the first build takes several minutes)"
# shellcheck disable=SC2086
dc $PROF up -d --build || die "docker compose failed — run: docker compose -p $PROJ logs --tail 80"
for _ in $(seq 1 90); do curl -fsS --max-time 2 "$URL/health" >/dev/null 2>&1 && break; sleep 2; done; curl -fsS --max-time 3 "$URL/health" >/dev/null 2>&1 && ok "answering on 127.0.0.1:8800" || die "it isn't answering — run: docker compose -p $PROJ logs --tail 80 orchestrator"
echo "▶ 4/4 the site passes /forge-api to it"; cp "$ENV" "$ENV.bak.$(date +%s)"; set_env FORGE_API_URL "$URL" "$ENV"; set_env FORGE_PROXY_SECRET "$(get_env FORGE_PROXY_SECRET "$FENV")" "$ENV"; chmod 600 "$ENV"; systemctl restart nooi && sleep 4
curl -fsS --max-time 8 "http://127.0.0.1:$PORT/forge-api/health" | grep -q '"ok":true' && ok "the motion studio renders on the server: $SITE/forge/" || warn "the site doesn't reach it yet — run: bash $APP/deploy/forge.sh --status"
