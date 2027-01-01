#!/usr/bin/env bats
#
# install.sh asks at its end whether to add the moving bars. It may only ask
# where a person can answer, and an answer it can't get counts as no.

load test_helper

setup_ask() {
  command -v curl > /dev/null 2>&1 || skip "curl not available"
  local root="$REPO_ROOT"
  if command -v cygpath > /dev/null 2>&1; then root="/$(cygpath -m "$root")"; fi
  export STATUSLINE_REPO_RAW="file://${root}"
  unset CI CLAUDECODE STATUSLINE_MOVING_BARS
  CALLS="${TEST_HOME}/calls"; TTY="${TEST_HOME}/tty"
  mkdir -p "${TEST_HOME}/bin"
  claude_is 2.1.999 0
}

# A Claude Code of version $1 that writes down what it is asked. The first $2
# installs fail.
claude_is() {
  printf '%s\n' '#!/usr/bin/env bash' "if [ \"\$1\" = --version ]; then echo $1; exit; fi" \
    "echo \"\$*\" >> '${CALLS}'" \
    "case \"\$*\" in *install*) [ \"\$(grep -c install '${CALLS}')\" -gt $2 ] ;; esac" > "${TEST_HOME}/bin/claude"
  chmod +x "${TEST_HOME}/bin/claude"
}

# Installs with these extra settings. $output is what it says, $CALLS what it
# asked of Claude Code.
install_with() {
  : > "$CALLS"
  run env HOME="$TEST_HOME" USERPROFILE="$TEST_HOME" PATH="${TEST_HOME}/bin:${PATH}" \
    STATUSLINE_TTY="$TTY" "$@" bash "${REPO_ROOT}/install.sh"
  echo "$output"
  [ "$status" -eq 0 ] && [[ "$output" == *"Done!"* ]]
}
asked() { grep -qs "Add the moving bars too" "$TTY"; }

INSTALL="plugin install usage-bars --marketplace briansmith80/claude-code-status-bar"

@test "install.sh adds the moving bars on yes or Enter, and not on no or no answer" {
  setup_ask
  local answer
  for answer in y Yes ''; do
    printf '%s\n' "$answer" > "$TTY"
    install_with || return 1
    asked || { echo "[$answer] not asked"; return 1; }
    [ "$(cat "$CALLS")" = "$INSTALL" ] || { echo "[$answer] $(cat "$CALLS")"; return 1; }
    [[ "$output" == *"/bars demo"* ]] || return 1
    [[ "$output" != *"/plugin install"* ]] || return 1
  done
  printf 'n\n' > "$TTY"
  install_with
  asked
  [ ! -s "$CALLS" ]
  [[ "$output" == *"/${INSTALL}"* ]]
  # A terminal that gives nothing back.
  install_with STATUSLINE_TTY=/dev/null
  [ ! -s "$CALLS" ]
  [[ "$output" == *"/${INSTALL}"* ]]
}

@test "install.sh asks nobody in CI, inside Claude Code, without a terminal or on an old Claude Code" {
  setup_ask
  local set
  for set in CI=true CLAUDECODE=1 "STATUSLINE_TTY=${TEST_HOME}/none/tty" STATUSLINE_MOVING_BARS=no; do
    printf 'y\n' > "$TTY"
    install_with "$set" || return 1
    asked && { echo "[$set] asked"; return 1; }
    [ ! -s "$CALLS" ] || { echo "[$set] $(cat "$CALLS")"; return 1; }
    [[ "$output" == *"/${INSTALL}"* ]] || { echo "[$set] no install line"; return 1; }
  done
  claude_is 2.1.357 0
  printf 'y\n' > "$TTY"
  install_with STATUSLINE_MOVING_BARS=yes
  [ ! -s "$CALLS" ]
  claude_is 2.1.358 0
  install_with STATUSLINE_MOVING_BARS=yes CI=true
  [ "$(cat "$CALLS")" = "$INSTALL" ]
}

@test "install.sh leaves people alone who have the moving bars or said no to the hint" {
  setup_ask
  printf 'y\n' > "$TTY"
  local conf="${TEST_HOME}/.claude/statusline.conf" said
  for said in false '"false"' "'false'  # no"; do
    printf 'show_mod_hint=true\nshow_mod_hint=%s\n' "$said" > "$conf"
    install_with || return 1
    ! asked || { echo "[$said] asked"; return 1; }
    [[ "$output" != *"moving bars"* ]] || return 1
  done
  # A yes given beforehand is a yes, and the last line counts.
  install_with STATUSLINE_MOVING_BARS=yes
  [ "$(cat "$CALLS")" = "$INSTALL" ]
  printf 'show_mod_hint=false\nshow_mod_hint=true\n' > "$conf"
  install_with
  asked
  printf 'y\n' > "$TTY"
  rm "$conf"
  mkdir -p "${TEST_HOME}/.claude/plugins/store"
  : > "${TEST_HOME}/.claude/plugins/store/usage-bars_x.json"
  install_with
  ! asked || return 1
  [ ! -s "$CALLS" ]
  [[ "$output" != *"moving bars"* ]]
}

@test "install.sh fetches the list anew when the add-on is not found, and a failure stops nothing" {
  setup_ask
  claude_is 2.1.999 1
  printf 'y\n' > "$TTY"
  install_with
  [ "$(cat "$CALLS")" = "${INSTALL}"$'\n'"plugin marketplace update claude-code-status-bar"$'\n'"${INSTALL}" ]
  [[ "$output" == *"The moving bars are in."* ]]
  claude_is 2.1.999 9
  printf 'y\n' > "$TTY"
  install_with
  [[ "$output" == *"could not be added"* ]]
  [[ "$output" == *"/${INSTALL}"* ]]
  [ -f "${TEST_HOME}/.claude/statusline-command.sh" ]
}
