#!/usr/bin/env bats
#
# install.sh rewrites the user's settings.json. Whatever it can't read exactly
# it must leave alone, byte for byte, and say what to add by hand.

load test_helper

setup_install() {
  command -v node > /dev/null 2>&1 || skip "node not available"
  command -v curl > /dev/null 2>&1 || skip "curl not available"
  SETTINGS="${TEST_HOME}/.claude/settings.json"
  local root="$REPO_ROOT"
  if command -v cygpath > /dev/null 2>&1; then root="/$(cygpath -m "$root")"; fi
  export STATUSLINE_REPO_RAW="file://${root}"
  # A Claude Code new enough for every settings step to run.
  mkdir -p "${TEST_HOME}/bin"
  printf '#!/usr/bin/env bash\necho 2.1.999\n' > "${TEST_HOME}/bin/claude"
  chmod +x "${TEST_HOME}/bin/claude"
  # Small systems have no cmp, so the installer has to do without it.
  broken_command cmp
}

# A command that the installer finds and that does not work.
broken_command() {
  printf '#!/usr/bin/env bash\nexit 127\n' > "${TEST_HOME}/bin/$1"
  chmod +x "${TEST_HOME}/bin/$1"
}

same_file() { [ -f "$1" ] && [ -f "$2" ] && [ "$(cksum < "$1")" = "$(cksum < "$2")" ]; }

install_bar() {
  run env HOME="$TEST_HOME" USERPROFILE="$TEST_HOME" PATH="${TEST_HOME}/bin:${PATH}" \
    bash "${REPO_ROOT}/install.sh"
  echo "$output"
  [ "$status" -eq 0 ]
}

backups() { find "${TEST_HOME}/.claude" -name 'settings.json.backup-*' | wc -l | tr -d ' '; }

# The installer leaves the file as it is, keeps no copy and doesn't stop. Each
# line returns by itself: called with `||` after it, bash no longer stops at a
# check that fails.
assert_untouched() {
  cp "$SETTINGS" "${TEST_HOME}/before" || return 1
  install_bar || return 1
  same_file "${TEST_HOME}/before" "$SETTINGS" || return 1
  [ "$(backups)" -eq 0 ] || return 1
  [[ "$output" == *"Done!"* ]] || return 1
  [[ "$output" != *"at JSON.parse"* ]] || return 1
}

@test "settings.json with accents and emoji keeps them, and a copy is made" {
  setup_install
  printf '{"permissions":{"deny":["Read(C:/Users/José/**)","Edit(日本/😀)"]}}\n' > "$SETTINGS"
  cp "$SETTINGS" "${TEST_HOME}/before"
  install_bar
  LC_ALL=C grep -qF 'Read(C:/Users/José/**)' "$SETTINGS"
  LC_ALL=C grep -qF 'Edit(日本/😀)' "$SETTINGS"
  grep -q '"statusLine"' "$SETTINGS"
  [ "$(backups)" -eq 1 ]
  same_file "${TEST_HOME}/before" "${TEST_HOME}"/.claude/settings.json.backup-*
}

@test "a second install changes nothing in settings.json and leaves no copy" {
  setup_install
  printf '{"a":1}\n' > "$SETTINGS"
  install_bar
  rm -f "${TEST_HOME}"/.claude/settings.json.backup-*
  assert_untouched
}

@test "the copy of settings.json stays when the installer can't compare it" {
  setup_install
  broken_command cksum
  printf '{"a":1}\n' > "$SETTINGS"
  install_bar
  grep -q '"statusLine"' "$SETTINGS"
  [ "$(backups)" -eq 1 ]
}

# Node 8 has TextDecoder in util only. A good file must not be blamed for that.
@test "a node without a global TextDecoder can still update settings.json" {
  setup_install
  printf '{"a":"é"}\n' > "$SETTINGS"
  printf 'delete global.TextDecoder;\n' > "${TEST_HOME}/old-node.js"
  local js="${TEST_HOME}/old-node.js"
  if command -v cygpath > /dev/null 2>&1; then js="$(cygpath -m "$js")"; fi
  export NODE_OPTIONS="--require ${js}"
  install_bar
  unset NODE_OPTIONS
  grep -q '"a": "é"' "$SETTINGS"
  grep -q '"statusLine"' "$SETTINGS"
}

@test "settings.json that is not UTF-8 is left alone" {
  setup_install
  printf '{"permissions":{"deny":["Read(C:/Users/Jos\351/**)"]}}\n' > "$SETTINGS"
  assert_untouched
  [[ "$output" == *"Could not update settings automatically"* ]] || return 1
  [[ "$output" == *'"statusLine": {'* ]]
}

# With a statusLine already there, the later steps (add refreshInterval, fix
# old commands, remove the old agent rows entry) are the ones that would write.
@test "the later steps leave a file that is not UTF-8 alone too" {
  setup_install
  printf '{"a":"\351","statusLine":{"type":"command","command":"x"},"subagentStatusLine":{"type":"command","command":"node ~/.claude/statusline-subagent.js"}}\n' > "$SETTINGS"
  assert_untouched
  # The same file in UTF-8 is changed by them.
  printf '{"a":"é","statusLine":{"type":"command","command":"bash %s/.claude/statusline-command.sh"},"subagentStatusLine":{"type":"command","command":"node ~/.claude/statusline-subagent.js"}}\n' "$TEST_HOME" > "$SETTINGS"
  install_bar
  grep -q '"a": "é"' "$SETTINGS"
  grep -q '"refreshInterval": 60' "$SETTINGS"
  ! grep -q 'subagentStatusLine' "$SETTINGS"
}

@test "settings.json that is not plain JSON is left alone, and the install goes on" {
  setup_install
  for text in '{"a":1, // note\n"b":2}' '{"a":1,}' '' '[]' 'null'; do
    printf "$text" > "$SETTINGS"
    assert_untouched || { echo "with: $text" >&2; return 1; }
    [[ "$output" == *"Could not update settings automatically"* ]] || return 1
  done
}

@test "a byte-order mark in settings.json is no obstacle" {
  setup_install
  printf '\357\273\277{"a":"é"}\n' > "$SETTINGS"
  install_bar
  node -e 'const d = JSON.parse(require("fs").readFileSync(0, "utf8")); if (d.a !== "é" || !d.statusLine) process.exit(1)' < "$SETTINGS"
}

@test "an install that stops at a bad download does not claim the new version" {
  setup_install
  install_bar
  echo 1.0.0 > "${TEST_HOME}/.claude/.statusline-version"
  cp "${TEST_HOME}/.claude/statusline-command.sh" "${TEST_HOME}/before"
  # A release whose script does not match its SHA256SUMS.
  mkdir -p "${TEST_HOME}/bad"
  cp "${REPO_ROOT}"/VERSION "${REPO_ROOT}"/SHA256SUMS "${REPO_ROOT}"/statusline* "${TEST_HOME}/bad/"
  echo "# changed" >> "${TEST_HOME}/bad/statusline-command.sh"
  local bad="${TEST_HOME}/bad"
  if command -v cygpath > /dev/null 2>&1; then bad="/$(cygpath -m "$bad")"; fi
  run env HOME="$TEST_HOME" USERPROFILE="$TEST_HOME" PATH="${TEST_HOME}/bin:${PATH}" \
    STATUSLINE_REPO_RAW="file://${bad}" bash "${REPO_ROOT}/install.sh"
  echo "$output"
  [ "$status" -ne 0 ]
  same_file "${TEST_HOME}/before" "${TEST_HOME}/.claude/statusline-command.sh"
  [ "$(cat "${TEST_HOME}/.claude/.statusline-version")" = "1.0.0" ]
}

@test "nested statusLine text still gets a top-level command" {
  setup_install
  echo '{"env":{"LABEL":"statusLine"}}' > "$SETTINGS"
  install_bar
  node -e 'if (!JSON.parse(require("fs").readFileSync(0)).statusLine.command) process.exit(1)' < "$SETTINGS"
}

# A local release without helpers or a template.
local_install() {
  local src="$TEST_HOME/release" d="$TEST_HOME/.claude"
  mkdir -p "$src"
  echo 9.9.9 > "$src/VERSION"
  echo new > "$src/statusline-command.sh"
  if [ "$1" = bash ]; then
    run env HOME="$TEST_HOME" STATUSLINE_REPO_RAW="$(file_url "$src")" bash "$REPO_ROOT/install.sh"
  else
    command -v pwsh || skip "pwsh unavailable"
    run pwsh -NoProfile -File "$REPO_ROOT/install.ps1" -SourceDir "$src" -TargetDir "$d"
  fi
  echo "$output"
}

missing_template() {
  local d="$TEST_HOME/.claude"
  echo old > "$d/statusline.conf.example"
  local_install "$1"
  [ "$status" = 0 ]
  grep -q old "$d/statusline.conf.example"
  [ ! -e "$d/statusline.conf" ]
  [ ! -e "$d/statusline-helper.js" ]
  [[ "$output" == *"/plugin marketplace add briansmith80/claude-code-status-bar"*"/plugin install status-bar-agent-rows@claude-code-status-bar"* ]]
}

missing_helper() {
  local d="$TEST_HOME/.claude"
  echo old > "$d/statusline-command.sh"
  echo old > "$d/statusline-helper.js"
  local_install "$1"
  [ "$status" != 0 ]
  grep -q old "$d/statusline-command.sh"
  grep -q old "$d/statusline-helper.js"
  ! grep -q 9.9.9 "$d/.statusline-version"
}

@test "bash first install skips stale template and prints both agent commands" {
  missing_template bash
}
@test "PowerShell first install skips stale template and prints both agent commands" {
  missing_template pwsh
}
@test "bash stops before replacing a script with a missing helper" {
  missing_helper bash
}
@test "PowerShell stops before replacing a script with a missing helper" {
  missing_helper pwsh
}

@test "PowerShell discards interrupted helper and template downloads without a manifest" {
  command -v pwsh || skip "pwsh unavailable"
  local d="$TEST_HOME/.claude" src="$TEST_HOME/release"
  mkdir "$src"
  echo 9.9.9 > "$src/VERSION"
  echo new > "$src/statusline-command.sh"
  sed '/^  if (\$SourceDir) {/a\
    if ($Name -like "*.js" -or $Name -like "*.example") { Set-Content $Dest partial; throw "interrupted" }
' "$REPO_ROOT/install.ps1" > "$TEST_HOME/partial.ps1"
  run pwsh -NoProfile -File "$TEST_HOME/partial.ps1" -SourceDir "$src" -TargetDir "$d"
  [ "$status" = 0 ]
  [ ! -e "$d/statusline-helper.js" ]
  [ ! -e "$d/statusline-subagent.js" ]
  [ ! -e "$d/statusline.conf.example" ]
  [ ! -e "$d/statusline.conf" ]
}
