#!/usr/bin/env bats
#
# Frictionless update (v2.11.0):
#   - the --update self-update flag
#   - the update-available notice now shows the new version and links to its
#     release notes via an OSC 8 hyperlink (honours pr_link)

load test_helper

# A minimal stdin payload; the update notice is independent of these fields.
NOTICE_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40}}'

# Write a fresh update cache holding the given remote version.
cache_remote_version() {
  printf '%s %s\n' "$(date +%s)" "$1" \
    > "${TEST_HOME}/.claude/.statusline-update-cache"
}

# The installed version as the sandbox has it.
installed_version() {
  tr -d '[:space:]' < "${TEST_HOME}/.claude/.statusline-version"
}

# A release 9.9.9 to update from, in a new folder ($remote_dir).
# Usage: make_remote <text of the new statusline-command.sh>
make_remote() {
  remote_dir="${TEST_HOME}/remote"; mkdir -p "$remote_dir"
  printf '9.9.9\n'              > "${remote_dir}/VERSION"
  printf '%s\n' "$1"            > "${remote_dir}/statusline-command.sh"
  printf '// new helper\n'      > "${remote_dir}/statusline-helper.js"
  printf '// new subagent\n'    > "${remote_dir}/statusline-subagent.js"
}

@test "update notice: only for a newer version, linked to its release notes unless pr_link=false" {
  local ver; ver="$(installed_version)"

  cache_remote_version 9.9.9
  run_statusline "$NOTICE_JSON"
  assert_plain_contains "9.9.9"
  [[ "$output" == *$'\x1b]8;;https://github.com/briansmith80/claude-code-status-bar/releases/tag/v9.9.9\x1b\\'* ]] || { echo "no link: $output"; return 1; }
  [[ "$output" == *$'\x1b]8;;\x1b\\'* ]] || { echo "no link close: $output"; return 1; }

  # Regression (v2.19.1): raw.githubusercontent.com can serve the previous
  # VERSION for minutes after a release, caching an OLDER version. The notice
  # must fire only for a strictly-newer version, never a phantom downgrade.
  cache_remote_version 0.0.1
  run_statusline "$NOTICE_JSON"
  assert_plain_not_contains "0.0.1"
  assert_plain_not_contains "↑"

  # Equal to the current version: no notice.
  cache_remote_version "$ver"
  run_statusline "$NOTICE_JSON"
  assert_plain_not_contains "↑"

  write_conf "pr_link=false"
  cache_remote_version 9.9.9
  run_statusline "$NOTICE_JSON"
  [[ "$output" != *$'\x1b]8'* ]] || { echo "link left: $output"; return 1; }
  assert_plain_contains "9.9.9"
}

@test "--update installs from the repo source, keeps an existing statusline.conf, no-op when current" {
  command -v curl >/dev/null 2>&1 || skip "curl required for file:// fetch"
  local ver rc; ver="$(installed_version)"
  make_remote 'echo new-command'
  printf '# template marker\n'  > "${remote_dir}/statusline.conf.example"

  # No SHA256SUMS in the remote: older forks must still be able to update.
  output="$(HOME="${TEST_HOME}" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" \
    bash "${STATUSLINE_SCRIPT}" --update 2>&1)" && rc=0 || rc=$?
  [ "$rc" -eq 0 ]
  [[ "$output" == *"9.9.9 available"* ]] || { echo "$output"; return 1; }
  [[ "$output" == *"Done"* ]] || { echo "$output"; return 1; }
  [ "$(installed_version)" = "9.9.9" ]
  grep -q "new-command" "${TEST_HOME}/.claude/statusline-command.sh"
  grep -q "new helper"  "${TEST_HOME}/.claude/statusline-helper.js"
  grep -q "new subagent" "${TEST_HOME}/.claude/statusline-subagent.js"
  # Refreshes the template and seeds statusline.conf when absent.
  grep -q "template marker" "${TEST_HOME}/.claude/statusline.conf.example"
  grep -q "template marker" "${TEST_HOME}/.claude/statusline.conf"
  # The update cache is cleared so the notice clears on the next render.
  [ ! -f "${TEST_HOME}/.claude/.statusline-update-cache" ]

  # The user already has a config: the template is refreshed, the conf is not
  # touched.
  printf '%s\n' "$ver" > "${TEST_HOME}/.claude/.statusline-version"
  rm -f "${TEST_HOME}/.claude/statusline.conf.example"
  write_conf "colour_theme=nord" "usage_label=clock"
  HOME="${TEST_HOME}" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" \
    bash "${STATUSLINE_SCRIPT}" --update >/dev/null 2>&1
  [ "$(installed_version)" = "9.9.9" ]
  grep -q "template marker" "${TEST_HOME}/.claude/statusline.conf.example"
  grep -q "colour_theme=nord" "${TEST_HOME}/.claude/statusline.conf"
  grep -q "usage_label=clock" "${TEST_HOME}/.claude/statusline.conf"
  ! grep -q "template marker" "${TEST_HOME}/.claude/statusline.conf" || { echo "template written over the conf"; return 1; }

  # Already on the latest version.
  printf '%s\n' "$ver" > "${TEST_HOME}/.claude/.statusline-version"
  printf '%s\n' "$ver" > "${remote_dir}/VERSION"
  output="$(HOME="${TEST_HOME}" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" \
    bash "${STATUSLINE_SCRIPT}" --update 2>&1)"
  [[ "$output" == *"Already up to date"* ]] || { echo "$output"; return 1; }
}

# ── Integrity-verified self-update (G1) ──────────────────────
# Write a SHA256SUMS manifest into a remote dir for the three updater files.
# Skips the calling test if no sha256 tool is available.
write_remote_sha256sums() {
  local dir="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    ( cd "$dir" && sha256sum statusline-command.sh statusline-helper.js statusline-subagent.js > SHA256SUMS )
  elif command -v shasum >/dev/null 2>&1; then
    ( cd "$dir" && shasum -a 256 statusline-command.sh statusline-helper.js statusline-subagent.js > SHA256SUMS )
  else
    skip "no sha256 tool available"
  fi
}

@test "--update checks SHA256SUMS: installs on a match, changes nothing on a mismatch" {
  command -v curl >/dev/null 2>&1 || skip "curl required for file:// fetch"
  local ver rc; ver="$(installed_version)"
  make_remote 'echo verified'
  write_remote_sha256sums "$remote_dir"

  output="$(HOME="${TEST_HOME}" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" \
    bash "${STATUSLINE_SCRIPT}" --update 2>&1)"
  [[ "$output" == *"Done"* ]] || { echo "$output"; return 1; }
  [ "$(installed_version)" = "9.9.9" ]
  grep -q "verified" "${TEST_HOME}/.claude/statusline-command.sh"

  # A manifest whose hashes do NOT match the served files (tamper simulation).
  printf '%s\n' "$ver" > "${TEST_HOME}/.claude/.statusline-version"
  printf 'echo tampered\n' > "${remote_dir}/statusline-command.sh"
  cat > "${remote_dir}/SHA256SUMS" <<'EOF'
0000000000000000000000000000000000000000000000000000000000000000  statusline-command.sh
0000000000000000000000000000000000000000000000000000000000000000  statusline-helper.js
0000000000000000000000000000000000000000000000000000000000000000  statusline-subagent.js
EOF

  # --update MUST exit non-zero on a checksum mismatch; capture the code without
  # tripping bats' errexit so we can assert on it.
  output="$(HOME="${TEST_HOME}" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" \
    bash "${STATUSLINE_SCRIPT}" --update 2>&1)" && rc=0 || rc=$?
  [ "$rc" -ne 0 ]
  [[ "$output" == *"checksum verification failed"* ]] || { echo "$output"; return 1; }
  # Nothing swapped in: version unchanged and the tampered payload not installed.
  [ "$(installed_version)" = "$ver" ]
  ! grep -q "tampered" "${TEST_HOME}/.claude/statusline-command.sh" || { echo "tampered file installed"; return 1; }
  # No staging files left behind.
  [ -z "$(find "${TEST_HOME}/.claude" -maxdepth 1 -name '*.update.*' 2>/dev/null)" ]
}

# ── Opt-in auto-update (v2.12.0) ─────────────────────────────
# STATUSLINE_AUTOUPDATE_SYNC runs the otherwise-detached auto-update inline so
# these assertions are deterministic.

@test "auto_update: nothing when off or current; installs from the env source whatever the conf says" {
  command -v curl >/dev/null 2>&1 || skip "curl required for file:// fetch"
  local ver cur_dir; ver="$(installed_version)"
  make_remote 'echo auto-new from-env'

  touch "$TEST_HOME/.claude/statusline-command.sh"
  # auto_update=false leaves a pending update alone.
  write_conf "auto_update=false"
  cache_remote_version 9.9.9
  run_statusline_env "$NOTICE_JSON" \
    "STATUSLINE_REPO_RAW=$(file_url "$remote_dir")" "STATUSLINE_AUTOUPDATE_SYNC=1"
  [ "$(installed_version)" = "$ver" ] || { echo "installed with auto_update=false"; return 1; }

  # auto_update=true does nothing when already current.
  cur_dir="${TEST_HOME}/remote-current"; mkdir -p "$cur_dir"
  printf '%s\n' "$ver" > "${cur_dir}/VERSION"
  write_conf "auto_update=true"
  cache_remote_version "$ver"
  run_statusline_env "$NOTICE_JSON" \
    "STATUSLINE_REPO_RAW=$(file_url "$cur_dir")" "STATUSLINE_AUTOUPDATE_SYNC=1"
  [ "$(installed_version)" = "$ver" ]

  # auto_update=true installs a pending update. S2: the conf tries to repoint
  # the updater at a bogus (nonexistent) source; the real source comes from the
  # environment, and the conf value must be ignored.
  write_conf "auto_update=true" "REPO_RAW=file:///nonexistent-evil-source"
  cache_remote_version 9.9.9
  run_statusline_env "$NOTICE_JSON" \
    "STATUSLINE_REPO_RAW=$(file_url "$remote_dir")" "STATUSLINE_AUTOUPDATE_SYNC=1"
  [ "$(installed_version)" = "9.9.9" ]
  grep -q "auto-new" "${TEST_HOME}/.claude/statusline-command.sh"
  grep -q "from-env" "${TEST_HOME}/.claude/statusline-command.sh"
  # Cache cleared and lock released afterwards.
  [ ! -f "${TEST_HOME}/.claude/.statusline-update-cache" ]
  [ ! -e "${TEST_HOME}/.claude/.statusline-autoupdate.lock" ]
}

@test "update and uninstall clean only exact numeric staging names" {
  local d="$TEST_HOME/.claude"
  make_remote new
  touch -t 200001010000 "$d/notes.update.bak" "$d/.SHA256SUMS.update.1.bad.2" "$d/.SHA256SUMS.update.12"
  run env HOME="$TEST_HOME" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" bash "$STATUSLINE_SCRIPT" --update
  [ "$status" = 0 ]
  [ ! -e "$d/.SHA256SUMS.update.12" ]
  touch "$d/.statusline-version.update.7"
  run env HOME="$TEST_HOME" bash "$STATUSLINE_SCRIPT" --uninstall <<< y
  [ ! -e "$d/.statusline-version.update.7" ]
  [ -f "$d/notes.update.bak" ]
  [ -f "$d/.SHA256SUMS.update.1.bad.2" ]
}

@test "a failed final version rename keeps the retry notice and releases the lock" {
  local d="$TEST_HOME/.claude"
  make_remote new
  mkdir "$TEST_HOME/bin"
  printf '#!/bin/bash\ncase "$*" in *version*) exit 1 ;; esac\nexec "%s" "$@"\n' "$(command -v mv)" > "$TEST_HOME/bin/mv"
  chmod +x "$TEST_HOME/bin/mv"
  cache_remote_version 9.9.9
  run env HOME="$TEST_HOME" PATH="$TEST_HOME/bin:$PATH" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" bash "$STATUSLINE_SCRIPT" --update
  [ "$status" != 0 ]
  grep -q new "$d/statusline-command.sh"
  [ "$(installed_version)" != 9.9.9 ]
  [ -f "$d/.statusline-update-cache" ]
  [ ! -e "$d/.statusline-autoupdate.lock" ]
}

@test "busy update lock blocks manual update and uninstall" {
  local d="$TEST_HOME/.claude" flag
  make_remote new
  printf '%s other\n' "$(date +%s)" > "$d/.statusline-autoupdate.lock"
  for flag in --update --uninstall; do
    run env HOME="$TEST_HOME" STATUSLINE_REPO_RAW="$(file_url "$remote_dir")" bash "$STATUSLINE_SCRIPT" "$flag" <<< y
    [ "$status" != 0 ]
    [[ "$output" == *"in progress"* ]] || return 1
    [ -f "$d/.statusline-autoupdate.lock" ]
    [ "$(installed_version)" != 9.9.9 ]
  done
}

@test "uninstall lets go of the update lock before it asks about the config" {
  local d="$TEST_HOME/.claude" out="$TEST_HOME/out" i
  write_conf colour_theme=nord
  {
    echo y
    for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30; do
      grep -q "Removed installed" "$out" 2>/dev/null && break
      sleep 0.2
    done
    sleep 0.5
    if [ -e "$d/.statusline-autoupdate.lock" ]; then echo held; else echo free; fi > "$TEST_HOME/lock"
    # Another update takes it while the question is still open: that one stays.
    printf '%s other\n' "$(date +%s)" > "$d/.statusline-autoupdate.lock"
    echo n
  } | HOME="$TEST_HOME" bash "$STATUSLINE_SCRIPT" --uninstall > "$out"
  grep -q "Kept" "$out"
  [ "$(cat "$TEST_HOME/lock")" = free ]
  [ -f "$d/.statusline-autoupdate.lock" ]
}

@test "queued auto update leaves an uninstalled profile alone" {
  make_remote new
  write_conf auto_update=true
  cache_remote_version 9.9.9
  run_statusline_env "$NOTICE_JSON" "STATUSLINE_REPO_RAW=$(file_url "$remote_dir")" STATUSLINE_AUTOUPDATE_SYNC=1
  [ ! -e "$TEST_HOME/.claude/statusline-command.sh" ]
  [ ! -e "$TEST_HOME/.claude/.statusline-autoupdate.lock" ]
}
