#!/usr/bin/env bash
# Clears what was left behind: folders of var/work older than a day, and finished files older than FORGE_OUTPUT_DAYS (7).
# Only shows them. To delete: infra/cleanup.sh --yes        (the running service does the same by itself; this is for when it is off)
set -euo pipefail
cd "$(dirname "$0")/.."
VAR="$(realpath -m "${FORGE_VAR_DIR:-var}")"; DAYS="${FORGE_OUTPUT_DAYS:-7}"; GO=0
case "${1:-}" in --yes) GO=1 ;; "") ;; *) echo "usage: cleanup.sh [--yes]"; exit 2 ;; esac
[[ "$DAYS" =~ ^[0-9]+$ ]] || { echo "FORGE_OUTPUT_DAYS must be a whole number"; exit 2; }
[ -d "$VAR" ] || { echo "there is no $VAR"; exit 0; }
n=0
each() { # folder, name pattern, age in minutes
  [ -d "$1" ] && [ ! -L "$1" ] || return 0
  while IFS= read -r -d '' d; do
    # something in it was changed later than the folder itself: still in use
    [ -z "$(find "$d" -mmin "-$3" -print -quit 2>/dev/null)" ] || continue
    n=$((n + 1)); echo "$( [ $GO = 1 ] && echo deleted || echo 'would delete' ): ${d#"$VAR"/} ($(du -sh "$d" 2>/dev/null | cut -f1))"
    [ $GO = 1 ] && rm -r --one-file-system -- "$d"
  done < <(find "$1" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex ".*/$2" -mmin "+$3" -print0)
  return 0
}
each "$VAR/work" '(job|up|pre)_[0-9a-f]{24}' 1440
if [ "$DAYS" -gt 0 ]; then each "$VAR/storage/outputs" 'job_[0-9a-f]{24}' $((DAYS * 1440)); fi
[ $n -gt 0 ] || echo "nothing to clear"
[ $GO = 1 ] || [ $n = 0 ] || echo "nothing was deleted; to do it: infra/cleanup.sh --yes"
