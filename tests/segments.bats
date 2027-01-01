#!/usr/bin/env bats
#
# Segment rendering — directory, model, cost, vim mode, agent name,
# and the automatic 200k token warning.

load test_helper

@test "directory, model, cost, vim mode and agent name render; exceeds_200k_tokens adds nothing" {
  # exceeds_200k_tokens has no segment any more (long-context premium pricing
  # was retired). The made-up dir is rendered as a literal path.
  run_statusline_env '{"cwd":"/tmp/cc-test-dir","display_name":"Haiku","used_percentage":5,"total_cost_usd":1.23,"vim":{"mode":"NORMAL"},"agent":{"name":"my-agent"},"exceeds_200k_tokens":true}' "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_contains "/tmp/cc-test-dir"
  assert_plain_contains "Haiku"
  assert_plain_contains "\$1.23"
  assert_plain_contains "NORMAL"
  assert_plain_contains "my-agent"
  assert_plain_not_contains "200k+"
}

@test "cwd decoding: Windows and UNC backslashes, ~ for HOME (#75), and no cost segment without a cost" {
  # Claude Code sends Windows paths as valid JSON, escaping each separator as
  # "\\". The bar must decode it back to a single "\" instead of echoing the
  # doubled form. A non-existent path keeps it deterministic (no git runs).
  run_statusline '{"cwd":"C:\\Users\\dev\\my-project","model":{"display_name":"Opus"},"context_window":{"used_percentage":42}}'
  [ "$status" -eq 0 ]
  assert_plain_contains 'C:\Users\dev\my-project'
  assert_plain_not_contains 'C:\\Users'

  # No git parts for this one: git would look for the server for seconds.
  write_conf "show_branch=false" "show_dirty_count=false" "show_ahead_behind=false"
  # "\\\\server\\share" (JSON) -> "\\server\share". Guards the single-pass
  # decoder against off-by-one drift across adjacent escapes.
  run_statusline '{"cwd":"\\\\server\\share\\proj","model":{"display_name":"Opus"},"context_window":{"used_percentage":42}}'
  [ "$status" -eq 0 ]
  assert_plain_contains '\\server\share\proj'
  assert_plain_not_contains '\\\\server'

  write_conf
  # #75: cwd under HOME shows as ~/path with no stray backslash. This payload
  # has no total_cost_usd, so there is no dollar sign anywhere.
  run_statusline '{"cwd":"'"${TEST_HOME}"'/proj","display_name":"Sonnet","used_percentage":40}'
  [ "$status" -eq 0 ]
  assert_plain_contains "~/proj"
  assert_plain_not_contains '\~'
  assert_plain_not_contains "$"
}

# Finds a comma-decimal locale this machine has (printf rejects "0.5" under
# it), so the next test can run; it skips where none is installed.
comma_locale() {
  local loc
  for loc in fr_FR.UTF-8 de_DE.UTF-8 fr_CH.UTF-8 fr_FR.utf8 de_DE.utf8; do
    if ! LC_ALL="$loc" bash -c "printf '%.2f' 0.5" >/dev/null 2>&1; then
      REPLY=$loc; return 0
    fi
  done
  return 1
}

@test "cost rounds to 2 places under a comma-decimal LANG or LC_ALL (#75)" {
  comma_locale || skip "no comma-decimal locale installed"
  local loc="$REPLY"
  run_statusline_env '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"total_cost_usd":0.3072045}' "LANG=$loc"
  [ "$status" -eq 0 ]
  assert_plain_contains "\$0.31"
  assert_plain_not_contains "0.3072045"
  run_statusline_env '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"total_cost_usd":6.789}' "LC_ALL=$loc"
  [ "$status" -eq 0 ]
  assert_plain_contains "\$6.79"
}

@test "tokens segment shows small output counts exactly, not as 0k (v2.26.0)" {
  write_conf "show_tokens=true"
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40,"total_input_tokens":348210,"total_output_tokens":820}}'
  [ "$status" -eq 0 ]
  assert_plain_contains "348k in 820 out"
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40,"total_input_tokens":84000,"total_output_tokens":1234}}'
  assert_plain_contains "84k in 1.2k out"
}
