#!/usr/bin/env bats
#
# Context-window size formatting and progress-bar fill behaviour.

load test_helper

@test "200,000 token window renders as 'of 200k'" {
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":50,"context_window_size":200000}}'
  [ "$status" -eq 0 ]
  assert_plain_contains "of 200k"
}

@test "1,000,000 token window renders as 'of 1M'" {
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":50,"context_window_size":1000000}}'
  [ "$status" -eq 0 ]
  assert_plain_contains "of 1M"
}

@test "1,500,000 token window renders as 'of 1.5M'" {
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":50,"context_window_size":1500000}}'
  [ "$status" -eq 0 ]
  assert_plain_contains "of 1.5M"
}

@test "0% usage shows zero filled blocks" {
  run_statusline '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":0,"total_cost_usd":0.10}'
  [ "$status" -eq 0 ]
  local plain
  plain="$(strip_ansi "$output")"
  local count
  count="$(printf '%s' "$plain" | grep -o '█' | wc -l | tr -d ' ')"
  [ "$count" -eq 0 ]
  assert_plain_contains "0%"
}

@test "100% usage shows 10 filled blocks at default bar_width=10" {
  run_statusline '{"cwd":"/tmp","display_name":"Sonnet","used_percentage":100,"total_cost_usd":0.10}'
  [ "$status" -eq 0 ]
  local plain
  plain="$(strip_ansi "$output")"
  local count
  count="$(printf '%s' "$plain" | grep -o '█' | wc -l | tr -d ' ')"
  [ "$count" -eq 10 ]
  assert_plain_contains "100%"
}

# ── Auto-compact awareness (v2.6.0) ──────────────────────────

@test "context bar shows the auto-compact marker on a 200k window" {
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":50,"context_window_size":200000,"total_input_tokens":100000}}'
  local plain
  plain="$(strip_ansi "$output")"
  [[ "$plain" == *"│"* ]]
}

@test "auto warning fires within 20k tokens of the compact point" {
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":74,"context_window_size":200000,"total_input_tokens":148000}}'
  assert_plain_contains "▲"
}

@test "no auto warning while comfortably below the compact point" {
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":70,"context_window_size":200000,"total_input_tokens":140000}}'
  assert_plain_not_contains "▲"
}

@test "1M window does not warn at 80% raw usage (old fixed threshold)" {
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Fable 5"},"context_window":{"used_percentage":80,"context_window_size":1000000,"total_input_tokens":800000}}'
  assert_plain_not_contains "▲"
}

@test "CLAUDE_CODE_AUTO_COMPACT_WINDOW moves the marker and warning" {
  run_statusline_env '{"cwd":"/tmp","model":{"display_name":"Fable 5"},"context_window":{"used_percentage":15,"context_window_size":1000000,"total_input_tokens":150000}}' "CLAUDE_CODE_AUTO_COMPACT_WINDOW=200000"
  assert_plain_contains "▲"
}

# 15% of a 1M window: warns only when the compact window is far below 1M.
acw_json() {
  echo '{"cwd":"/tmp","model":{"display_name":"Fable 5"},"context_window":{"used_percentage":15,"context_window_size":1000000,"total_input_tokens":150000}}'
}

@test "autoCompactWindow in settings.json moves the warning, and an edit is picked up" {
  printf '{\n  "autoCompactWindow": 200000\n}\n' > "${TEST_HOME}/.claude/settings.json"
  sleep 1                                 # so the remembered answer is newer than the file
  run_statusline "$(acw_json)"
  assert_plain_contains "▲"
  run_statusline "$(acw_json)"            # answered from the remembered value
  assert_plain_contains "▲"
  sleep 1
  printf '{\n  "autoCompactWindow": 900000\n}\n' > "${TEST_HOME}/.claude/settings.json"
  run_statusline "$(acw_json)"
  assert_plain_not_contains "▲"
}

@test "settings.json is not read again while it is unchanged" {
  printf '{\n  "autoCompactWindow": 200000\n}\n' > "${TEST_HOME}/.claude/settings.json"
  sleep 1
  # An earlier render's answer, stamped with the file's own time. A different
  # number here shows which of the two the render used.
  printf '900000\n' > "${TEST_HOME}/.claude/.statusline-compact-cache"
  touch -r "${TEST_HOME}/.claude/settings.json" "${TEST_HOME}/.claude/.statusline-compact-cache"
  run_statusline "$(acw_json)"
  assert_plain_not_contains "▲"
}

@test "a settings.json without autoCompactWindow is remembered too" {
  printf '{\n  "theme": "dark"\n}\n' > "${TEST_HOME}/.claude/settings.json"
  sleep 1
  run_statusline "$(acw_json)"
  assert_plain_not_contains "▲"
  [ "$(cat "${TEST_HOME}/.claude/.statusline-compact-cache")" = "none" ]
  run_statusline "$(acw_json)"
  assert_plain_not_contains "▲"
}

@test "an older settings.json moved into place is read, not answered from memory" {
  printf '{\n  "autoCompactWindow": 200000\n}\n' > "${TEST_HOME}/.claude/settings.json"
  sleep 1
  run_statusline "$(acw_json)"
  assert_plain_contains "▲"
  # A backup from last year, restored with its old date (mv, cp -p).
  printf '{\n  "autoCompactWindow": 900000\n}\n' > "${TEST_HOME}/old-settings.json"
  touch -t 202501010000 "${TEST_HOME}/old-settings.json"
  mv -f "${TEST_HOME}/old-settings.json" "${TEST_HOME}/.claude/settings.json"
  run_statusline "$(acw_json)"
  assert_plain_not_contains "▲"
}

@test "an edit while settings.json is being read is not missed" {
  printf '{\n  "autoCompactWindow": 200000\n}\n' > "${TEST_HOME}/.claude/settings.json"
  sleep 1
  # A touch that saves a new settings.json just before it does its work: the
  # edit lands after the render has read the file.
  mkdir -p "${TEST_HOME}/edit"
  cat > "${TEST_HOME}/edit/touch" <<SHIM
#!/bin/bash
echo x >> "${TEST_HOME}/edits.log"
echo '{ "autoCompactWindow": 900000 }' > "${TEST_HOME}/.claude/settings.json"
exec "$(command -v touch)" "\$@"
SHIM
  chmod +x "${TEST_HOME}/edit/touch"
  run_statusline_env "$(acw_json)" "PATH=${TEST_HOME}/edit:${PATH}"
  [ -s "${TEST_HOME}/edits.log" ]         # the edit did happen
  run_statusline "$(acw_json)"
  assert_plain_not_contains "▲"
}

@test "no answer is kept for a settings.json that is not older than the answer" {
  # Dated ahead of the clock: nothing written now can be told apart from an
  # edit made in the same moment, so the file is read on every render.
  printf '{\n  "autoCompactWindow": 200000\n}\n' > "${TEST_HOME}/.claude/settings.json"
  touch -t "$(( $(date +%Y) + 1 ))01010000" "${TEST_HOME}/.claude/settings.json"
  run_statusline "$(acw_json)"
  assert_plain_contains "▲"
  [ ! -e "${TEST_HOME}/.claude/.statusline-compact-cache" ]
}

@test "DISABLE_AUTO_COMPACT removes the marker and falls back to the 80% rule" {
  run_statusline_env '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":70,"context_window_size":200000,"total_input_tokens":140000}}' "DISABLE_AUTO_COMPACT=1"
  local plain
  plain="$(strip_ansi "$output")"
  [[ "$plain" != *"│"* ]]
  assert_plain_not_contains "▲"
}

@test "numeric context_warn_threshold keeps the legacy raw-percentage rule" {
  write_conf "context_warn_threshold=60"
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":65,"context_window_size":200000}}'
  assert_plain_contains "▲"
}
