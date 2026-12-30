#!/usr/bin/env bats
#
# Config-file overrides via ~/.claude/statusline.conf.
# Each test writes a fresh conf into the sandbox HOME and asserts behaviour.
# The --help and --dump-config listings are checked here for every setting.

load test_helper

@test "show_cost=false, show_branch=false and bar_width=20 apply" {
  # The repo root as cwd, so we know there IS a branch to suppress. A wide
  # terminal, so truncation can't be what hides the cost or the branch.
  write_conf "show_cost=false" "show_branch=false" "bar_width=20"
  run_statusline_env "$(printf '{"cwd":"%s","display_name":"Sonnet","used_percentage":100,"total_cost_usd":1.23}' "${REPO_ROOT}")" "COLUMNS=400"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "\$1.23"
  # No " on " (branch separator) text.
  assert_plain_not_contains " on "
  # 100% with bar_width=20 must yield exactly 20 filled blocks.
  local plain count
  plain="$(strip_ansi "$output")"
  count="$(printf '%s' "$plain" | grep -o '█' | wc -l | tr -d ' ')"
  [ "$count" -eq 20 ] || { echo "$count blocks: $plain"; return 1; }
}

@test "branch_max_length=5 truncates long branch names" {
  command -v git > /dev/null 2>&1 || skip "git not available"
  git -c core.fsmonitor=false init -q -b feature-long "${TEST_HOME}/work"
  write_conf "branch_max_length=5"
  run_statusline "$(printf '{"cwd":"%s","display_name":"Sonnet","used_percentage":40}' "${TEST_HOME}/work")"
  [ "$status" -eq 0 ]
  assert_plain_contains "featu…"
  assert_plain_not_contains "feature-long"
}

@test "dir_style: full, basename, and auto on a wide and a narrow terminal" {
  local json='{"cwd":"/tmp/aaa/bbb/project-xyz","model":{"display_name":"Opus"},"context_window":{"used_percentage":40}}'
  write_conf "dir_style=full"
  run_statusline "$json"
  assert_plain_contains "/tmp/aaa/bbb/project-xyz"
  # basename: only the last path component
  write_conf "dir_style=basename"
  run_statusline "$json"
  assert_plain_contains "project-xyz"
  assert_plain_not_contains "/tmp/aaa/bbb"
  # auto keeps the full path on a wide terminal
  write_conf "dir_style=auto" "max_width=200"
  run_statusline "$json"
  assert_plain_contains "/tmp/aaa/bbb/project-xyz"
  # and collapses to the basename on a narrow one
  write_conf "dir_style=auto" "max_width=20"
  run_statusline "$json"
  assert_plain_contains "project-xyz"
  assert_plain_not_contains "/tmp/aaa/bbb"
}

@test "--help lists --update and --benchmark, and --dump-config shows every default" {
  run env HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"--update"* ]] || { echo "--help misses --update"; return 1; }
  [[ "$output" == *"--benchmark"* ]] || { echo "--help misses --benchmark"; return 1; }

  local want
  output="$(HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" --dump-config 2>/dev/null)"
  for want in \
    "activity_colour=true" \
    "activity_fresh_seconds=45" \
    "activity_pulse=false" \
    "activity_scanner=false" \
    "auto_update=false" \
    "claude_status_cache_seconds=300" \
    "claude_status_min=major" \
    "icon_set=classic" \
    "layout=classic" \
    "line1=" \
    "line2=" \
    "line3=" \
    "session_file=false" \
    "show_claude_status=false" \
    "show_mod_hint=true" \
    "usage_scoped=true"; do
    [[ "$output" == *"$want"* ]] || { echo "--dump-config misses: $want"; return 1; }
  done
}
