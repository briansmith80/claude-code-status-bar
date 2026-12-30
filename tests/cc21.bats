#!/usr/bin/env bats
#
# Claude Code 2.1.x schema — nested cost block, current_usage, Fable tier
# colour, effort / fast-mode segments, rate-limits scoping, ISO resets_at.

load test_helper

@test "2.1 schema: cost, current_usage, model name, effort, fast, PR and worktree fields, shown or hidden" {
  # One rich render. COLUMNS is wide so truncation can't hide anything.
  run_statusline_env '{"cwd":"/tmp","model":{"id":"claude-fable-5[1m]","display_name":"Fable 5"},"context_window":{"total_input_tokens":241334,"total_output_tokens":194,"context_window_size":1000000,"current_usage":{"input_tokens":2,"output_tokens":194,"cache_creation_input_tokens":3205,"cache_read_input_tokens":238127},"used_percentage":24,"remaining_percentage":76},"cost":{"total_cost_usd":1.25,"total_duration_ms":720000,"total_lines_added":10,"total_lines_removed":3},"effort":{"level":"xhigh"},"fast_mode":true,"pr":{"number":1234,"url":"https://github.com/x/y/pull/1234","review_state":"approved"},"workspace":{"current_dir":"/tmp","git_worktree":"feature-x"}}' "COLUMNS=400"
  # Nested cost block
  assert_plain_contains "\$1.25"
  assert_plain_contains "12m"
  assert_plain_contains "+10"
  assert_plain_contains "-3"
  # context_window with nested current_usage
  assert_plain_contains "24% of 1M"
  # model.id with its [1m] suffix never leaks
  assert_plain_contains "Fable 5"
  assert_plain_not_contains "claude-fable-5"
  assert_plain_not_contains "[1m]"
  # Fable gets the theme-aware purple tier colour
  [[ "$output" == *$'\x1b[38;5;141m'"◆ Fable 5"* ]] || { echo "no purple on Fable: $output"; return 1; }
  assert_plain_contains "eff:xhigh"
  assert_plain_contains "⚡ fast"
  assert_plain_contains "PR #1234"
  # workspace.git_worktree drives the worktree segment as a fallback
  assert_plain_contains "feature-x"

  # The redundant " context" is stripped from the model name, the worktree
  # block wins over workspace.git_worktree, and no pr block means no PR.
  run_statusline_env '{"cwd":"/tmp","model":{"display_name":"Opus 4.8 (1M context)"},"context_window":{"used_percentage":40},"worktree":{"name":"hotfix"},"workspace":{"current_dir":"/tmp","git_worktree":"feature-x"}}' "COLUMNS=400"
  assert_plain_contains "Opus 4.8 (1M)"
  assert_plain_not_contains "context"
  assert_plain_contains "hotfix"
  assert_plain_not_contains "feature-x"
  assert_plain_not_contains "PR #"

  # Mythos maps to the Fable tier colour
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Mythos 5"},"context_window":{"used_percentage":40}}'
  [[ "$output" == *$'\x1b[38;5;141m'* ]] || { echo "no purple on Mythos: $output"; return 1; }

  # show_effort=false, show_pr=false, fast_mode false
  write_conf "show_effort=false" "show_pr=false"
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Fable 5"},"context_window":{"used_percentage":40},"effort":{"level":"xhigh"},"fast_mode":false,"pr":{"number":1234,"review_state":"pending"}}'
  assert_plain_contains "Fable 5"
  assert_plain_not_contains "eff:xhigh"
  assert_plain_not_contains "fast"
  assert_plain_not_contains "PR #"
}

@test "rate_limits: only its own block is read, and an ISO-8601 resets_at parses" {
  local now; now=$(date +%s)
  # five_hour outside rate_limits is ignored
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"debug\":{\"five_hour\":{\"used_percentage\":99,\"resets_at\":$((now+3600))}},\"rate_limits\":{\"five_hour\":{\"used_percentage\":42,\"resets_at\":$((now+3600))}}}"
  assert_plain_contains "42%"
  assert_plain_not_contains "99%"
  # ISO-8601 resets_at still yields a reset label
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"rate_limits":{"five_hour":{"used_percentage":42,"resets_at":"2099-01-01T12:00:00Z"}}}'
  assert_plain_contains "42%"
  assert_plain_contains "5hr ("
}

@test "usage labels: countdown by default and when set, clock opts back to the reset moment" {
  local now; now=$(date +%s)
  # Countdown is the default when usage_label is unset. 2h20m plus a 45s
  # buffer so the label stays 2h20m while the test runs.
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"rate_limits\":{\"five_hour\":{\"used_percentage\":42,\"resets_at\":$((now + 2*3600 + 20*60 + 45))}}}"
  assert_plain_contains "5hr (2h20m)"

  # Set explicitly, with days and hours on the weekly bar. usage_forecast=false
  # isolates the countdown FORMAT: 71% this far into the week is over an even
  # pace, which would otherwise swap in the ▲ forecast.
  write_conf "usage_label=countdown" "usage_forecast=false"
  now=$(date +%s)
  run_statusline_env "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"rate_limits\":{\"five_hour\":{\"used_percentage\":42,\"resets_at\":$((now + 2*3600 + 20*60 + 45))},\"seven_day\":{\"used_percentage\":71,\"resets_at\":$((now + 3*86400 + 4*3600 + 600))}}}" "COLUMNS=200"
  assert_plain_contains "5hr (2h20m)"
  assert_plain_contains "wk (3d4h)"

  write_conf "usage_label=clock"
  now=$(date +%s)
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"rate_limits\":{\"five_hour\":{\"used_percentage\":42,\"resets_at\":$((now + 2*3600 + 20*60))}}}"
  assert_plain_contains "5hr ("
  assert_plain_not_contains "2h20m"
}

@test "burn-rate forecast: ▲ only when over an even pace, and never with usage_forecast=false" {
  local now; now=$(date +%s)
  # 60% used only ~1h into a 5h window (resets in 4h) -> on track to hit the
  # limit well before reset, so the countdown becomes a ▲ forecast.
  local over="{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":10},\"rate_limits\":{\"five_hour\":{\"used_percentage\":60,\"resets_at\":$((now + 4*3600))}}}"
  run_statusline "$over"
  assert_plain_contains "5hr (▲"

  # 10% used ~1h into a 5h window -> you'll reset long before the limit.
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":10},\"rate_limits\":{\"five_hour\":{\"used_percentage\":10,\"resets_at\":$((now + 4*3600))}}}"
  assert_plain_contains "5hr ("
  assert_plain_not_contains "5hr (▲"

  # Two minutes have to pass before there is a pace: 2% after one says nothing.
  run_statusline "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":10},\"rate_limits\":{\"five_hour\":{\"used_percentage\":2,\"resets_at\":$(( $(date +%s) + 5*3600 - 60 ))}}}"
  assert_plain_contains "5hr (4h5"
  assert_plain_not_contains "▲"

  write_conf "usage_forecast=false"
  run_statusline "$over"
  assert_plain_contains "5hr ("
  assert_plain_not_contains "5hr (▲"
}
