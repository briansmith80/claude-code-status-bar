#!/usr/bin/env bats
#
# Usage promotion badge (show_usage_promo): "2x usage (9d4h)" while the
# promotion flag in Claude Code's own ~/.claude.json covers the current time.

load test_helper

PROMO_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"rate_limits":{"seven_day":{"used_percentage":4,"resets_at":4102444800}}}'
NO_LIMITS_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"}}'

promo_cache() { printf '%s' "${TEST_HOME}/.claude/.statusline-promo-cache"; }

# seed_promo <cache age> [<start offset> <end offset> <label>]
seed_promo() {
  local now; now=$(date +%s)
  if [ $# -gt 1 ]; then
    printf '%s %s %s %s\n' "$(( now - $1 ))" "$(( now + $2 ))" "$(( now + $3 ))" "$4"
  else
    printf '%s\n' "$(( now - $1 ))"
  fi > "$(promo_cache)"
  touch -t 202001010000 "$(promo_cache)"   # older than any state file
}

# Claude Code's state file. $1 = the flag's value, $2 = extra top-level JSON.
write_state() {
  cat > "${TEST_HOME}/.claude.json" <<EOF
{
  "oauthAccount": { "emailAddress": "secret@example.com" },
  ${2:-}
  "cachedFeatureFlags": {
    "tengu_other": { "from": "2020-01-01T00:00:00Z", "label": "9x" },
    "tengu_goofy_hippo": $1
  }
}
EOF
}
flag() { # <from> <to> <label>
  printf '{\n "from": "%s",\n "to": "%s",\n "label": "%s",\n "notice": "**hi** \\"x\\"",\n "header": { "light": [" "] }\n }' "$1" "$2" "$3"
}

# The state file is read by a detached job: render, wait for it, render again.
render_after_job() {
  run_statusline "$PROMO_JSON"
  local i
  for i in $(seq 1 50); do
    [ "$(promo_cache)" -nt "${TEST_HOME}/.claude.json" ] && break
    sleep 0.1
  done
  run_statusline "$PROMO_JSON"
}
# For a job that must change nothing: give it time to run.
render_and_settle() {
  run_statusline "$PROMO_JSON"
  [ -f "$(promo_cache).lock" ]   # the job did start
  sleep 1
  run_statusline "$PROMO_JSON"
}

@test "promo: picked up from Claude Code's state file with no setup" {
  write_state "$(flag 2020-01-01T00:00:00Z 2099-01-01T00:00:00Z 3x)"
  render_after_job
  assert_plain_contains "3x usage ("
  # only dates and label are kept: nothing else from that file
  [[ "$(cat "$(promo_cache)")" =~ ^[0-9]{10}\ 1577836800\ 4070908800\ 3x$ ]] || return 1
  [ ! -e "$(promo_cache).tmp" ]
}

@test "promo: a single-line state file and dates with an offset work" {
  write_state "$(flag 2020-01-01T00:00:00-08:00 2099-01-01T05:30:00.000+05:30 2x)"
  tr -d '\n' < "${TEST_HOME}/.claude.json" > "${TEST_HOME}/one"
  mv "${TEST_HOME}/one" "${TEST_HOME}/.claude.json"
  render_after_job
  assert_plain_contains "2x usage ("
  [[ "$(cat "$(promo_cache)")" == *" 1577865600 4070908800 2x" ]]
}

@test "promo: a new promotion replaces the finished one" {
  seed_promo 400 -9000 -1000 2x
  write_state "$(flag 2020-01-01T00:00:00Z 2099-01-01T00:00:00Z 1.5x)"
  render_after_job
  assert_plain_contains "1.5x usage ("
}

@test "promo: cut short by Anthropic, the badge goes" {
  seed_promo 400 -100 90000 2x
  write_state null
  render_after_job
  assert_plain_contains "4%"
  assert_plain_not_contains "2x usage"
}

@test "promo: flags fetched without the plan do not hide a running promotion" {
  seed_promo 400 -100 90000 2x
  write_state null '"cachedFeatureFlagsWithoutPlanAt": 1798190307246,'
  render_and_settle
  assert_plain_contains "2x usage (1d"
}

@test "promo: a damaged state file or unreadable flag keeps the cache" {
  seed_promo 400 -100 90000 2x
  printf '{"cachedFea' > "${TEST_HOME}/.claude.json"
  render_and_settle
  assert_plain_contains "2x usage (1d"
  rm -f "$(promo_cache).lock"
  write_state "$(flag soon later 2x)"
  render_and_settle
  assert_plain_contains "2x usage (1d"
}

@test "promo: starts and ends on time, whatever the cache age" {
  seed_promo 0 -7200 -1 2x
  run_statusline "$PROMO_JSON"
  assert_plain_not_contains "2x usage"
  seed_promo 0 3600 7200 2x
  run_statusline "$PROMO_JSON"
  assert_plain_not_contains "2x usage"
  seed_promo 99999 -3600 180030 2x
  run_statusline "$PROMO_JSON"
  assert_plain_contains "2x usage (2d2h)"
}

@test "promo: the state file is not read again while the cache is fresh or it is unchanged" {
  write_state "$(flag 2020-01-01T00:00:00Z 2099-01-01T00:00:00Z 2x)"
  seed_promo 0
  run_statusline "$PROMO_JSON"
  [ ! -e "$(promo_cache).lock" ]
  seed_promo 400
  touch -t 201901010000 "${TEST_HOME}/.claude.json"
  run_statusline "$PROMO_JSON"
  [ ! -e "$(promo_cache).lock" ]
}

@test "promo: CLAUDE_CONFIG_DIR moves the state file too" {
  mkdir -p "${TEST_HOME}/other"
  write_state "$(flag 2020-01-01T00:00:00Z 2099-01-01T00:00:00Z 2x)"
  mv "${TEST_HOME}/.claude.json" "${TEST_HOME}/other/.claude.json"
  run_statusline_env "$PROMO_JSON" "CLAUDE_CONFIG_DIR=${TEST_HOME}/other"
  local i
  for i in $(seq 1 50); do [ -f "${TEST_HOME}/other/.statusline-promo-cache" ] && break; sleep 0.1; done
  run_statusline_env "$PROMO_JSON" "CLAUDE_CONFIG_DIR=${TEST_HOME}/other"
  assert_plain_contains "2x usage ("
}

@test "promo: hidden without usage limits, in the off setting and in --demo" {
  seed_promo 0 -3600 90000 2x
  run_statusline "$NO_LIMITS_JSON"
  assert_plain_not_contains "2x usage"
  run_statusline_env "$PROMO_JSON" "STATUSLINE_DEMO=1"
  assert_plain_not_contains "2x usage"
  write_conf "show_usage_promo=false"
  run_statusline "$PROMO_JSON"
  assert_plain_not_contains "2x usage"
}

@test "promo: a corrupt cache or a hostile label neither breaks the bar nor prints" {
  seed_promo 0 -3600 90000 'EVIL\033[31m'
  run_statusline "$PROMO_JSON"
  [ "$status" -eq 0 ]
  assert_plain_contains "4%"
  assert_plain_not_contains "EVIL"
  rm -f "$(promo_cache)"
  write_state "$(flag 2020-01-01T00:00:00Z 2099-01-01T00:00:00Z 'EVIL\\u001b]0;x')"
  render_and_settle
  [ "$status" -eq 0 ]
  assert_plain_contains "4%"
  assert_plain_not_contains "EVIL"
}

@test "promo: usage_promo is a layout token and part of the presets" {
  seed_promo 0 -3600 90000 2x
  write_conf 'line1="usage_promo model"'
  run_statusline "$PROMO_JSON"
  [[ "$(strip_ansi "$output" | head -1)" == "2x usage (1d"* ]] || return 1
  local l
  for l in three-line stacked; do
    write_conf "layout=$l"
    run_statusline "$PROMO_JSON"
    assert_plain_contains "2x usage ("
  done
}
