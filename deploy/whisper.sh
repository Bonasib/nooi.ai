#!/usr/bin/env bash
# Speech to text on this server (free, no engine credits, nothing leaves the server): captions word by word, transcripts, "hear what
# is said" and translation of videos work without an ElevenLabs or OpenAI key (deploy/whisper-server.py, sherpa-onnx, Apache-2.0).
#
#   bash /opt/nooi/deploy/whisper.sh            # install or update (≈ 1.4 GB on the disk; memory only while it listens)
#   bash /opt/nooi/deploy/whisper.sh --small    # the smaller model (less memory, more mistakes in Arabic)
#   bash /opt/nooi/deploy/whisper.sh --remove   # stop and remove it
#   … --auto    # what an update runs once by itself: installs only when the server has the memory and the room
#
# Models: OpenAI Whisper large-v3-turbo / small (MIT), Meta omnilingual-asr 300M CTC (Apache-2.0), Silero VAD (MIT) — from
# sherpa-onnx's releases on GitHub.
set -euo pipefail
APP=${APP:-/opt/nooi}; DIR=${WHISPER_DIR:-/opt/nooi-whisper}; ENVF="$APP/.env"; PORT=5320
REL=https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models
ALIGN=sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12
say(){ printf '\n▶ %s\n' "$*"; }
set_env(){ touch "$ENVF"; if grep -q "^$1=" "$ENVF"; then sed -i "s|^$1=.*|$1=$2|" "$ENVF"; else echo "$1=$2" >> "$ENVF"; fi; }
[ "$(id -u)" = 0 ] || { echo "Run as root (sudo bash $0)"; exit 1; }
if [ "${1:-}" = "--remove" ]; then
  systemctl disable --now nooi-whisper 2>/dev/null || true; rm -f /etc/systemd/system/nooi-whisper.service; systemctl daemon-reload
  sed -i '/^WHISPER_URL=/d' "$ENVF" 2>/dev/null || true; rm -rf "$DIR"; mkdir -p "$DIR"; touch "$DIR/off"; systemctl restart nooi 2>/dev/null || true; echo "✓ Speech to text removed"; exit 0; fi
RAM=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo); FREE=$(df -Pm "$(dirname "$DIR")" | awk 'NR==2{print $4}')
if [ "${1:-}" = "--auto" ]; then
  [ -f "$DIR/off" ] && exit 0                                             # removed by hand: an update doesn't bring it back
  [ "$RAM" -ge 3500 ] && [ "$FREE" -ge 6000 ] || { echo "Not enough memory ($RAM MB) or room ($FREE MB) for speech to text"; exit 0; }
fi
rm -f "$DIR/off"; mkdir -p "$DIR"; exec 9>"$DIR/.lock"; flock -n 9 || { echo "Already being installed"; exit 0; }
SIZE=turbo; { [ "$RAM" -lt 6500 ] || [ "${1:-}" = "--small" ]; } && SIZE=small

say "1/4 The program"
command -v python3 >/dev/null && python3 -c 'import ensurepip' 2>/dev/null || { apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 python3-venv >/dev/null; }
command -v bzip2 >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq bzip2 >/dev/null
[ -x "$DIR/venv/bin/python" ] || python3 -m venv "$DIR/venv"
"$DIR/venv/bin/pip" install -q --disable-pip-version-check "sherpa-onnx==2.0.4" numpy

say "2/4 The models ($SIZE)"
grab(){ local t; t=$(mktemp -d "$DIR/.dl.XXXXXX"); curl -fsSL --retry 5 --retry-delay 5 -C - "$REL/$1.tar.bz2" -o "$t/m.tbz"; tar -xjf "$t/m.tbz" -C "$t"; rm -f "$t/m.tbz"; echo "$t"; }
if [ "$(cat "$DIR/whisper/name" 2>/dev/null)" != "$SIZE" ]; then
  T=$(grab "sherpa-onnx-whisper-$SIZE"); S="$T/sherpa-onnx-whisper-$SIZE"; mkdir "$T/ok"
  mv "$S/$SIZE-encoder.int8.onnx" "$T/ok/encoder.onnx"; mv "$S/$SIZE-decoder.int8.onnx" "$T/ok/decoder.onnx"; mv "$S/$SIZE-tokens.txt" "$T/ok/tokens.txt"; echo "$SIZE" > "$T/ok/name"
  rm -rf "$DIR/whisper"; mv "$T/ok" "$DIR/whisper"; rm -rf "$T"; fi
if [ ! -s "$DIR/align/model.int8.onnx" ]; then T=$(grab "$ALIGN"); mkdir -p "$DIR/align"; mv "$T/$ALIGN/tokens.txt" "$T/$ALIGN/LICENSE" "$DIR/align/"; mv "$T/$ALIGN/model.int8.onnx" "$DIR/align/"; rm -rf "$T"; fi
[ -s "$DIR/silero_vad.onnx" ] || { curl -fsSL --retry 5 "$REL/silero_vad.onnx" -o "$DIR/.vad" && mv "$DIR/.vad" "$DIR/silero_vad.onnx"; }
rm -rf "$DIR"/.dl.*; echo "  ✓ $(du -sh "$DIR" | cut -f1) in $DIR"

say "3/4 The service (this server only: 127.0.0.1)"
cat > /etc/systemd/system/nooi-whisper.service <<UNIT
[Unit]
Description=nooi speech to text
After=network.target
[Service]
ExecStart=$DIR/venv/bin/python $APP/deploy/whisper-server.py $DIR $PORT
Restart=always
RestartSec=5
DynamicUser=yes
PrivateTmp=yes
Nice=10
CPUWeight=40
MemoryMax=$([ "$SIZE" = turbo ] && echo 3800M || echo 2600M)
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable nooi-whisper >/dev/null 2>&1; systemctl restart nooi-whisper

say "4/4 Tell nooi"
ok=""; for i in $(seq 1 20); do sleep 1; curl -fsS --max-time 3 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && { ok=1; break; }; done
[ -n "$ok" ] || { echo "  ⚠ It isn't answering — check: journalctl -u nooi-whisper -n 50"; exit 1; }
if [ "$(grep -s '^WHISPER_URL=' "$ENVF" | cut -d= -f2-)" != "http://127.0.0.1:$PORT" ]; then set_env WHISPER_URL "http://127.0.0.1:$PORT"; systemctl restart nooi 2>/dev/null || true; fi
echo "Done — speech to text ($SIZE) is on. Remove with: bash $0 --remove"
