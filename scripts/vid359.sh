#!/usr/bin/env bash
# v359: a grid video made by the engine (one 3x3 video = nine moving examples) -> the two small files the page plays:
# public/atlas359/<name>.webm (VP9, Chrome/Firefox/Android) and <name>.mp4 (H.264, Safari/iPhone), 1280x720, no sound, ~1 MB each.
# Usage: bash scripts/vid359.sh <engine-video.mp4> <name>     (then add {src:"atlas359/<name>", cols:3, rows:3, keys:[...]} to VID359)
set -euo pipefail
in="$1"; name="$2"; out="public/atlas359/$name"; mkdir -p public/atlas359
ffmpeg -loglevel error -y -i "$in" -an -vf "scale=1280:720:flags=lanczos,fps=25" -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 "$out.webm"
ffmpeg -loglevel error -y -i "$in" -an -vf "scale=1280:720:flags=lanczos,fps=25,format=yuv420p" -c:v libx264 -preset slow -crf 27 -movflags +faststart "$out.mp4"
ls -la "$out.webm" "$out.mp4"
