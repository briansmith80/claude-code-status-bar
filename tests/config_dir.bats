#!/usr/bin/env bats
#
# CLAUDE_CONFIG_DIR support (issue #72):
#   - when set, statusline.conf (and every other file) is read from it
#   - when unset, ~/.claude stays the default
#   - a trailing slash on the value is harmless

load test_helper

JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":42}}'

@test "CLAUDE_CONFIG_DIR: statusline.conf is read from the configured dir" {
  local cfg="${TEST_HOME}/custom-config"
  mkdir -p "$cfg"
  printf 'show_model=false\n' > "${cfg}/statusline.conf"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${cfg}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"
}

@test "CLAUDE_CONFIG_DIR: ~/.claude/statusline.conf is ignored when the var is set" {
  local cfg="${TEST_HOME}/custom-config"
  mkdir -p "$cfg"
  write_conf "show_model=false"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${cfg}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_contains "Opus"
}

@test "CLAUDE_CONFIG_DIR unset: ~/.claude/statusline.conf still applies" {
  write_conf "show_model=false"
  run_statusline_env "$JSON" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"
}

@test "CLAUDE_CONFIG_DIR with a trailing slash still finds statusline.conf" {
  local cfg="${TEST_HOME}/custom-config"
  mkdir -p "$cfg"
  printf 'show_model=false\n' > "${cfg}/statusline.conf"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${cfg}/" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"
}

@test "CLAUDE_CONFIG_DIR: --dump-config reports the configured conf path" {
  local cfg="${TEST_HOME}/custom-config"
  mkdir -p "$cfg"
  printf 'show_model=false\n' > "${cfg}/statusline.conf"
  run env CLAUDE_CONFIG_DIR="$cfg" HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" --dump-config
  [[ "$output" == *"show_model=false"* ]]
}

@test "CLAUDE_CONFIG_DIR without an install or conf keeps the ~/.claude install" {
  # Multi-profile: a second profile dir whose settings.json still runs the
  # ~/.claude install. Its conf must keep applying.
  local cfg="${TEST_HOME}/second-profile"
  mkdir -p "$cfg"
  : > "${TEST_HOME}/.claude/statusline-command.sh"
  write_conf "show_model=false"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${cfg}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"
}

@test "CLAUDE_CONFIG_DIR with its own install wins over the ~/.claude install" {
  local cfg="${TEST_HOME}/custom-config"
  mkdir -p "$cfg"
  : > "${TEST_HOME}/.claude/statusline-command.sh"
  : > "${cfg}/statusline-command.sh"
  write_conf "show_model=false"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${cfg}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_contains "Opus"
}
