#!/usr/bin/env bats
#
# Live activity line (v2.4.0) — age-out of completed items, failed-tool
# indicator, running-tool elapsed time, incremental parsing, activity_ttl,
# and terminal-width trimming. Helper tests need node; they skip without it.

load test_helper

HELPER="${BATS_TEST_DIRNAME}/../statusline-helper.js"

require_node() {
  command -v node > /dev/null 2>&1 || skip "node not available"
}

# Portable epoch -> ISO-8601 UTC (GNU date, falling back to BSD/macOS date)
iso_at() {
  date -ud "@$1" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null && return 0
  date -r "$1" -u +%Y-%m-%dT%H:%M:%SZ
}

# Run the helper on a transcript and load the produced activity string
run_helper() {
  local transcript="$1"
  local cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  node "$HELPER" "$transcript" "$cache"
  activity="$(cat "$cache")"
}

@test "recently completed tool shows as last action with counts" {
  require_node
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Read","input":{"file_path":"/src/a.ts"}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}\n' "$now_iso" "$now_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *"→ Read a.ts"* ]] || return 1
  [[ "$activity" == *"[Read 1]"* ]]
}

@test "completed agent older than five minutes ages out" {
  require_node
  old_iso="$(iso_at "$(( $(date +%s) - 3600 ))")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"a1","name":"Task","input":{"description":"old research"}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"a1"}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Edit","input":{"file_path":"/src/b.ts"}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}\n' "$old_iso" "$old_iso" "$old_iso" "$old_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" != *"⚒"* ]] || return 1
  [[ "$activity" != *"old research"* ]] || return 1
  [[ "$activity" == *"[Edit 1]"* ]]
}

@test "recent tool failure shows the ✗ indicator" {
  require_node
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm test"}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t1","is_error":true}]}}\n' "$now_iso" "$now_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *"✗ Bash npm test"* ]]
}

@test "running tool shows elapsed time after a few seconds" {
  require_node
  start_iso="$(iso_at "$(( $(date +%s) - 60 ))")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm run build"}}]}}\n' "$start_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *"▶ Bash npm run build 1m"* ]]
}

@test "incremental parse picks up appended entries and advances the offset" {
  require_node
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Read","input":{"file_path":"/src/a.ts"}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}\n' "$now_iso" "$now_iso" > "$tr_file"
  run_helper "$tr_file"
  cache_file="$(ls "${TEST_HOME}/.claude/.statusline-transcript-cache/"*.json)"
  off1="$(grep -o '"offset":[0-9]*' "$cache_file" | cut -d: -f2)"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t2","name":"Edit","input":{"file_path":"/src/uniq.ts"}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t2"}]}}\n' "$now_iso" "$now_iso" >> "$tr_file"
  run_helper "$tr_file"
  off2="$(grep -o '"offset":[0-9]*' "$cache_file" | cut -d: -f2)"
  [ "$off2" -gt "$off1" ]
  [[ "$activity" == *"→ Edit uniq.ts"* ]] || return 1
  [[ "$activity" == *"Edit 1"* ]] || return 1
  [[ "$activity" == *"Read 1"* ]]
}

@test "activity cache within activity_ttl_seconds renders line 2" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"x":1}\n' > "$tr_file"
  printf '%s {"activity":"MARKER_FRESH"}\n' "$(( $(date +%s) - 60 ))" \
    > "${TEST_HOME}/.claude/.statusline-activity-cache"
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${tr_file}\"}"
  assert_plain_contains "MARKER_FRESH"
}

@test "activity cache older than activity_ttl_seconds is hidden" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  write_conf "activity_ttl_seconds=30"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"x":1}\n' > "$tr_file"
  printf '%s {"activity":"MARKER_STALE"}\n' "$(( $(date +%s) - 60 ))" \
    > "${TEST_HOME}/.claude/.statusline-activity-cache"
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${tr_file}\"}"
  assert_plain_not_contains "MARKER_STALE"
}

# Under the default `classic` layout the activity line is always row 2, so
# `sed -n '2p'` is valid here. Custom layouts (v2.19.0+) can relocate it.
@test "line 2 is trimmed to COLUMNS" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"x":1}\n' > "$tr_file"
  long_activity="$(printf 'X%.0s' $(seq 1 120))"
  printf '%s {"activity":"%s"}\n' "$(date +%s)" "$long_activity" \
    > "${TEST_HOME}/.claude/.statusline-activity-cache"
  run_statusline_env "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${tr_file}\"}" "COLUMNS=40"
  line2="$(printf '%s' "$output" | strip_ansi | sed -n '2p')"
  [ -n "$line2" ]
  [ "${#line2}" -le 40 ]
}

# ── P-B: spawn gate (v2.21.0) ───────────────────────────────
# The helper publishes a "next" hint (earliest epoch the line could change with
# no transcript activity); bash re-runs the helper only on transcript change or
# at that time. A ".seen" marker, touched only when we spawn, is the observable.

mtime() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1"; }

@test "helper publishes a next-change hint in the cache" {
  require_node
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/t.jsonl"
  # a running tool is time-sensitive (elapsed ticks) -> next is a real epoch
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"sleep"}}]}}\n' "$now_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *'"next":'* ]] || return 1
  [[ "$activity" != *'"next":0'* ]]
}

@test "helper next-hint is 0 when nothing is time-sensitive" {
  require_node
  old_iso="$(iso_at "$(( $(date +%s) - 3600 ))")"   # completed an hour ago
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Read","input":{"file_path":"/a.ts"}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}\n' "$old_iso" "$old_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *'"next":0'* ]]
}

@test "P-B: idle render reuses the cache without re-spawning the helper" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  tr_file="${TEST_HOME}/t.jsonl"; printf '{"x":1}\n' > "$tr_file"
  sleep 1   # make the marker strictly newer than the transcript (-> -nt false)
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  printf '%s {"activity":"IDLE_REUSE","next":9999999999}\n' "$(date +%s)" > "$cache"
  : > "${cache}.seen"
  before="$(mtime "${cache}.seen")"
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${tr_file}\"}"
  after="$(mtime "${cache}.seen")"
  assert_plain_contains "IDLE_REUSE"   # cached line (and its effects) still shown
  [ "$before" = "$after" ]             # marker untouched => helper NOT re-spawned
}

@test "P-B: a changed transcript re-spawns the helper" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  printf '%s {"activity":"OLD","next":9999999999}\n' "$(date +%s)" > "$cache"
  : > "${cache}.seen"
  before="$(mtime "${cache}.seen")"
  sleep 1
  tr_file="${TEST_HOME}/t.jsonl"; printf '{"x":1}\n' > "$tr_file"   # newer than marker
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${tr_file}\"}"
  after="$(mtime "${cache}.seen")"
  [ "$before" != "$after" ]            # marker touched => helper re-spawned on change
}

# ── Todo age-out (v2.22.1) ──────────────────────────────────
# A stale/abandoned todo (e.g. a lone pending task that never completes) used to
# linger forever as "░ 0/1". Todos now age out like tools/agents after 5 min.

@test "stale todos age out of the activity line (no perpetual 0/1)" {
  require_node
  old_iso="$(iso_at "$(( $(date +%s) - 3600 ))")"   # todo written an hour ago
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"td","name":"TodoWrite","input":{"todos":[{"content":"old task","status":"pending"}]}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"td"}]}}\n' "$old_iso" "$old_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" != *"0/1"* ]] || return 1   # the stale single-todo bar no longer lingers
  [[ "$activity" != *"░"* ]]     # ...and no empty todo bar either
}

@test "recent todo activity still surfaces in the line" {
  require_node
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"td","name":"TodoWrite","input":{"todos":[{"content":"do thing","status":"in_progress"}]}}]}}\n{"timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"td"}]}}\n' "$now_iso" "$now_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *"0/1"* ]] || return 1
  [[ "$activity" == *"do thing"* ]]
}

# ── Live elapsed slots (v2.26.0) ────────────────────────────
# With --live the helper leaves {T<epoch>}/{A<epoch>} slots and the bash side
# fills them from its own clock, so a running tool's timer advances without a
# helper run per refresh (next is 0 while nothing else is time-sensitive).

run_helper_live() {
  local cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  node "$HELPER" "$1" "$cache" --live --colour
  activity="$(cat "$cache")"
}

live_json() {
  echo "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"$1\"}"
}

@test "live: helper emits an elapsed slot for a running tool and no per-second next" {
  require_node
  start_iso="$(iso_at "$(( $(date +%s) - 60 ))")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm run build"}}]}}\n' "$start_iso" > "$tr_file"
  run_helper_live "$tr_file"
  [[ "$activity" =~ \{T[0-9]+\} ]] || return 1
  [[ "$activity" != *"1m0s"* ]] || return 1          # no fixed number from the helper
  [[ "$activity" == *'"next":0'* ]]
}

@test "live: without --live the helper output is unchanged (old bash stays correct)" {
  require_node
  start_iso="$(iso_at "$(( $(date +%s) - 60 ))")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm run build"}}]}}\n' "$start_iso" > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" != *"{T"* ]] || return 1
  [[ "$activity" == *"▶ Bash npm run build 1m"* ]]
}

@test "live: the bash side fills the slot with the elapsed time (and ... under 5s)" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  tr_file="${TEST_HOME}/t.jsonl"; printf '{"x":1}\n' > "$tr_file"
  sleep 1
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  now=$(date +%s)
  printf '%s {"activity":"{s} {w}Bash{d} build{T%s}, {w}Read{d} a.ts{T%s}  │  ⚒ reviewer{d}{A%s}","next":0}\n' \
    "$now" "$(( now - 75 ))" "$now" "$(( now - 3700 ))" > "$cache"
  : > "${cache}.seen"
  run_statusline "$(live_json "$tr_file")"
  # A few seconds may pass before the render on a slow runner, so allow drift
  plain="$(strip_ansi <<< "$output")"
  [[ "$plain" =~ Bash\ build\ 1m1[5-9]s ]] || return 1
  [[ "$plain" == *"Read a.ts..."* ]] || return 1      # under 5s: still "..."
  [[ "$plain" == *"reviewer 1h1m"* ]]
}

@test "live: a running tool no longer re-spawns the helper every render" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  start_iso="$(iso_at "$(( $(date +%s) - 60 ))")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"npm run build"}}]}}\n' "$start_iso" > "$tr_file"
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  run_statusline "$(live_json "$tr_file")"          # first render spawns the helper
  for _ in $(seq 1 100); do [ -f "$cache" ] && grep -q '"next":0' "$cache" && break; sleep 0.1; done
  grep -q '"next":0' "$cache"
  sleep 1
  before="$(mtime "${cache}.seen")"
  run_statusline "$(live_json "$tr_file")"
  after="$(mtime "${cache}.seen")"
  [ "$before" = "$after" ]                           # no re-spawn
  [[ "$(strip_ansi <<< "$output")" =~ Bash\ npm\ run\ build\ 1m[0-9]+s ]]   # timer still advances
}

@test "live: heat colours follow the elapsed time the bash side computes" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  tr_file="${TEST_HOME}/t.jsonl"; printf '{"x":1}\n' > "$tr_file"
  sleep 1
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  now=$(date +%s)
  printf '%s {"activity":"{s} {w}Bash{d} slow{T%s}","next":0}\n' "$now" "$(( now - 200 ))" > "$cache"
  : > "${cache}.seen"
  run_statusline_env "$(live_json "$tr_file")" "STATUSLINE_TRUECOLOR=0"
  # 200s is in the {h3} tier: the duration carries the high-heat colour (red).
  # A second or two passes before the render, so match 3m2Xs.
  [[ "$output" == *$'\033[0;31m3m2'* ]]
}

@test "live: a slot lookalike in untrusted text is defused" {
  require_node
  start_iso="$(iso_at "$(( $(date +%s) - 60 ))")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"echo {T1700000000} {A5}"}}]}}\n' "$start_iso" > "$tr_file"
  run_helper_live "$tr_file"
  [[ "$activity" == *"｛T1700000000}"* ]] || return 1
  [[ "$activity" == *"｛A5}"* ]]
}

# ── v2.27.0: cold-start parse cap + atomic cache writes ────────────

# A transcript with an old finished Edit, 20 padding lines, then a running
# Read; under a small cap only the Read is inside the parsed tail.
padded_transcript() {
  local f="$1" i
  printf '{"timestamp":"2026-11-06T10:00:00Z","message":{"content":[{"type":"tool_use","id":"t1","name":"Edit","input":{"file_path":"/a/old.ts"}}]}}\n' > "$f"
  printf '{"timestamp":"2026-11-06T10:00:01Z","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}\n' >> "$f"
  for i in $(seq 1 20); do
    printf '{"timestamp":"2026-11-06T10:00:02Z","type":"pad","pad":"%s"}\n' "$(printf 'x%.0s' $(seq 1 400))" >> "$f"
  done
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t2","name":"Read","input":{"file_path":"/a/new.ts"}}]}}\n' "$(iso_at "$(date +%s)")" >> "$f"
}

parsed_cache_file() {
  local f
  for f in "${TEST_HOME}/.claude/.statusline-transcript-cache"/*.json; do
    case "$f" in *.tmp.json) continue ;; esac
    [ -f "$f" ] && { echo "$f"; return 0; }
  done
  return 1
}

@test "cold start: only the transcript tail under the cap is parsed" {
  require_node
  tr_file="${TEST_HOME}/t.jsonl"
  padded_transcript "$tr_file"
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  STATUSLINE_COLD_PARSE_BYTES=1500 node "$HELPER" "$tr_file" "$cache" --live
  activity="$(cat "$cache")"
  [[ "$activity" == *"Read new.ts"* ]] || return 1
  [[ "$activity" != *"Edit 1"* ]] || return 1            # the old Edit sits before the cut
  size=$(wc -c < "$tr_file")
  node -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1]));process.exit(c.offset===+process.argv[2]?0:1)' \
    "$(parsed_cache_file)" "$size"           # the offset reached the end
  # The next run is incremental from there: nothing changed, same line
  STATUSLINE_COLD_PARSE_BYTES=1500 node "$HELPER" "$tr_file" "$cache" --live
  [ "$(cat "$cache" | cut -d' ' -f2-)" = "$(echo "$activity" | cut -d' ' -f2-)" ]
}

@test "cold start: a transcript under the cap is parsed whole" {
  require_node
  tr_file="${TEST_HOME}/t.jsonl"
  padded_transcript "$tr_file"
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  node "$HELPER" "$tr_file" "$cache" --live
  activity="$(cat "$cache")"
  [[ "$activity" == *"Read new.ts"* ]] || return 1
  [[ "$activity" == *"Edit 1"* ]]
}

@test "a transcript that grew past the cap is re-parsed from its tail" {
  require_node
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"timestamp":"2026-11-06T10:00:00Z","message":{"content":[{"type":"tool_use","id":"t0","name":"Glob","input":{"pattern":"*.md"}}]}}\n' > "$tr_file"
  printf '{"timestamp":"2026-11-06T10:00:01Z","message":{"content":[{"type":"tool_result","tool_use_id":"t0"}]}}\n' >> "$tr_file"
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  STATUSLINE_COLD_PARSE_BYTES=1500 node "$HELPER" "$tr_file" "$cache" --live
  [[ "$(cat "$cache")" == *"Glob 1"* ]] || return 1
  padded_transcript "${TEST_HOME}/grow.jsonl"
  cat "${TEST_HOME}/grow.jsonl" >> "$tr_file"   # grows by far more than the cap
  STATUSLINE_COLD_PARSE_BYTES=1500 node "$HELPER" "$tr_file" "$cache" --live
  activity="$(cat "$cache")"
  [[ "$activity" == *"Read new.ts"* ]] || return 1
  [[ "$activity" != *"Glob 1"* ]]            # state restarted at the tail
}

@test "cache files are written through a temp file and rename (no leftovers)" {
  require_node
  tr_file="${TEST_HOME}/t.jsonl"
  padded_transcript "$tr_file"
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  node "$HELPER" "$tr_file" "$cache" --live
  [ -f "$cache" ]
  [ "$(wc -l < "$cache")" -eq 1 ]
  [ -z "$(ls "${TEST_HOME}/.claude" | grep '\.tmp')" ]
  [ -z "$(ls "${TEST_HOME}/.claude/.statusline-transcript-cache" | grep '\.tmp')" ]
}

# ── The helper starts the node binary it last ran as ─────────
# Under a version manager (mise, asdf, volta, nodenv) the `node` on PATH is a
# shim that works out which version to run on every start. The helper records
# its own binary and later runs start that directly.

# A `node` first on PATH that counts its starts and hands over to the real one.
install_node_shim() {
  local real; real="$(command -v node)"
  mkdir -p "${TEST_HOME}/shim"
  printf '#!/bin/bash\necho x >> "%s/shim-calls.log"\nexec "%s" "$@"\n' "${TEST_HOME}" "$real" > "${TEST_HOME}/shim/node"
  chmod +x "${TEST_HOME}/shim/node"
}

tool_line() {   # $1 = tool id, $2 = file
  printf '{"timestamp":"%s","message":{"content":[{"type":"tool_use","id":"%s","name":"Read","input":{"file_path":"%s"}}]}}\n' \
    "$(iso_at "$(date +%s)")" "$1" "$2"
}

wait_for_helper() {   # until the session's helper run has released its claim
  local i
  for i in $(seq 1 100); do
    [ -e "${TEST_HOME}/.claude/.statusline-activity-cache.nodepath.lock" ] || return 0
    sleep 0.1
  done
  return 1
}

node_path_json() {
  echo "{\"cwd\":\"/tmp\",\"session_id\":\"nodepath\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${TEST_HOME}/t.jsonl\"}"
}

@test "the helper records its node binary and later runs skip the PATH lookup" {
  require_node
  case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*) skip "only POSIX paths are started directly" ;;
  esac
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  install_node_shim
  tool_line t1 /src/first.ts > "${TEST_HOME}/t.jsonl"
  run_statusline_env "$(node_path_json)" "PATH=${TEST_HOME}/shim:${PATH}"
  wait_for_helper
  [ "$(wc -l < "${TEST_HOME}/shim-calls.log")" -eq 1 ]          # first run: off PATH
  [ -x "$(cat "${TEST_HOME}/.claude/.statusline-node-path")" ]
  sleep 1                                                       # transcript newer than the marker
  tool_line t2 /src/second.ts >> "${TEST_HOME}/t.jsonl"
  run_statusline_env "$(node_path_json)" "PATH=${TEST_HOME}/shim:${PATH}"
  wait_for_helper
  run_statusline_env "$(node_path_json)" "PATH=${TEST_HOME}/shim:${PATH}"
  assert_plain_contains "second.ts"                             # the helper did run again
  [ "$(wc -l < "${TEST_HOME}/shim-calls.log")" -eq 1 ]          # but not through PATH
}

@test "a recorded node binary that is gone falls back to node on PATH and is replaced" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  printf '%s\n' "${TEST_HOME}/removed/bin/node" > "${TEST_HOME}/.claude/.statusline-node-path"
  tool_line t1 /src/first.ts > "${TEST_HOME}/t.jsonl"
  run_statusline "$(node_path_json)"
  wait_for_helper
  run_statusline "$(node_path_json)"
  assert_plain_contains "first.ts"
  [ "$(cat "${TEST_HOME}/.claude/.statusline-node-path")" != "${TEST_HOME}/removed/bin/node" ]
}

@test "a recorded node binary that fails to start is forgotten and node on PATH runs instead" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  mkdir -p "${TEST_HOME}/broken/bin"
  printf '#!/bin/bash\nexit 127\n' > "${TEST_HOME}/broken/bin/node"   # there, executable, and no use
  chmod +x "${TEST_HOME}/broken/bin/node"
  printf '%s\n' "${TEST_HOME}/broken/bin/node" > "${TEST_HOME}/.claude/.statusline-node-path"
  tool_line t1 /src/first.ts > "${TEST_HOME}/t.jsonl"
  run_statusline "$(node_path_json)"
  wait_for_helper
  run_statusline "$(node_path_json)"
  assert_plain_contains "first.ts"                              # the same job fell back to PATH
  [ "$(cat "${TEST_HOME}/.claude/.statusline-node-path")" != "${TEST_HOME}/broken/bin/node" ]
}

@test "a node binary inside node_modules is not recorded" {
  require_node
  # A project's own copy of node (the npm `node` package) that happens to be
  # first on PATH must not become the binary every other project is run with.
  # Only the path is made up: a real copy does not start everywhere (the node
  # on GitHub's Intel Mac needs its library beside it).
  record="${TEST_HOME}/.claude/.statusline-node-path"
  cache="${TEST_HOME}/.claude/.statusline-activity-cache"
  echo 'process.execPath = process.env.FAKE_NODE;' > "${TEST_HOME}/fake.js"
  tool_line t1 /src/first.ts > "${TEST_HOME}/t.jsonl"
  FAKE_NODE=/proj/node_modules/node/bin/node \
    node -r "${TEST_HOME}/fake.js" "$HELPER" "${TEST_HOME}/t.jsonl" "$cache" --live
  [[ "$(cat "$cache")" == *"first.ts"* ]] || return 1                       # the helper itself ran
  [ ! -e "$record" ]
  FAKE_NODE=/opt/node/bin/node \
    node -r "${TEST_HOME}/fake.js" "$HELPER" "${TEST_HOME}/t.jsonl" "$cache" --live
  [[ "$(cat "$record")" == *"/opt/node/bin/node" ]] || return 1             # any other path is
  FAKE_NODE=/proj/node_modules/node/bin/node \
    node -r "${TEST_HOME}/fake.js" "$HELPER" "${TEST_HOME}/t.jsonl" "$cache" --live
  [[ "$(cat "$record")" == *"/opt/node/bin/node" ]]             # and it is not replaced
}

# Claude Code also keeps copies of earlier messages in the transcript.
copy_line() { # copy_line <id> <file>
  printf '{"type":"api-request-blob","sessionId":"s","hash":"h","message":{"role":"assistant","content":[{"type":"tool_use","id":"%s","name":"Read","input":{"file_path":"%s"}}]}}\n' "$1" "$2"
}

@test "a copy of an earlier message is not a tool that runs" {
  require_node
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/t.jsonl"
  {
    printf '{"type":"assistant","timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Read","input":{"file_path":"/src/a.ts"}}]}}\n' "$now_iso"
    printf '{"type":"user","timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}\n' "$now_iso"
    copy_line t1 /src/a.ts; copy_line t0 /src/long-gone.ts
  } > "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *"→ Read a.ts  [Read 1]"* ]] || { echo "$activity"; return 1; }
  [[ "$activity" != *"▶"* && "$activity" != *"long-gone"* ]] || return 1
  # The same when the copy is written later.
  copy_line t1 /src/a.ts >> "$tr_file"
  run_helper "$tr_file"
  [[ "$activity" == *"→ Read a.ts  [Read 1]"* && "$activity" != *"▶"* ]] || { echo "$activity"; return 1; }
}

@test "what an older helper remembered of such copies is forgotten" {
  require_node
  now_iso="$(iso_at "$(date +%s)")"
  tr_file="${TEST_HOME}/t.jsonl"
  printf '{"type":"assistant","timestamp":"%s","message":{"content":[{"type":"tool_use","id":"t1","name":"Edit","input":{"file_path":"/src/a.ts"}}]}}\n{"type":"user","timestamp":"%s","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}}\n' "$now_iso" "$now_iso" > "$tr_file"
  run_helper "$tr_file"
  cache_file="$(ls "${TEST_HOME}/.claude/.statusline-transcript-cache/"*.json)"
  node -e '
    const fs = require("fs"), f = process.argv[1], c = JSON.parse(fs.readFileSync(f));
    delete c.version;
    c.state.tools.push(["t0", { name: "Bash", target: "ghost", status: "running", startTime: c.state.sessionStart }]);
    fs.writeFileSync(f, JSON.stringify(c));' "$cache_file"
  run_helper "$tr_file"
  [[ "$activity" == *"→ Edit a.ts  [Edit 1]"* && "$activity" != *"ghost"* ]] || { echo "$activity"; return 1; }
}

@test "a newer helper replaces idle activity without showing the old tool" {
  require_node
  local c="$TEST_HOME/.claude/.statusline-activity-cache.nodepath"
  tool_line t1 /src/current.ts > "$TEST_HOME/t.jsonl"
  touch -t 200001010000 "$TEST_HOME/t.jsonl" "$c.seen"
  printf '%s {"activity":"ghost","next":0}\n' "$(date +%s)" > "$c"
  cp "$HELPER" "$TEST_HOME/.claude/statusline-helper.js"
  run_statusline "$(node_path_json)"
  assert_plain_not_contains ghost
  wait_for_helper
  grep -q current.ts "$c"
}
