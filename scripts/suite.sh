#!/usr/bin/env bash
# v289: runs the full UI/server suite (the 261 steps of tests/run_all.sh) in parts, with an honest pass/fail per step.
#   bash scripts/suite.sh            every step, one after another
#   bash scripts/suite.sh 3 8        part 3 of 8 (the nightly GitHub workflow runs 8 parts side by side)
#   bash scripts/suite.sh --list     the steps and their numbers
#   STEPS="12 40 41" bash scripts/suite.sh   only those steps
# Why not run_all.sh as it is: there a failing test piped into `tail -1` still "passes" (a pipeline's status is the last
# command's), and `set -e` stops at the first real failure, so one broken step hides every step after it. Here each step
# runs alone with `set -o pipefail`, a time limit (STEP_TIMEOUT, default 15 min), stand-in engines left by the step before
# are cleared, and the result is one line per step + a summary (also written to $GITHUB_STEP_SUMMARY when it is set).
set -u
cd "$(dirname "$0")/.."
export FREE_PERIOD="${FREE_PERIOD:-false}"
mapfile -t ALL < <(grep '^echo "▶' tests/run_all.sh)
N=${#ALL[@]}
if [ "${1:-}" = "--list" ]; then for i in "${!ALL[@]}"; do printf '%3d  %s\n' "$((i + 1))" "$(printf '%s' "${ALL[$i]}" | sed -E 's/^echo "▶ ([^"]*)".*/\1/' | cut -c1-110)"; done; exit 0; fi
PART=${1:-1}; PARTS=${2:-1}; LIMIT=${STEP_TIMEOUT:-900}
pick=()
if [ -n "${STEPS:-}" ]; then for s in $STEPS; do pick+=("$s"); done
else for ((i = 1; i <= N; i++)); do (( (i - 1) % PARTS == PART - 1 )) && pick+=("$i"); done; fi
pass=0; failed=(); t_all=$(date +%s)
report() { printf '%s\n' "$1"; [ -n "${GITHUB_STEP_SUMMARY:-}" ] && printf '%s\n' "$1" >> "$GITHUB_STEP_SUMMARY"; }
report "### Suite part $PART of $PARTS — ${#pick[@]} of $N steps"
for s in "${pick[@]}"; do
  line="${ALL[$((s - 1))]}"; name="$(printf '%s' "$line" | sed -E 's/^echo "▶ ([^"]*)".*/\1/' | cut -c1-100)"
  cmd="$(printf '%s' "$line" | sed -E 's/^echo "[^"]*"[[:space:]]*;[[:space:]]*//')"   # what follows the step's echo
  pkill -f "/tmp/nooi-[^ ]*/mock\.(js|py)" 2>/dev/null; pkill -f "/tmp/nooi-[^ ]*/eng" 2>/dev/null
  t0=$(date +%s)
  out="$(timeout --kill-after=20 "$LIMIT" bash -c "set -o pipefail; $cmd" 2>&1)"; rc=$?
  dt=$(( $(date +%s) - t0 )); last="$(printf '%s' "$out" | tail -2 | tr '\n' ' ' | cut -c1-220)"
  # a step whose own summary says it failed, even if its exit code didn't
  if [ $rc -eq 0 ] && printf '%s' "$out" | grep -qE '(^|[^0-9])[1-9][0-9]* failed|\bFAIL\b|"fails": *\[[^]]|fails \[[^]]|Traceback \(most recent'; then rc=99; fi
  if [ $rc -eq 0 ]; then pass=$((pass + 1)); report "- ✓ $s · $name (${dt}s)"
  else failed+=("$s"); [ $rc -eq 124 ] && last="timed out after ${LIMIT}s · $last"; report "- ✗ **$s · $name** (${dt}s, rc $rc) — \`$last\`"
       printf '%s\n' "$out" | tail -40 > "/tmp/suite-step-$s.log"; fi
done
report ""; report "**${pass}/${#pick[@]} passed** in $(( ($(date +%s) - t_all) / 60 )) min${failed[*]:+ · failed steps: ${failed[*]} (re-run alone: STEPS=\"${failed[*]}\" bash scripts/suite.sh)}"
[ ${#failed[@]} -eq 0 ]
