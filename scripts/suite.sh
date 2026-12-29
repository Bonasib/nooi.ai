#!/usr/bin/env bash
# v289: runs the full UI/server suite (the 261 steps of tests/run_all.sh) in parts, with an honest pass/fail per step.
#   bash scripts/suite.sh            every step, one after another
#   bash scripts/suite.sh 3 8        part 3 of 8 (the nightly GitHub workflow runs 8 parts side by side)
#   bash scripts/suite.sh --list     the steps and their numbers
#   STEPS="12 40 41" bash scripts/suite.sh   only those steps
# tests/quarantine.txt lists steps known to fail (with why): they still run and are reported, but don't fail the run — so a
# NEW failure stands out. A quarantined step that passes is reported so it can come off the list. A failed step is run once
# more (STEP_RETRY=1) before it counts: one that passes the second time is marked flaky.
# Why not run_all.sh as it is: there a failing test piped into `tail -1` still "passes" (a pipeline's status is the last
# command's), and `set -e` stops at the first real failure, so one broken step hides every step after it. Here each step
# runs alone with `set -o pipefail`, a time limit (STEP_TIMEOUT, default 15 min), stand-in engines left by the step before
# are cleared, and the result is one line per step + a summary (also written to $GITHUB_STEP_SUMMARY when it is set).
set -u
cd "$(dirname "$0")/.."
unset ONLY   # (v378) an empty ONLY made tests that take it run nothing and pass
export TZ=UTC   # (an Arab time zone opens the site in Arabic — 5 tests that read English words failed only on such machines)
export FREE_PERIOD="${FREE_PERIOD:-false}"
mapfile -t ALL < <(grep '^echo "▶' tests/run_all.sh)
N=${#ALL[@]}
if [ "${1:-}" = "--list" ]; then for i in "${!ALL[@]}"; do printf '%3d  %s\n' "$((i + 1))" "$(printf '%s' "${ALL[$i]}" | sed -E 's/^echo "▶ ([^"]*)".*/\1/' | cut -c1-110)"; done; exit 0; fi
PART=${1:-1}; PARTS=${2:-1}; LIMIT=${STEP_TIMEOUT:-900}
pick=()
if [ -n "${STEPS:-}" ]; then for s in $STEPS; do pick+=("$s"); done
else for ((i = 1; i <= N; i++)); do (( (i - 1) % PARTS == PART - 1 )) && pick+=("$i"); done; fi
pass=0; failed=(); known=(); flaky=(); healed=(); t_all=$(date +%s); RETRY=${STEP_RETRY:-1}
FAILTSV="$(mktemp)"   # (v291: the failed steps' names and last lines, for SUITE_JSON)
mapfile -t QUAR < <(grep -vE '^\s*(#|$)' tests/quarantine.txt 2>/dev/null)
quar() { local q; for q in "${QUAR[@]}"; do [[ "$1" == *"${q%% | *}"* ]] && { printf '%s' "${q#* | }"; return 0; }; done; return 1; }
run1() { out="$(timeout --kill-after=20 "$LIMIT" bash -c "set -o pipefail; $cmd" 2>&1)"; rc=$?
  if [ $rc -eq 0 ] && printf '%s' "$out" | grep -qE '(^|[^0-9])[1-9][0-9]* failed|\bFAIL\b|"fails": *\[[^]]|fails \[[^]]|Traceback \(most recent'; then rc=99; fi; }
report() { printf '%s\n' "$1"; [ -n "${GITHUB_STEP_SUMMARY:-}" ] && printf '%s\n' "$1" >> "$GITHUB_STEP_SUMMARY"; }
report "### Suite part $PART of $PARTS — ${#pick[@]} of $N steps"
for s in "${pick[@]}"; do
  line="${ALL[$((s - 1))]}"; name="$(printf '%s' "$line" | sed -E 's/^echo "▶ ([^"]*)".*/\1/' | cut -c1-100)"
  cmd="$(printf '%s' "$line" | sed -E 's/^echo "[^"]*"[[:space:]]*;[[:space:]]*//')"   # what follows the step's echo
  # (`| head -N` closes the pipe early: with pipefail the test then "fails" on a broken pipe — sed reads to the end instead)
  cmd="$(printf '%s' "$cmd" | sed -E 's/\|[[:space:]]*head -([0-9]+)/| sed -n "1,\1p"/g')"
  pkill -f "/tmp/nooi-[^ ]*/mock\.(js|py)" 2>/dev/null; pkill -f "/tmp/nooi-[^ ]*/eng" 2>/dev/null
  t0=$(date +%s)
  run1; second=""
  if [ $rc -ne 0 ] && [ "$RETRY" -gt 0 ]; then pkill -f "/tmp/nooi-[^ ]*/mock\.(js|py)" 2>/dev/null; first="$out"; run1; [ $rc -eq 0 ] && second=1 || out="$first"$'\n'"$out"; fi
  dt=$(( $(date +%s) - t0 )); last="$(printf '%s' "$out" | tail -2 | tr '\n' ' ' | cut -c1-220)"
  why="$(quar "$name" || true)"
  if [ $rc -eq 0 ] && [ -n "$why" ]; then pass=$((pass + 1)); healed+=("$s"); report "- ✓ $s · $name (${dt}s) — **passes now: take it off tests/quarantine.txt**"
  elif [ $rc -eq 0 ] && [ -n "$second" ]; then pass=$((pass + 1)); flaky+=("$s"); report "- ✓ $s · $name (${dt}s) — flaky: passed on the second try"
  elif [ $rc -eq 0 ]; then pass=$((pass + 1)); report "- ✓ $s · $name (${dt}s)"
  elif [ -n "$why" ]; then known+=("$s"); report "- ◐ $s · $name (${dt}s) — known: $why"
       # (a known failure's own words too: "fails only on GitHub" can't be looked into without them)
       [ -n "${GITHUB_ACTIONS:-}" ] && { echo "::group::step $s (known) — last lines"; printf '%s\n' "$out" | tail -15 | cut -c1-900; echo "::endgroup::"; }
  else failed+=("$s"); [ $rc -eq 124 ] && last="timed out after ${LIMIT}s · $last"; report "- ✗ **$s · $name** (${dt}s, rc $rc) — \`$last\`"
       printf '%s\t%s\t%s\n' "$s" "$name" "$last" >> "$FAILTSV"
       printf '%s\n' "$out" | tail -40 > "/tmp/suite-step-$s.log"
       # on GitHub the step's last lines go in the log itself, folded (the artifact store isn't always reachable)
       [ -n "${GITHUB_ACTIONS:-}" ] && { echo "::group::step $s — last lines"; printf '%s\n' "$out" | grep -E '^ *(FAIL|✗)' | head -20 | cut -c1-700; printf '%s\n' "$out" | tail -40 | cut -c1-400; echo "::endgroup::"; }; fi
done
report ""; report "**${pass}/${#pick[@]} passed** in $(( ($(date +%s) - t_all) / 60 )) min${known[*]:+ · known (quarantined): ${known[*]}}${flaky[*]:+ · flaky: ${flaky[*]}}${healed[*]:+ · healed: ${healed[*]}}${failed[*]:+ · **new failures: ${failed[*]}** (re-run alone: STEPS=\"${failed[*]}\" bash scripts/suite.sh)}"
# v291: the result as JSON for Admin → Monitor (the Full suite workflow sends it to the site)
if [ -n "${SUITE_JSON:-}" ]; then
  PASS="$pass" TOTAL="${#pick[@]}" KNOWN="${known[*]}" FLAKY="${flaky[*]}" HEALED="${healed[*]}" TSV="$FAILTSV" node -e '
    const fs=require("fs"),n=(v)=>String(v||"").split(/\s+/).filter(Boolean).map(Number);
    const failed=fs.readFileSync(process.env.TSV,"utf8").split("\n").filter(Boolean).map((l)=>{const[s,name,...r]=l.split("\t");return{s:+s,name,last:r.join(" ")}});
    fs.writeFileSync(process.argv[1],JSON.stringify({pass:+process.env.PASS,total:+process.env.TOTAL,failed,known:n(process.env.KNOWN),flaky:n(process.env.FLAKY),healed:n(process.env.HEALED)}))' "$SUITE_JSON" || true
fi
rm -f "$FAILTSV"
[ ${#failed[@]} -eq 0 ]
