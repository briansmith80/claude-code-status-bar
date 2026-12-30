#!/usr/bin/env bats
#
# CLAUDE_CONFIG_DIR support (issue #72):
#   - when set, statusline.conf (and every other file) is read from it
#   - when unset, ~/.claude stays the default
#   - a trailing slash on the value is harmless

load test_helper

JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":42}}'

@test "CLAUDE_CONFIG_DIR: statusline.conf is read from it, trailing slash or not, and --dump-config shows it" {
  local cfg="${TEST_HOME}/custom-config"
  mkdir -p "$cfg"
  printf 'show_model=false\n' > "${cfg}/statusline.conf"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${cfg}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${cfg}/" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"
  run env CLAUDE_CONFIG_DIR="$cfg" HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" --dump-config
  [[ "$output" == *"show_model=false"* ]] || { echo "--dump-config: $output"; return 1; }
}

@test "CLAUDE_CONFIG_DIR: which of its conf and the ~/.claude one applies" {
  local bare="${TEST_HOME}/bare-config" second="${TEST_HOME}/second-profile" own="${TEST_HOME}/custom-config"
  mkdir -p "$bare" "$second" "$own"
  write_conf "show_model=false"

  # Unset: ~/.claude/statusline.conf applies.
  run_statusline_env "$JSON" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"

  # Set, and ~/.claude has no install: the ~/.claude conf is ignored.
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${bare}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_contains "Opus"

  # Multi-profile: a second profile dir without an install or conf, whose
  # settings.json still runs the ~/.claude install. Its conf must keep applying.
  : > "${TEST_HOME}/.claude/statusline-command.sh"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${second}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_not_contains "Opus"

  # A dir with its own install wins over the ~/.claude install.
  : > "${own}/statusline-command.sh"
  run_statusline_env "$JSON" "CLAUDE_CONFIG_DIR=${own}" "COLUMNS=200"
  [ "$status" -eq 0 ]
  assert_plain_contains "Opus"
}
