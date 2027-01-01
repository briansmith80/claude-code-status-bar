#!/usr/bin/env bats
#
# Colourful activity line (v2.7.0) — helper token emission (--colour), bash
# token-to-theme mapping, spinner slot, completion flash, gradient ramp,
# stale fade, activity_colour toggle, NO_COLOR, JSON quote unescaping, and
# the colour-aware width trim. Helper tests need node; they skip without it.

load test_helper

HELPER="${BATS_TEST_DIRNAME}/../statusline-helper.js"

require_node() {
  command -v node > /dev/null 2>&1 || skip "node not available"
}

iso_at() {
  date -ud "@$1" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null && return 0
  date -r "$1" -u +%Y-%m-%dT%H:%M:%SZ
}

# Write a fresh activity cache with the given (pre-tokenized) activity text.
# The text is passed as a literal printf argument, so no escape processing.
write_act_cache() {
  printf '%s %s\n' "${2:-$(date +%s)}" "{\"activity\":\"$1\"}" \
    > "${TEST_HOME}/.claude/.statusline-activity-cache"
}

# The same, plus the marker of the last helper run, newer than the transcript:
# no helper runs, so a render can't be followed by one that overwrites the
# cache the next render in the same test reads.
seed_act_cache() {
  write_act_cache "$@"
  : > "${TEST_HOME}/.claude/.statusline-activity-cache.seen"
}

# Standard stdin for line-2 tests; transcript must exist for the branch to run
act_stdin() {
  printf '{"x":1}\n' > "${TEST_HOME}/t.jsonl"
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  echo "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${TEST_HOME}/t.jsonl\"}"
}

# These tests run under the default `classic` layout, where the activity line
# is always row 2 — so `sed -n '2p'` and the `wc -l == 2` checks below are
# valid. Custom layouts (v2.19.0+) can move activity to another row; a test
# that does so must select the row it placed activity on, not hard-code row 2.
line2() { printf '%s' "$output" | sed -n '2p'; }

# Spinner frames the bash side can pick from the clock
is_spinner_frame() {
  case "$1" in
    *"⠋"*|*"⠙"*|*"⠸"*|*"⠴"*) return 0 ;;
    *) return 1 ;;
  esac
}

@test "helper: tokens with --colour, none without, and token lookalikes defused" {
  require_node
  local start_iso now_iso tr_file cache activity
  start_iso="$(iso_at "$(( $(date +%s) - 60 ))")"

  # --colour emits zero-width tokens
  tr_file="${TEST_HOME}/colour.jsonl"; cache="${TEST_HOME}/.claude/.statusline-activity-cache.colour"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm run build"}}]}}\n' "$start_iso" > "$tr_file"
  node "$HELPER" "$tr_file" "$cache" --colour
  activity="$(cat "$cache")"
  [[ "$activity" == *"{s}"* ]] || { echo "colour: $activity"; return 1; }
  [[ "$activity" == *"{w}Bash{d}"* ]] || { echo "colour: $activity"; return 1; }
  [[ "$activity" == *"{h2}1m"* ]] || { echo "colour: $activity"; return 1; }   # 60s elapsed = middle heat tier

  # Without --colour, no tokens (back-compat)
  tr_file="${TEST_HOME}/plain.jsonl"; cache="${TEST_HOME}/.claude/.statusline-activity-cache.plain"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm run build"}}]}}\n' "$start_iso" > "$tr_file"
  node "$HELPER" "$tr_file" "$cache"
  activity="$(cat "$cache")"
  [[ "$activity" == *"▶ Bash npm run build 1m"* ]] || { echo "plain: $activity"; return 1; }
  [[ "$activity" != *"{"[a-zA-Z]* ]] || { echo "plain: $activity"; return 1; }

  # Token lookalikes in untrusted text are defused
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/fake.jsonl"; cache="${TEST_HOME}/.claude/.statusline-activity-cache.fake"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"echo {e}boo{d}"}}]}}\n' "$now_iso" > "$tr_file"
  node "$HELPER" "$tr_file" "$cache" --colour
  activity="$(cat "$cache")"
  [[ "$activity" != *"{e}boo"* ]]
}

@test "bash maps tokens to theme colours, keeps content literal, trims, and goes plain when off or stale" {
  require_node
  local json l2 plain stripped sgr_pat
  json="$(act_stdin)"
  local one='{s} {w}Bash{d} npm test {h1}6s{d}'

  # Theme colours, spinner frame, completion flash and ramp. JSON-escaped
  # quotes survive to display; JSON \\n is a literal backslash+n in the value
  # and must never become a newline.
  seed_act_cache "${one}"'  │  {w}Bash{d} echo \"hi\" {h1}6s{d}  │  {w}Bash{d} printf a\\nb {h1}6s{d}  │  {i}→{d} {O}✓ Read a.ts{d}  │  {r0}█{r3}█{d}░░ 2/4'
  run_statusline_env "$json" "COLUMNS=200"
  l2="$(line2)"
  [[ "$l2" == *$'\x1b[0;33m'* ]] || { echo "CLR_WARN: $l2"; return 1; }   # default theme CLR_WARN
  is_spinner_frame "$l2" || { echo "no spinner: $l2"; return 1; }
  [[ "$l2" != *"{w}"* ]] || { echo "token left: $l2"; return 1; }
  assert_plain_contains "Bash npm test 6s"
  [[ "$l2" == *$'\x1b[1m\x1b[0;32m'* ]] || { echo "flash: $l2"; return 1; }   # bold + CLR_ADD
  [[ "$l2" == *$'\x1b[38;5;40m'* ]] || { echo "ramp step 0: $l2"; return 1; }   # default theme heat ramp
  [[ "$l2" == *$'\x1b[38;5;196m'* ]] || { echo "ramp step 3: $l2"; return 1; }
  assert_plain_contains 'echo "hi" 6s'
  [ "$(printf '%s\n' "$output" | wc -l | tr -d ' ')" -eq 2 ]
  assert_plain_contains 'printf a\nb'

  # activity_colour=false strips tokens
  write_conf "activity_colour=false"
  seed_act_cache "$one"
  run_statusline_env "$json" "COLUMNS=200"
  l2="$(line2)"
  [[ "$l2" != *$'\x1b[0;33m'* ]] || { echo "activity_colour=false: $l2"; return 1; }
  [[ "$l2" != *"{w}"* ]] || { echo "activity_colour=false: $l2"; return 1; }
  assert_plain_contains "▶ Bash npm test 6s"

  # NO_COLOR keeps the spinner glyph but emits no escapes
  write_conf
  seed_act_cache "$one"
  run_statusline_env "$json" "COLUMNS=200" "NO_COLOR=1"
  l2="$(line2)"
  [[ "$l2" != *$'\x1b'* ]] || { echo "NO_COLOR: $l2"; return 1; }
  is_spinner_frame "$l2" || { echo "NO_COLOR, no spinner: $l2"; return 1; }
  [[ "$l2" == *"Bash npm test 6s"* ]] || { echo "NO_COLOR: $l2"; return 1; }

  # The colour-aware trim drops whole parts and never cuts an escape
  seed_act_cache '{s} {w}Bash{d} npm test {h2}1m24s{d}  │  {i}→{d} Read main.ts  [Read 5]  │  {e}✗ Edit{d}  │  {r0}█{r1}█{r2}█{d}░░░░ 3/7 Fix the failing tests'
  run_statusline_env "$json" "COLUMNS=40"
  l2="$(line2)"
  plain="$(strip_ansi "$l2")"
  [ -n "$plain" ]
  [ "${#plain}" -le 40 ]
  # No dangling, half-cut escape anywhere: after removing every complete
  # SGR sequence, no ESC byte may remain
  stripped="$l2"
  sgr_pat=$'\x1b''\[[0-9;]*m'
  while [[ $stripped =~ $sgr_pat ]]; do stripped="${stripped//"${BASH_REMATCH[0]}"/}"; done
  [[ "$stripped" != *$'\x1b'* ]] || { echo "cut escape: $l2"; return 1; }

  # A stale cache drops colours and restores the plain dim look. Last, and
  # without the marker: a render that finds nothing to run re-stamps the cache.
  write_conf "activity_fresh_seconds=10"
  write_act_cache "$one" "$(( $(date +%s) - 30 ))"
  rm -f "${TEST_HOME}/.claude/.statusline-activity-cache.seen"
  run_statusline_env "$json" "COLUMNS=200"
  l2="$(line2)"
  [[ "$l2" != *$'\x1b[0;33m'* ]] || { echo "stale: $l2"; return 1; }
  ! is_spinner_frame "$l2" || { echo "stale, spinner: $l2"; return 1; }
  assert_plain_contains "▶ Bash npm test 6s"
}

@test "activity_pulse and activity_scanner: off by default, each works when switched on" {
  require_node
  local json l2
  json="$(act_stdin)"

  seed_act_cache '{s} {w}Bash{d} npm test {h2}1m24s{d}'
  run_statusline_env "$json" "COLUMNS=200"
  l2="$(line2)"
  [[ "$l2" != *$'\x1b[1m'* ]] || { echo "default, bold: $l2"; return 1; }
  [[ "$l2" != *$'\x1b[2m'* ]] || { echo "default, dim: $l2"; return 1; }
  [[ "$l2" != *"─"* ]] || { echo "default, scanner: $l2"; return 1; }

  # The pulse alternates intensity on the running label: one of the two frames
  # must be present, plus the SGR 22 clear
  write_conf "activity_pulse=true"
  seed_act_cache '{s} {w}Bash{d} npm test {h1}6s{d}'
  run_statusline_env "$json" "COLUMNS=200"
  l2="$(line2)"
  [[ "$l2" == *$'\x1b[1m'* ]] || [[ "$l2" == *$'\x1b[2m'* ]] || { echo "pulse: $l2"; return 1; }
  [[ "$l2" == *$'\x1b[22m'* ]] || { echo "pulse clear: $l2"; return 1; }

  # The scanner appends a sweeping track while a tool runs long
  write_conf "activity_scanner=true"
  seed_act_cache '{s} {w}Bash{d} npm test {h2}1m24s{d}'
  run_statusline_env "$json" "COLUMNS=200"
  l2="$(line2)"
  [[ "$l2" == *"─"* ]] || { echo "scanner: $l2"; return 1; }
  [[ "$l2" == *$'\x1b[38;5;199m'"█"* ]]   # default theme CLR_PACE lit cell
}
