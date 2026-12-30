#!/usr/bin/env bash
# Update the site from the server itself, for the days GitHub's machines can't reach it (the Deploy workflow then fails at "Connect"
# although the site works). It takes the published version (main), and installs it the way the workflow does: a backup first, data,
# media and .env kept, and the old version put back by itself if the new one doesn't answer.
# hPanel → VPS → Browser terminal, one line:
#   curl -fsSL https://raw.githubusercontent.com/Bonasib/nooi.ai/main/deploy/pull.sh | bash
set -euo pipefail
REPO="${REPO:-https://github.com/Bonasib/nooi.ai}"; REF="${REF:-main}"; APP="${APP:-/opt/nooi}"
[ "$(id -u)" = 0 ] || { echo "Run it as root (hPanel's Browser terminal is root)."; exit 1; }
[ -f "$APP/server.js" ] || { echo "nooi isn't installed in $APP"; exit 1; }
[ "$(df -Pm "$APP" | awk 'NR==2{print $4}')" -ge 1500 ] || { [ -f "$APP/deploy/space.sh" ] && bash "$APP/deploy/space.sh" --free </dev/null || true; }
for t in git unzip; do command -v $t >/dev/null || { apt-get update -qq </dev/null; apt-get install -y -qq git unzip </dev/null >/dev/null; break; }; done
W="$(mktemp -d /tmp/nooi-pull.XXXXXX)"; trap 'rm -rf "$W"' EXIT
echo "Taking the published version…"; git clone -q --depth 1 --branch "$REF" "$REPO" "$W/nooi-server" </dev/null
V="$(git -C "$W/nooi-server" log -1 --format='%h · %s')"; echo "→ $V"
node --check "$W/nooi-server/server.js"
git -C "$W/nooi-server" archive --format=zip --prefix=nooi-server/ -o "$W/nooi-server.zip" HEAD   # (the same package the workflow sends)
cp "$W/nooi-server/deploy/update.sh" "$W/update.sh"; rm -rf "$W/nooi-server"
bash "$W/update.sh" "$W/nooi-server.zip" </dev/null
echo "Live: $V"
