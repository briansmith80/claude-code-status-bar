#!/usr/bin/env bats
#
# The hint for the moving bars add-on (show_mod_hint, part name mod_hint):
# "new: moving bars" for one week on a Claude Code that can run the add-on, and
# never where it was used. It may never cost another part its place: it is the
# first part to go and it does not shorten the folder path. A row that has no
# room for it gives it to the row below. Its week starts only with a render
# that printed it.

load test_helper

NEW_JSON='{"cwd":"/tmp","version":"2.1.358","model":{"display_name":"Opus"},"session_id":"abcd1234"}'
OLD_JSON='{"cwd":"/tmp","version":"2.1.357","model":{"display_name":"Opus"},"session_id":"abcd1234"}'
NO_VERSION_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"session_id":"abcd1234"}'
# Enough parts for two lines in the three-line and stacked layouts.
FULL_JSON='{"cwd":"/tmp","version":"2.1.358","session_id":"abcd1234","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000,"total_lines_added":10,"total_lines_removed":3}}'
# A folder path that dir_style=auto can shorten (to "app").
PATH_JSON='{"cwd":"/srv/www/clients/acme/app","version":"2.1.358","session_id":"abcd1234","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25}}'

HINT="✦ new: moving bars"

stamp() { printf '%s' "${TEST_HOME}/.claude/.statusline-mod-hint"; }

# Line $1 of the output without colours and without the link around the hint.
plain_line() {
  local esc=$'\x1b'
  printf '%s\n' "$output" | sed -n "${1}p" \
    | sed -e "s/${esc}\[[0-9;]*[a-zA-Z]//g" -e "s/${esc}\]8;;[^${esc}]*${esc}\\\\//g"
}

# How many cells line 1 takes, into REPLY.
line1_width() {
  local line; line="$(plain_line 1)"
  REPLY=${#line}
}

# How wide line 1 is for the given JSON without the hint, in a window with
# room for everything, into REPLY. The tests below then set max_width, which
# is taken as it is (COLUMNS loses the row margin once a version is on stdin,
# see row_margin.bats). The conf is left empty.
width_without_hint() {
  write_conf "show_mod_hint=false" "max_width=400"
  run_statusline "$1"
  line1_width
  write_conf
}

@test "mod hint: shows on a capable Claude Code, noted when first printed, for one week" {
  # A window narrower than the hint drops it: nothing is written.
  run_statusline_env "$NEW_JSON" "COLUMNS=17"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "narrow: $output"; return 1; }
  [[ "$(strip_ansi "$output")" == *"tmp"* ]] || { echo "narrow: $output"; return 1; }
  [ ! -e "$(stamp)" ]
  # A wide one prints it, as a link to the notes: the week starts now.
  run_statusline_env "$NEW_JSON" "COLUMNS=200"
  [ "$status" -eq 0 ]
  [[ "$output" == *"]8;;https://github.com/briansmith80/claude-code-status-bar#already-use-the-status-bar"* ]] || { echo "no link: $output"; return 1; }
  [[ "$(strip_ansi "$output")" == *"✦ new: moving bars"* ]] || { echo "no hint: $output"; return 1; }
  [ -f "$(stamp)" ]
  local first; first=$(cat "$(stamp)")
  [ "$first" -le "$(date +%s)" ]
  [ "$first" -gt "$(( $(date +%s) - 120 ))" ]
  # Narrow again, then wide: the time stays as it is.
  run_statusline_env "$NEW_JSON" "COLUMNS=17"
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "narrow again: $output"; return 1; }
  [ "$(cat "$(stamp)")" = "$first" ]
  run_statusline "$NEW_JSON"
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]] || { echo "second render: $output"; return 1; }
  [ "$(cat "$(stamp)")" = "$first" ]

  # Gone after a week, and with a clock that was set back.
  printf '%s\n' "$(( $(date +%s) - 604800 - 5 ))" > "$(stamp)"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "after a week: $output"; return 1; }
  printf '%s\n' "$(( $(date +%s) - 604800 + 600 ))" > "$(stamp)"
  run_statusline "$NEW_JSON"
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]] || { echo "within the week: $output"; return 1; }
  printf '%s\n' "$(( $(date +%s) + 3600 ))" > "$(stamp)"
  run_statusline "$NEW_JSON"
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "clock set back: $output"; return 1; }

  # A file that holds no time starts the week again.
  printf 'not a time\n' > "$(stamp)"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]] || { echo "junk stamp: $output"; return 1; }
  [[ "$(cat "$(stamp)")" =~ ^[0-9]+$ ]] || { echo "kept: $(cat "$(stamp)")"; return 1; }

  # No link with pr_link=false, no glyph without icons.
  printf 'pr_link=false\nuse_icons=false\n' > "${TEST_HOME}/.claude/statusline.conf"
  run_statusline "$NEW_JSON"
  [[ "$output" != *"]8;;"* ]] || { echo "link left: $output"; return 1; }
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]] || { echo "no hint: $output"; return 1; }
  [[ "$(strip_ansi "$output")" != *"✦"* ]]
}

@test "mod hint: a damaged stamp (leading zero, too long) is written anew, with no error" {
  local bad err now
  for bad in 08 0 0123456789 12345678901 99999999999999999999999; do
    printf '%s\n' "$bad" > "$(stamp)"
    err="$(printf '%s' "$NEW_JSON" | COLUMNS=200 HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" 2>&1 >/dev/null)"
    [[ "$err" != *"value too great"* ]] || { echo "[$bad] $err"; return 1; }
    [[ "$err" != *"integer expression"* ]] || { echo "[$bad] $err"; return 1; }
    now=$(date +%s)
    [[ "$(cat "$(stamp)")" =~ ^[1-9][0-9]{9}$ ]] || { echo "[$bad] kept: $(cat "$(stamp)")"; return 1; }
    [ "$(cat "$(stamp)")" -le "$now" ]
    [ "$(cat "$(stamp)")" -gt "$(( now - 120 ))" ]
    run_statusline_env "$NEW_JSON" "COLUMNS=200"
    [ "$status" -eq 0 ]
    [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]] || { echo "[$bad] no hint: $output"; return 1; }
  done
}

@test "mod hint: never on an older or untold version, switched off, or where the add-on is in use" {
  # Each case has one reason to hide it, and nobody saw it, so the week must
  # not start.
  run_statusline "$OLD_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "older version: $output"; return 1; }
  run_statusline "$NO_VERSION_JSON"
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "no version: $output"; return 1; }
  [ ! -e "$(stamp)" ]

  echo "show_mod_hint=false" > "${TEST_HOME}/.claude/statusline.conf"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "show_mod_hint=false: $output"; return 1; }
  [ ! -e "$(stamp)" ]
  write_conf

  # The add-on draws above the message box.
  run_statusline_env "$NEW_JSON" "STATUSLINE_ABOVE=abcd1234 usage_5h"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "STATUSLINE_ABOVE: $output"; return 1; }
  [ ! -e "$(stamp)" ]

  # The add-on was used.
  mkdir -p "${TEST_HOME}/.claude/plugins/store"
  : > "${TEST_HOME}/.claude/plugins/store/usage-bars_claude-code-status-bar-0123456789ab.json"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "add-on used: $output"; return 1; }
  [ ! -e "$(stamp)" ]
  rm -rf "${TEST_HOME}/.claude/plugins"

  # A folder stands where the stamp would go: the week could never end.
  mkdir "$(stamp)"
  run_statusline "$NEW_JSON"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" == *"Opus"* ]] || { echo "stamp is a folder: $output"; return 1; }
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "stamp is a folder: $output"; return 1; }
  [ -d "$(stamp)" ]
  rmdir "$(stamp)"

  # A second profile that runs this install used the add-on. The bar is in
  # ~/.claude and CLAUDE_CONFIG_DIR names another folder without one, so the
  # script keeps ~/.claude. Claude Code keeps that profile's add-ons, and their
  # store files, under CLAUDE_CONFIG_DIR.
  local profile="${TEST_HOME}/profile-two"
  : > "${TEST_HOME}/.claude/statusline-command.sh"
  mkdir -p "$profile"
  run_statusline_env "$NEW_JSON" "CLAUDE_CONFIG_DIR=${profile}"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" == *"new: moving bars"* ]] || { echo "unused profile: $output"; return 1; }
  [ -f "$(stamp)" ]
  rm -f "$(stamp)"
  mkdir -p "${profile}/plugins/store"
  : > "${profile}/plugins/store/usage-bars_claude-code-status-bar-0123456789ab.json"
  run_statusline_env "$NEW_JSON" "CLAUDE_CONFIG_DIR=${profile}"
  [ "$status" -eq 0 ]
  [[ "$(strip_ansi "$output")" == *"Opus"* ]] || { echo "used profile: $output"; return 1; }
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || { echo "used profile: $output"; return 1; }
  [ ! -e "$(stamp)" ]
  # A trailing slash on the folder is the same folder.
  run_statusline_env "$NEW_JSON" "CLAUDE_CONFIG_DIR=${profile}/"
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]]
}

@test "mod hint: no hint where the folder can't take a new stamp" {
  # No stamp yet, and a folder that takes no new file: the week could never
  # start. Root and Windows write there anyway, so the case can't be made.
  chmod a-w "${TEST_HOME}/.claude"
  if [ -w "${TEST_HOME}/.claude" ]; then
    chmod u+w "${TEST_HOME}/.claude"
    skip "a folder without write permission can still be written here"
  fi
  run_statusline "$NEW_JSON"
  chmod u+w "${TEST_HOME}/.claude"
  [[ "$(strip_ansi "$output")" == *"Opus"* ]] || return 1
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || return 1
  [ ! -e "$(stamp)" ]
}

@test "mod hint: it never shortens the folder path, with enable_truncation on or off" {
  local w
  width_without_hint "$PATH_JSON"; w=$REPLY
  # The bar fits and the hint does not: the bar is as it is without the hint.
  write_conf "max_width=$(( w + 19 ))"
  run_statusline "$PATH_JSON"
  [ "$status" -eq 0 ]
  [[ "$(plain_line 1)" == "/srv/www/clients/acme/app  "* ]] || { echo "$(plain_line 1)"; return 1; }
  [[ "$(plain_line 1)" != *"moving bars"* ]] || { echo "$(plain_line 1)"; return 1; }
  line1_width; [ "$REPLY" -eq "$w" ]
  # It has the row below then.
  [ "$(plain_line 2)" = "$HINT" ] || { echo "$output"; return 1; }
  [ -f "$(stamp)" ]
  # One cell more and both fit.
  write_conf "max_width=$(( w + 20 ))"
  run_statusline "$PATH_JSON"
  [[ "$(plain_line 1)" == "/srv/www/clients/acme/app  "*"  ${HINT}" ]] || { echo "$(plain_line 1)"; return 1; }
  # A bar that is too wide by itself shortens its path as it always did, and
  # the hint takes the room that leaves.
  write_conf "max_width=$(( w - 1 ))"
  run_statusline "$PATH_JSON"
  [[ "$(plain_line 1)" == "app  "*"  ${HINT}" ]] || { echo "$(plain_line 1)"; return 1; }

  # enable_truncation=false: the hint still goes when it does not fit.
  rm -f "$(stamp)"
  write_conf "enable_truncation=false" "max_width=$(( w + 19 ))"
  run_statusline "$PATH_JSON"
  [ "$status" -eq 0 ]
  [[ "$(plain_line 1)" == "/srv/www/clients/acme/app  "* ]] || { echo "$(plain_line 1)"; return 1; }
  [[ "$(plain_line 1)" != *"moving bars"* ]] || { echo "$(plain_line 1)"; return 1; }
  line1_width; [ "$REPLY" -eq "$w" ]
  [ "$(plain_line 2)" = "$HINT" ] || { echo "$output"; return 1; }
  # It is the only part that goes: a bar that is too wide by itself keeps all
  # its other parts, as enable_truncation=false asks. With dir_style=full no
  # other part needs the width, and the hint still goes by it.
  write_conf "enable_truncation=false" "dir_style=full" "max_width=20"
  run_statusline "$PATH_JSON"
  [[ "$(plain_line 1)" != *"moving bars"* ]] || { echo "$(plain_line 1)"; return 1; }
  line1_width; [ "$REPLY" -eq "$w" ]
  write_conf "enable_truncation=false" "dir_style=full" "max_width=$(( w + 20 ))"
  run_statusline "$PATH_JSON"
  [[ "$(plain_line 1)" == "/srv/www/clients/acme/app  "*"  ${HINT}" ]] || { echo "$(plain_line 1)"; return 1; }
}

@test "mod hint: use_groups brackets count against it, and the update notice outlives it" {
  # The grouped bar without the hint, then the hint needs 2 cells and its own 18.
  write_conf "use_groups=true" "show_mod_hint=false" "max_width=400"
  run_statusline "$FULL_JSON"
  line1_width; local w=$REPLY
  [[ "$(plain_line 1)" == *"["*"]"* ]] || { echo "no groups: $(plain_line 1)"; return 1; }
  write_conf "use_groups=true" "max_width=$(( w + 19 ))"
  run_statusline "$FULL_JSON"
  [[ "$(plain_line 1)" != *"moving bars"* ]] || { echo "one cell short: $(plain_line 1)"; return 1; }
  line1_width; [ "$REPLY" -eq "$w" ]
  [ "$(plain_line 2)" = "$HINT" ] || { echo "$output"; return 1; }
  write_conf "use_groups=true" "max_width=$(( w + 20 ))"
  run_statusline "$FULL_JSON"
  [[ "$(plain_line 1)" == *"$HINT" ]] || { echo "it fits: $(plain_line 1)"; return 1; }
  line1_width; [ "$REPLY" -eq $(( w + 20 )) ]
  [ -f "$(stamp)" ]

  width_without_hint "$NEW_JSON"; w=$REPLY
  printf '%s 9.9.9\n' "$(date +%s)" > "${TEST_HOME}/.claude/.statusline-update-cache"
  # Room for everything: the notice, then the hint.
  write_conf "max_width=400"
  run_statusline "$NEW_JSON"
  [[ "$(plain_line 1)" == *"↑ 9.9.9  ${HINT}" ]] || { echo "$(plain_line 1)"; return 1; }
  # Room for one of the two, whichever it is ("  ↑ 9.9.9" takes 9 cells, the
  # hint with its gap 20): the notice stays.
  write_conf "max_width=$(( w + 22 ))"
  run_statusline "$NEW_JSON"
  [[ "$(plain_line 1)" == *"↑ 9.9.9" ]] || { echo "$(plain_line 1)"; return 1; }
  [[ "$(plain_line 1)" != *"moving bars"* ]]
}

@test "mod hint: without room on line 1 it goes behind a whole activity line, or on a second row, never a third" {
  command -v node > /dev/null 2>&1 || skip "node not available"
  # An activity line of 50 cells that needs no helper run (as further down).
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  printf '{"x":1}\n' > "${TEST_HOME}/t.jsonl"
  printf '%s {"activity":"%s"}\n' "$(date +%s)" '{w}Bash{d} npm test 12s  │  {i}→{d} Read main.ts 1s  │  {e}✗ Edit{d}' \
    > "${TEST_HOME}/.claude/.statusline-activity-cache.abcd1234"
  : > "${TEST_HOME}/.claude/.statusline-activity-cache.abcd1234.seen"
  local act="Bash npm test 12s  │  → Read main.ts 1s  │  ✗ Edit" w
  width_without_hint "$PATH_JSON"; w=$REPLY
  local json="${PATH_JSON%?},\"transcript_path\":\"${TEST_HOME}/t.jsonl\"}" plain="$PATH_JSON"
  # Line 1 is full (w is over 50), and the activity leaves room: behind it.
  [ "$w" -ge 51 ] && [ "$w" -lt 70 ] || { echo "line 1 takes $w"; return 1; }
  write_conf "max_width=70" 'dir_style=full'
  run_statusline_env "$json" "COLUMNS=200"
  [ "$(plain_line 1 | grep -c 'moving bars')" -eq 0 ] || { echo "$output"; return 1; }
  [ "$(plain_line 2)" = "${act}  ${HINT}" ] || { echo "behind: $output"; return 1; }
  [ -f "$(stamp)" ]
  rm -f "$(stamp)"
  # A letter that may be two cells wide: it waits.
  cp "${TEST_HOME}/.claude/.statusline-activity-cache.abcd1234" "${TEST_HOME}/act"
  sed 's/main.ts/中文中文.ts/' "${TEST_HOME}/act" > "${TEST_HOME}/.claude/.statusline-activity-cache.abcd1234"
  run_statusline_env "$json" "COLUMNS=200"
  [[ "$(plain_line 2)" == *"中文中文.ts"* ]] || { echo "wide: $output"; return 1; }
  [[ "$output" != *"moving bars"* ]] || { echo "wide: $output"; return 1; }
  cp "${TEST_HOME}/act" "${TEST_HOME}/.claude/.statusline-activity-cache.abcd1234"
  # One cell less and it would cost the activity: it waits, and makes no
  # third row.
  write_conf "max_width=69" 'dir_style=full'
  run_statusline_env "$json" "COLUMNS=200"
  [ "$(plain_line 2)" = "$act" ] || { echo "no room: $output"; return 1; }
  [ "$(printf '%s\n' "$output" | wc -l | tr -d ' ')" -eq 2 ]
  [ ! -e "$(stamp)" ]
  # No activity: the second row is its own.
  run_statusline_env "$plain" "COLUMNS=200"
  [ "$(plain_line 2)" = "$HINT" ] || { echo "own row: $output"; return 1; }
  [ -f "$(stamp)" ]
  # With lines of your own only the token's place counts.
  write_conf "max_width=69" 'dir_style=full' 'line2=""'
  run_statusline_env "$plain" "COLUMNS=200"
  [[ "$output" != *"moving bars"* ]]
}

@test "mod hint: presets have it at the end of line 1 or 2" {
  local no_notice; no_notice="$(cat "${TEST_HOME}/.claude/.statusline-update-cache")"

  write_conf "layout=three-line"
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [ "$status" -eq 0 ]
  [[ "$(plain_line 1)" == *"Opus"*"  ${HINT}" ]] || { echo "three-line 1: $(plain_line 1)"; return 1; }
  [[ "$(plain_line 2)" == "/tmp"* ]] || { echo "three-line 2: $(plain_line 2)"; return 1; }
  [[ "$(plain_line 2)" != *"moving bars"* ]] || { echo "three-line 2: $(plain_line 2)"; return 1; }
  [ -f "$(stamp)" ]
  # After the update notice, on its line.
  printf '%s 9.9.9\n' "$(date +%s)" > "${TEST_HOME}/.claude/.statusline-update-cache"
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [[ "$(plain_line 1)" == *"↑ 9.9.9  ${HINT}" ]] || { echo "three-line 1: $(plain_line 1)"; return 1; }
  printf '%s\n' "$no_notice" > "${TEST_HOME}/.claude/.statusline-update-cache"
  rm -f "$(stamp)"

  write_conf "layout=stacked"
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [ "$status" -eq 0 ]
  [[ "$(plain_line 1)" == "/tmp"*"Opus"* ]] || { echo "stacked 1: $(plain_line 1)"; return 1; }
  [[ "$(plain_line 1)" != *"moving bars"* ]] || { echo "stacked 1: $(plain_line 1)"; return 1; }
  [[ "$(plain_line 2)" == *"2h13m  ${HINT}" ]] || { echo "stacked 2: $(plain_line 2)"; return 1; }
  [ -f "$(stamp)" ]
  printf '%s 9.9.9\n' "$(date +%s)" > "${TEST_HOME}/.claude/.statusline-update-cache"
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [[ "$(plain_line 2)" == *"↑ 9.9.9  ${HINT}" ]] || { echo "stacked 2: $(plain_line 2)"; return 1; }
  printf '%s\n' "$no_notice" > "${TEST_HOME}/.claude/.statusline-update-cache"

  # Nothing else for line 2 of stacked: it goes to the end of line 1.
  run_statusline_env "$NEW_JSON" "COLUMNS=200"
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | wc -l | tr -d ' ')" -eq 1 ]
  [[ "$(plain_line 1)" == "/tmp"*"  ${HINT}" ]] || { echo "$(plain_line 1)"; return 1; }
  # Nothing else for line 1 of three-line: it goes to the end of line 2.
  write_conf "layout=three-line" "show_model=false" "show_context_bar=false"
  run_statusline_env "$NEW_JSON" "COLUMNS=200"
  [ "$(printf '%s\n' "$output" | wc -l | tr -d ' ')" -eq 1 ]
  [[ "$(plain_line 1)" == "/tmp  ${HINT}" ]] || { echo "$(plain_line 1)"; return 1; }
}

@test "mod hint: with a line of your own it shows only where its token is named" {
  # A line1 of your own without the token: no hint, and no week that runs out.
  write_conf 'line1="model cost"' 'line2="dir"'
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [ "$status" -eq 0 ]
  [[ "$(plain_line 1)" == *"Opus"* ]] || return 1
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || return 1
  [ ! -e "$(stamp)" ]
  # The same goes for a preset with one line changed, classic too: "all" of
  # its line 1 no longer holds the hint.
  write_conf 'line2=""'
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [[ "$(plain_line 1)" == *"Opus"* ]] || return 1
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || return 1
  write_conf "layout=three-line" 'line3=""'
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [[ "$(plain_line 1)" == *"Opus"* ]] || return 1
  [[ "$(strip_ansi "$output")" != *"moving bars"* ]] || return 1
  [ ! -e "$(stamp)" ]
  # With the token it stands where the token is.
  write_conf 'line1="model mod_hint cost"' 'line2="dir"'
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [[ "$(plain_line 1)" == *"Opus  ${HINT}  \$1.25" ]] || { echo "1: $(plain_line 1)"; return 1; }
  [[ "$(plain_line 2)" == "/tmp" ]] || return 1
  [ -f "$(stamp)" ]
  write_conf 'line2="mod_hint"'
  run_statusline_env "$FULL_JSON" "COLUMNS=200"
  [[ "$(plain_line 1)" == *"Opus"* ]] || return 1
  [[ "$(plain_line 1)" != *"moving bars"* ]] || return 1
  [[ "$(plain_line 2)" == "${HINT}" ]] || { echo "2: $(plain_line 2)"; return 1; }
}

@test "mod hint: beside the activity on one line it never takes room from it" {
  command -v node > /dev/null 2>&1 || skip "node not available"
  # An activity line that needs no helper run (as in row_margin.bats), with
  # the helper's colour marks in it: three parts, 50 cells in all.
  local act="Bash npm test 12s  │  → Read main.ts 1s  │  ✗ Edit"
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  printf '{"x":1}\n' > "${TEST_HOME}/t.jsonl"
  printf '%s {"activity":"%s"}\n' "$(date +%s)" '{w}Bash{d} npm test 12s  │  {i}→{d} Read main.ts 1s  │  {e}✗ Edit{d}' \
    > "${TEST_HOME}/.claude/.statusline-activity-cache"
  : > "${TEST_HOME}/.claude/.statusline-activity-cache.seen"
  local json="{\"cwd\":\"/tmp\",\"version\":\"2.1.358\",\"model\":{\"display_name\":\"Opus\"},\"cost\":{\"total_cost_usd\":1.25},\"transcript_path\":\"${TEST_HOME}/t.jsonl\"}"
  # The parts by themselves, then what the whole line takes: the parts, the
  # hint with its two blanks (20), two more blanks and the activity (50).
  write_conf 'line1="model cost"' 'line2=""'
  run_statusline_env "$json" "COLUMNS=300"
  local parts w all c a
  parts="$(plain_line 1)"; line1_width; w=$REPLY
  [ "$parts" = "◆ Opus  \$1.25" ] || { echo "$parts"; return 1; }
  all=$(( w + 20 + 2 + 50 ))
  # COLUMNS is the row and 4 cells (row_margin.bats). A row that holds it all:
  # the hint is there and the activity is whole.
  write_conf 'line1="model cost mod_hint activity"' 'line2=""'
  run_statusline_env "$json" "COLUMNS=$(( all + 4 ))"
  [ "$status" -eq 0 ]
  [ "$(plain_line 1)" = "${parts}  ${HINT}  ${act}" ] || { echo "row $all: $(plain_line 1)"; return 1; }
  [ -f "$(stamp)" ]
  rm -f "$(stamp)"
  # One cell less: the hint goes, not a part of the activity. In every
  # narrower row too the line is the one without the hint (rows that just
  # hold the parts and the hint are among them), and nobody saw the hint, so
  # its week has not started.
  for c in $(( all - 1 )) $(( w + 2 + 50 )) $(( w + 2 + 49 )) $(( w + 24 )) $(( w + 22 )) $(( w + 20 )) $(( w + 19 )) 20; do
    write_conf 'line1="model cost mod_hint activity"' 'line2=""'
    run_statusline_env "$json" "COLUMNS=$(( c + 4 ))"
    a="$(plain_line 1)"
    [[ "$a" != *"moving bars"* ]] || { echo "row $c: $a"; return 1; }
    [ ! -e "$(stamp)" ]
    write_conf 'line1="model cost mod_hint activity"' 'line2=""' "show_mod_hint=false"
    run_statusline_env "$json" "COLUMNS=$(( c + 4 ))"
    [ "$a" = "$(plain_line 1)" ] || { echo "row $c: [$a] without the hint: [$(plain_line 1)]"; return 1; }
  done
  write_conf 'line1="model cost mod_hint activity"' 'line2=""'
  run_statusline_env "$json" "COLUMNS=$(( all - 1 + 4 ))"
  [ "$(plain_line 1)" = "${parts}  ${act}" ] || { echo "row $(( all - 1 )): $(plain_line 1)"; return 1; }
  # The same with a plain activity line (NO_COLOR): whole beside the hint, or
  # whole without it.
  run_statusline_env "$json" "COLUMNS=$(( all + 4 ))" "NO_COLOR=1"
  [ "$(plain_line 1)" = "${parts}  ${HINT}  ${act}" ] || { echo "plain, row $all: $(plain_line 1)"; return 1; }
  run_statusline_env "$json" "COLUMNS=$(( all - 1 + 4 ))" "NO_COLOR=1"
  [ "$(plain_line 1)" = "${parts}  ${act}" ] || { echo "plain, row $(( all - 1 )): $(plain_line 1)"; return 1; }
  # A line without the activity token keeps its rule: the hint shows where it
  # fits beside the parts, and the activity has its own line.
  write_conf 'line1="model cost mod_hint"' 'line2="activity"'
  run_statusline_env "$json" "COLUMNS=$(( w + 20 + 4 ))"
  [ "$(plain_line 1)" = "${parts}  ${HINT}" ] || { echo "own line: $(plain_line 1)"; return 1; }
  [[ "$(plain_line 2)" == "Bash npm test"* ]] || { echo "line 2: $(plain_line 2)"; return 1; }
  run_statusline_env "$json" "COLUMNS=$(( w + 19 + 4 ))"
  [ "$(plain_line 1)" = "$parts" ] || { echo "own line, one cell short: $(plain_line 1)"; return 1; }
}

@test "mod hint: none in --demo, --uninstall takes its file, and its link and install line are real" {
  run bash -c "HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --demo"
  [[ "$output" != *"moving bars"* ]] || { echo "--demo: $output"; return 1; }
  : > "$(stamp)"
  run bash -c "printf 'y\nn\n' | HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --uninstall"
  [ "$status" -eq 0 ]
  [ ! -e "$(stamp)" ]

  # Every installed copy carries the link, so the README heading it opens has
  # to keep its words. GitHub's anchor for a heading: lower case, punctuation
  # dropped, spaces to dashes. A "# ..." line in a code block is no heading.
  local url frag
  url="$(sed -n 's/^MOD_HINT_URL="\(.*\)"$/\1/p' "$STATUSLINE_SCRIPT")"
  [[ "$url" == "https://github.com/briansmith80/claude-code-status-bar#"* ]] || { echo "link: [$url]"; return 1; }
  frag="${url#*#}"
  [ -n "$frag" ]
  awk '/^```/ { fence = !fence; next } !fence && /^#+ / { sub(/^#+ +/, ""); print }' "${REPO_ROOT}/README.md" \
    | tr '[:upper:]' '[:lower:]' \
    | sed -e 's/[[:space:]]*$//' -e 's/[^a-z0-9 _-]//g' -e 's/ /-/g' \
    | grep -Fxq -- "$frag" || { echo "README.md has no heading whose anchor is #$frag"; return 1; }

  # Both installers and the wizard name the install line. The one line that
  # also adds the marketplace, so it stands by itself.
  local line="/plugin install usage-bars --marketplace briansmith80/claude-code-status-bar"
  grep -qF -- "$line" "${REPO_ROOT}/install.sh"
  grep -qF -- "$line" "${REPO_ROOT}/install.ps1"
  grep -qF -- "$line" "${REPO_ROOT}/commands/configure.md"
  # And the marketplace has it under that name.
  grep -q '"name": "usage-bars"' "${REPO_ROOT}/.claude-plugin/marketplace.json"
  grep -q '"name": "claude-code-status-bar"' "${REPO_ROOT}/.claude-plugin/marketplace.json"
}

@test "wide letters beside an explicit hint leave the week unstarted" {
  write_conf 'line1="dir mod_hint"' 'line2=""' max_width=80
  run_statusline '{"cwd":"/中文/app","display_name":"Opus","version":"2.1.358"}'
  assert_plain_contains 中文
  assert_plain_not_contains "moving bars"
  [ ! -e "$(stamp)" ]
}

@test "wide activity beside an explicit hint keeps the whole row" {
  command -v node || skip
  local d="$TEST_HOME/.claude"
  cp "$REPO_ROOT/statusline-helper.js" "$d/"
  touch "$TEST_HOME/t" "$d/.statusline-activity-cache.seen"
  printf '%s {"activity":"Read 中文.ts","next":0}\n' "$(date +%s)" > "$d/.statusline-activity-cache"
  write_conf 'line1="mod_hint activity"' 'line2=""' use_icons=false max_width=28
  run_statusline "{\"cwd\":\"/tmp\",\"display_name\":\"Opus\",\"version\":\"2.1.358\",\"transcript_path\":\"$TEST_HOME/t\"}"
  assert_plain_contains 中文.ts
  assert_plain_not_contains "moving bars"
}

@test "config glob options cannot break or hide the store scan" {
  write_conf 'shopt -s failglob'
  run_statusline "$NEW_JSON"
  assert_plain_contains "moving bars"
  mkdir -p "$TEST_HOME/.claude/plugins/store"
  touch "$TEST_HOME/.claude/plugins/store/usage-bars_test.json"
  write_conf 'shopt -s nullglob' 'set -f'
  run_statusline "$NEW_JSON"
  assert_plain_not_contains "moving bars"
}
