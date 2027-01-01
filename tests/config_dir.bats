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

wizard_block() {
  awk -v n="$2" '/^```bash/{++i; next} /^```/{if(i==n) exit} i==n' "$REPO_ROOT/commands/$1.md"
}

@test "setup stops on missing plugin or failed copy and records the version last" {
  local profile="$TEST_HOME/my profile" plugin
  plugin="$profile/plugins/cache/claude-code-status-bar/claude-code-status-bar/1"
  mkdir -p "$profile"
  export CLAUDE_CONFIG_DIR="$profile" HOME="$TEST_HOME"
  run bash -c "$(wizard_block setup 1)"
  [ "$status" != 0 ]
  [ ! -e "$profile/statusline-command.sh" ]
  mkdir -p "$plugin"
  echo 3.1.0 > "$plugin/VERSION"
  echo new > "$plugin/statusline-command.sh"
  echo template > "$plugin/statusline.conf.example"
  run bash -c 'cp() { case "$1" in *example) return 1 ;; esac; command cp "$@"; }
'"$(wizard_block setup 1)"
  [ "$status" != 0 ]
  [ ! -e "$profile/.statusline-version" ]
  run bash -c "$(wizard_block setup 1)"
  [ "$status" = 0 ]
  grep -q new "$profile/statusline-command.sh"
  grep -q 3.1.0 "$profile/.statusline-version"
}

@test "wizard commands use the selected profile with spaces in fresh shells" {
  export CLAUDE_CONFIG_DIR="$TEST_HOME/my profile" HOME="$TEST_HOME"
  mkdir "$CLAUDE_CONFIG_DIR"
  echo 'echo "selected $1"' > "$CLAUDE_CONFIG_DIR/statusline-command.sh"
  run bash -c "$(wizard_block setup 2)"
  [[ "$output" == *'Command: bash "'*'/my profile/statusline-command.sh"'* ]] || return 1
  run bash -c "$(wizard_block setup 3)"
  [[ "$output" == *selected* ]] || return 1
  run bash -c "$(wizard_block configure 2)"
  [ "$output" = "selected --demo" ]
  ! grep -F '~/.claude/statusline.conf' "$REPO_ROOT"/commands/{setup,configure}.md
}
