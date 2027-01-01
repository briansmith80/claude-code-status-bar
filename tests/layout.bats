#!/usr/bin/env bats
#
# Multi-line layout (v2.19.0): the `layout` preset key + line1/line2/line3
# token overrides, the dir/branch split + connector, per-line placement,
# empty-line hiding, and unknown/disabled-token safety.

load test_helper

require_git() { command -v git > /dev/null 2>&1 || skip "git not available"; }
require_node() { command -v node > /dev/null 2>&1 || skip "node not available"; }

# A git repo at $TEST_HOME/work on branch "mybranch", with a cost block so the
# duration / lines-changed segments have data.
make_repo() {
  git -c core.fsmonitor=false init -q -b mybranch "${TEST_HOME}/work"
  git -C "${TEST_HOME}/work" config user.email t@t
  git -C "${TEST_HOME}/work" config user.name t
  echo a > "${TEST_HOME}/work/f.txt"
  git -C "${TEST_HOME}/work" -c core.fsmonitor=false add f.txt
  git -C "${TEST_HOME}/work" -c core.fsmonitor=false commit -qm one
}
repo_json() {
  echo "{\"cwd\":\"${TEST_HOME}/work\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"cost\":{\"total_cost_usd\":1.25,\"total_duration_ms\":7980000,\"total_lines_added\":10,\"total_lines_removed\":3}}"
}
plain_json='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000,"total_lines_added":10,"total_lines_removed":3}}'

line_n() { printf '%s\n' "$output" | strip_ansi | sed -n "${1}p"; }
nlines() { printf '%s\n' "$output" | grep -c ''; }

@test "no config is one line and byte-identical to an explicit layout=classic" {
  run_statusline_env "$plain_json" "COLUMNS=200"; local a="$output"
  # Default (classic) with no activity is a single line.
  [ "$(nlines)" -eq 1 ]
  write_conf 'layout=classic'
  run_statusline_env "$plain_json" "COLUMNS=200"; local b="$output"
  [ "$a" = "$b" ]
}

@test "layout=three-line splits model and dir, and an explicit lineN overrides the preset for that line" {
  write_conf 'layout=three-line'
  run_statusline_env "$plain_json" "COLUMNS=200"
  [[ "$(line_n 1)" == *"Opus"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" == *"40%"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 2)" == *"/tmp"* ]] || { echo "2: $(line_n 2)"; return 1; }
  [[ "$(line_n 1)" != *"/tmp"* ]] || { echo "1: $(line_n 1)"; return 1; }

  # Override only line1; line2 still comes from the three-line preset (dir).
  # A token lives on the first line that lists it, so cost moves to line 1.
  write_conf 'layout=three-line' 'line1="cost model"'
  run_statusline_env "$plain_json" "COLUMNS=200"
  [[ "$(line_n 1)" == *"\$1.25"* ]] || { echo "cost not on line 1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" == *"Opus"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" != *"5hr"* ]] || { echo "preset usage still on line 1: $(line_n 1)"; return 1; }
  [[ "$(line_n 2)" == *"/tmp"* ]] || { echo "preset line 2 (dir) lost: $(line_n 2)"; return 1; }
}

@test "lineN tokens: unlisted and disabled segments stay out, unknown ones are ignored, empty lines print nothing" {
  # Unlisted segments are hidden, and an unknown token is skipped.
  write_conf 'line1="model bogus_token context"' 'line2=""' 'line3=""'
  run_statusline_env "$plain_json" "COLUMNS=200"
  [ "$status" -eq 0 ]
  [ "$(nlines)" -eq 1 ]
  [[ "$(line_n 1)" == *"Opus"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" == *"40%"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" != *"\$1.25"* ]] || { echo "unlisted cost shown: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" != *"bogus_token"* ]] || { echo "1: $(line_n 1)"; return 1; }

  # line2 references a segment with no data; it must be skipped, not blanked.
  write_conf 'line1="model"' 'line2="worktree"' 'line3="cost"'
  run_statusline_env "$plain_json" "COLUMNS=200"
  [ "$(nlines)" -eq 2 ]
  [[ "$(line_n 1)" == *"Opus"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 2)" == *"\$1.25"* ]] || { echo "2: $(line_n 2)"; return 1; }

  # A listed token whose show_* flag is false never appears.
  write_conf 'line1="model cost"' 'show_cost=false'
  run_statusline_env "$plain_json" "COLUMNS=200"
  [[ "$(line_n 1)" == *"Opus"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" != *"\$1.25"* ]] || { echo "disabled cost shown: $(line_n 1)"; return 1; }
}

@test "git: the stacked preset, and dir and branch attached or placed apart" {
  require_git
  make_repo
  write_conf 'layout=stacked'
  run_statusline_env "$(repo_json)" "COLUMNS=200"
  # line 1: dir + branch (branch attached after dir), model, context, cost
  [[ "$(line_n 1)" == *"mybranch"* ]] || { echo "stacked 1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" == *"Opus"* ]] || { echo "stacked 1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" == *"40%"* ]] || { echo "stacked 1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" == *"\$1.25"* ]] || { echo "stacked 1: $(line_n 1)"; return 1; }
  # line 2: lines-changed and duration (not the cost, which is on line 1)
  [[ "$(line_n 2)" == *"+10"* ]] || { echo "stacked 2: $(line_n 2)"; return 1; }
  [[ "$(line_n 2)" == *"-3"* ]] || { echo "stacked 2: $(line_n 2)"; return 1; }
  [[ "$(line_n 2)" == *"2h13m"* ]] || { echo "stacked 2: $(line_n 2)"; return 1; }
  [[ "$(line_n 2)" != *"\$1.25"* ]] || { echo "stacked 2: $(line_n 2)"; return 1; }

  # Default layout: adjacent dir and branch give the combined "on <branch>"
  # exactly once.
  write_conf
  run_statusline_env "$(repo_json)" "COLUMNS=200"
  local l1 count
  l1="$(line_n 1)"
  [[ "$l1" == *"on mybranch"* ]] || [[ "$l1" == *"on ↱ mybranch"* ]] || { echo "attached: $l1"; return 1; }
  count="$(printf '%s' "$l1" | grep -o 'mybranch' | grep -c '')"
  [ "$count" -eq 1 ]

  # Placed apart, the branch renders without an orphan " on ".
  write_conf 'line1="branch"' 'line2="dir"'
  run_statusline_env "$(repo_json)" "COLUMNS=200"
  [[ "$(line_n 1)" == *"mybranch"* ]] || { echo "apart: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" != *" on "* ]] || { echo "apart: $(line_n 1)"; return 1; }
}

@test "activity token can be placed on line 1 alongside metrics" {
  require_node
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  local tr_file="${TEST_HOME}/t.jsonl"; printf '{"x":1}\n' > "$tr_file"
  printf '%s {"activity":"ACT_MARKER"}\n' "$(date +%s)" \
    > "${TEST_HOME}/.claude/.statusline-activity-cache"
  write_conf 'line1="activity model"' 'line2="dir"'
  run_statusline_env "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"transcript_path\":\"${tr_file}\"}" "COLUMNS=120"
  [[ "$(line_n 1)" == *"ACT_MARKER"* ]] || { echo "1: $(line_n 1)"; return 1; }
  [[ "$(line_n 1)" == *"Opus"* ]]
}
