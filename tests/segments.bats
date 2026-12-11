#!/usr/bin/env bats
#
# Segment rendering — directory, model, cost, vim mode, agent name,
# and the automatic 200k token warning.

load test_helper

@test "working directory shows" {
  # Use the sandbox HOME so the dir is rendered as a literal path.
  run_statusline '{"cwd":"/tmp/cc-test-dir","display_name":"Sonnet","used_percentage":10,"total_cost_usd":0.10}'
  [ "$status" -eq 0 ]
  assert_plain_contains "/tmp/cc-test-dir"
}

@test "Windows cwd: JSON-escaped backslashes decode to single backslashes" {
  # Claude Code sends Windows paths as valid JSON, escaping each separator as
  # "\\". The bar must decode it back to a single "\" instead of echoing the
  # doubled form. A non-existent path keeps it deterministic (no git runs).
  run_statusline '{"cwd":"C:\\Users\\dev\\my-project","model":{"display_name":"Opus"},"context_window":{"used_percentage":42}}'
  [ "$status" -eq 0 ]
  assert_plain_contains 'C:\Users\dev\my-project'
  assert_plain_not_contains 'C:\\Users'
}

@test "UNC-style cwd with consecutive backslashes decodes correctly" {
  # "\\\\server\\share" (JSON) -> "\\server\share". Guards the single-pass
  # decoder against off-by-one drift across adjacent escapes.
  run_statusline '{"cwd":"\\\\server\\share\\proj","model":{"display_name":"Opus"},"context_window":{"used_percentage":42}}'
  [ "$status" -eq 0 ]
  assert_plain_contains '\\server\share\proj'
  assert_plain_not_contains '\\\\server'
}

@test "model name appears" {
  run_statusline '{"cwd":"/tmp","display_name":"Haiku","used_percentage":5,"total_cost_usd":0.01}'
  [ "$status" -eq 0 ]
  assert_plain_contains "Haiku"
}

@test "cost segment appears when total_cost_usd is non-zero" {
  run_statusline '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"total_cost_usd":1.23}'
  [ "$status" -eq 0 ]
  assert_plain_contains "\$1.23"
}

@test "cwd under HOME shows as ~/path with no stray backslash (#75)" {
  run_statusline '{"cwd":"'"${TEST_HOME}"'/proj","display_name":"Sonnet","used_percentage":40}'
  [ "$status" -eq 0 ]
  assert_plain_contains "~/proj"
  assert_plain_not_contains '\~'
}

# Finds a comma-decimal locale this machine has (printf rejects "0.5" under
# it), so the next two tests can run; they skip where none is installed.
comma_locale() {
  local loc
  for loc in fr_FR.UTF-8 de_DE.UTF-8 fr_CH.UTF-8 fr_FR.utf8 de_DE.utf8; do
    if ! LC_ALL="$loc" bash -c "printf '%.2f' 0.5" >/dev/null 2>&1; then
      REPLY=$loc; return 0
    fi
  done
  return 1
}

@test "cost rounds to 2 places under a comma-decimal LANG (#75)" {
  comma_locale || skip "no comma-decimal locale installed"
  run_statusline_env '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"total_cost_usd":0.3072045}' "LANG=$REPLY"
  [ "$status" -eq 0 ]
  assert_plain_contains "\$0.31"
  assert_plain_not_contains "0.3072045"
}

@test "cost rounds to 2 places under a comma-decimal LC_ALL (#75)" {
  comma_locale || skip "no comma-decimal locale installed"
  run_statusline_env '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"total_cost_usd":6.789}' "LC_ALL=$REPLY"
  [ "$status" -eq 0 ]
  assert_plain_contains "\$6.79"
}

@test "cost segment hidden when total_cost_usd is absent" {
  run_statusline '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40}'
  [ "$status" -eq 0 ]
  # No dollar sign anywhere in the plain output
  assert_plain_not_contains "$"
}

@test "vim mode segment renders when vim.mode is present" {
  run_statusline '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"vim":{"mode":"NORMAL"}}'
  [ "$status" -eq 0 ]
  assert_plain_contains "NORMAL"
}

@test "agent name segment renders when agent.name is present" {
  run_statusline '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"agent":{"name":"my-agent"}}'
  [ "$status" -eq 0 ]
  assert_plain_contains "my-agent"
}

@test "exceeds_200k_tokens no longer renders a segment (long-context premium pricing was retired)" {
  run_statusline '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"exceeds_200k_tokens":true}'
  [ "$status" -eq 0 ]
  assert_plain_not_contains "200k+"
}

@test "tokens segment shows small output counts exactly, not as 0k (v2.26.0)" {
  write_conf "show_tokens=true"
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40,"total_input_tokens":348210,"total_output_tokens":820}}'
  [ "$status" -eq 0 ]
  assert_plain_contains "348k in 820 out"
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40,"total_input_tokens":84000,"total_output_tokens":1234}}'
  assert_plain_contains "84k in 1.2k out"
}
