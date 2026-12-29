#!/usr/bin/env bats
#
# The hint for the moving bars add-on (show_mod_hint): "new: moving bars" for one
# week on a Claude Code that can run the add-on, and never where it was used.

load test_helper

NEW_JSON='{"cwd":"/tmp","version":"2.1.358","model":{"display_name":"Opus"},"session_id":"abcd1234"}'
OLD_JSON='{"cwd":"/tmp","version":"2.1.357","model":{"display_name":"Opus"},"session_id":"abcd1234"}'
NO_VERSION_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"session_id":"abcd1234"}'

stamp() { printf '%s' "${TEST_HOME}/.claude/.statusline-mod-hint"; }

@test "mod hint: shows on a Claude Code that can run the add-on, and notes when it first did" {
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]]
  [ -f "$(stamp)" ]
  local first; first=$(cat "$(stamp)")
  [ "$first" -le "$(date +%s)" ]
  [ "$first" -gt "$(( $(date +%s) - 120 ))" ]
  # The next render keeps that time.
  run_statusline "$NEW_JSON"
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]]
  [ "$(cat "$(stamp)")" = "$first" ]
}

@test "mod hint: not on an older Claude Code, nor where the version is not told" {
  run_statusline "$OLD_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
  run_statusline "$NO_VERSION_JSON"
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
  # Nobody saw it, so the week has not started.
  [ ! -e "$(stamp)" ]
}

@test "mod hint: gone after a week, and with a clock that was set back" {
  printf '%s\n' "$(( $(date +%s) - 604800 - 5 ))" > "$(stamp)"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
  printf '%s\n' "$(( $(date +%s) - 604800 + 600 ))" > "$(stamp)"
  run_statusline "$NEW_JSON"
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]]
  printf '%s\n' "$(( $(date +%s) + 3600 ))" > "$(stamp)"
  run_statusline "$NEW_JSON"
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
}

@test "mod hint: a file that holds no time starts the week again" {
  printf 'not a time\n' > "$(stamp)"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]]
  [[ "$(cat "$(stamp)")" =~ ^[0-9]+$ ]]
}

@test "mod hint: show_mod_hint=false switches it off, and nothing is written" {
  echo "show_mod_hint=false" > "${TEST_HOME}/.claude/statusline.conf"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
  [ ! -e "$(stamp)" ]
}

@test "mod hint: never where the add-on was used" {
  mkdir -p "${TEST_HOME}/.claude/plugins/store"
  : > "${TEST_HOME}/.claude/plugins/store/status-bar-moving-bars_claude-code-status-bar-0123456789ab.json"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
  [ ! -e "$(stamp)" ]
}

@test "mod hint: never while the add-on draws above the message box" {
  STATUSLINE_ABOVE="abcd1234 usage_5h" run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
  [ ! -e "$(stamp)" ]
}

@test "mod hint: it is a link to the notes, unless links are off, and plain without icons" {
  run_statusline "$NEW_JSON"
  [[ "$output" == *"]8;;https://github.com/briansmith80/claude-code-status-bar#already-use-the-status-bar"* ]]
  [[ "$(strip_ansi "$output")" == *"✦ new: moving bars"* ]]
  printf 'pr_link=false\nuse_icons=false\n' > "${TEST_HOME}/.claude/statusline.conf"
  run_statusline "$NEW_JSON"
  [[ "$output" != *"]8;;"* ]]
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]]
  [[ "$(strip_ansi "$output")" != *"✦"* ]]
}

@test "mod hint: the first part to go in a narrow window" {
  COLUMNS=30 run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
  [[ "$(strip_ansi "$output")" == *"Opus"* ]]
}

@test "mod hint: --demo has none, --dump-config tells the setting, --uninstall takes the file" {
  run bash -c "HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --demo"
  [[ "$output" != *"moving bars"* ]]
  run bash -c "HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --dump-config"
  [[ "$output" == *"show_mod_hint=true"* ]]
  : > "$(stamp)"
  run bash -c "printf 'y\nn\n' | HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --uninstall"
  [ "$status" -eq 0 ]
  [ ! -e "$(stamp)" ]
}

@test "mod hint: both installers and the wizard name the add-on's install line" {
  local line="/plugin install status-bar-moving-bars@claude-code-status-bar"
  grep -qF "$line" "${REPO_ROOT}/install.sh"
  grep -qF "$line" "${REPO_ROOT}/install.ps1"
  grep -qF "$line" "${REPO_ROOT}/commands/configure.md"
  # And the marketplace has it under that name.
  grep -q '"name": "status-bar-moving-bars"' "${REPO_ROOT}/.claude-plugin/marketplace.json"
  grep -q '"name": "claude-code-status-bar"' "${REPO_ROOT}/.claude-plugin/marketplace.json"
}
