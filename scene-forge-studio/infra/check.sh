#!/usr/bin/env bash
# Everything that can be checked here, one line each: ✓ good · ✗ wrong (exit 1) · – not checked, and why.
set -uo pipefail
cd "$(dirname "$0")/.."
bad=0; skipped=0; T="$(mktemp -d)"; trap 'rm -r -- "$T"' EXIT
ok() { echo "✓ $1"; }; no() { echo "✗ $1"; bad=$((bad + 1)); [ -f "${2:-}" ] && tail -n 40 "$2" | sed 's/^/    /'; }; skip() { echo "– $1"; skipped=$((skipped + 1)); }
try() { local name="$1"; shift; if "$@" >"$T/log" 2>&1; then ok "$name"; else no "$name" "$T/log"; fi; }
PNPM=pnpm; command -v pnpm >/dev/null || PNPM="corepack pnpm"
[ -d node_modules ] || try "packages installed" $PNPM install --frozen-lockfile
try "types" $PNPM -r typecheck
if [ "${1:-}" = "--quick" ]; then skip "tests (--quick)"; else
  try "tests" $PNPM -r --workspace-concurrency=1 test
  [ -d /usr/lib/postgresql ] || command -v initdb >/dev/null || [ -n "${TEST_PG_URL:-}" ] || skip "the tests on PostgreSQL: it isn't installed here (or give TEST_PG_URL)"
fi
for f in infra/*.sh; do try "$f reads" bash -n "$f"; done
if docker compose version >/dev/null 2>&1; then
  # (.env isn't needed for this: a stand-in with throw-away values, beside a copy of the file)
  mkdir -p "$T/x/infra" && cp infra/docker-compose.yml "$T/x/infra/" && printf 'PG_PASSWORD=x\nFORGE_API_KEYS=a:%s\n' "$(printf 'x%.0s' {1..40})" >"$T/x/infra/.env"
  try "docker-compose.yml, with every profile" docker compose -f "$T/x/infra/docker-compose.yml" --env-file "$T/x/infra/.env" --profile blender --profile ai --profile llm --profile s3 config -q
  if docker info >/dev/null 2>&1; then [ "${BUILD_IMAGES:-0}" = 1 ] && try "the image is built" docker build -q -f infra/Dockerfile -t scene-forge:check . || skip "building the image (BUILD_IMAGES=1 does it)"; else skip "building the image: Docker isn't running"; fi
else skip "docker-compose.yml: Docker Compose isn't installed"; fi
FF="${FFMPEG_PATH:-ffmpeg}"; FP="${FFPROBE_PATH:-ffprobe}"
if command -v "$FF" >/dev/null && command -v "$FP" >/dev/null; then
  if "$FF" -v error -f lavfi -i testsrc=size=64x36:rate=10 -f lavfi -i sine -t 1 -c:v libx264 -pix_fmt yuv420p -c:a aac "$T/a.mp4" 2>"$T/log" && [ "$("$FP" -v error -count_packets -select_streams v -show_entries stream=nb_read_packets -of csv=p=0 "$T/a.mp4")" = 10 ]; then ok "ffmpeg makes an mp4 of 10 frames"; else no "ffmpeg makes an mp4 of 10 frames" "$T/log"; fi
  ENC="$("$FF" -hide_banner -encoders 2>/dev/null)"; for e in libvpx-vp9 libopus prores_ks aac; do [[ "$ENC" == *" $e "* ]] && ok "ffmpeg has $e" || no "ffmpeg has $e"; done
else no "ffmpeg and ffprobe are installed"; fi
R=workers/blender-headless/render_scene.py; B=()
if [ -n "${BLENDER_PYTHON:-}" ]; then B=("$BLENDER_PYTHON" "$R"); elif [ -n "${BLENDER_BIN:-}" ]; then B=("$BLENDER_BIN" --quiet --background --factory-startup --python-use-system-env --python "$R" --); fi
if [ ${#B[@]} -gt 0 ]; then
  echo '{"schemaVersion":1,"id":"s","fps":10,"durationFrames":1,"resolution":{"width":32,"height":32},"nodes":[{"id":"a","type":"box"}],"camera":{"transform":{"position":[0,0,5]}}}' >"$T/s.json"
  if PYTHONPATH="${BLENDER_PYTHONPATH:-}" "${B[@]}" --scene-json "$T/s.json" --out-dir "$T/b" --samples 1 --device cpu >"$T/log" 2>&1 && [ -s "$T/b/frames/frame_000000.png" ]; then ok "Blender renders a frame"; else no "Blender renders a frame" "$T/log"; fi
else skip "Blender: BLENDER_PYTHON or BLENDER_BIN isn't set"; fi
[ -n "${AI_VFX_URL:-}" ] && { curl -fsS -m 5 "$AI_VFX_URL/health" >"$T/log" 2>&1 && ok "the AI worker answers" || no "the AI worker answers" "$T/log"; } || skip "the AI worker: AI_VFX_URL isn't set"
echo; [ $bad = 0 ] && echo "All good${skipped:+ · $skipped not checked}." || echo "$bad wrong · $skipped not checked."
[ $bad = 0 ]
