#!/usr/bin/env bats
#
# The row margin (CC_ROW_MARGIN). Claude Code puts the window's whole width in
# COLUMNS, but the row it draws the status line in is 4 cells narrower, so a
# line that just fitted COLUMNS had its end cut with "…". With a Claude Code
# version on stdin the script counts with COLUMNS - 4: for lines 1 to 3 and for
# the activity line. Without one, COLUMNS counts in full as it always did, and
# max_width is taken as it is either way.

load test_helper

CC_JSON='{"cwd":"/tmp","version":"2.1.358","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000}}'
PLAIN_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000}}'
# The same two with a folder path that dir_style=auto can shorten (to "app").
CC_PATH_JSON='{"cwd":"/srv/www/clients/acme/app","version":"2.1.358","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000}}'
PLAIN_PATH_JSON='{"cwd":"/srv/www/clients/acme/app","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000}}'

require_node() {
  command -v node > /dev/null 2>&1 || skip "node not available"
}
require_git() {
  command -v git > /dev/null 2>&1 || skip "git not available"
}

# A git repo at $TEST_HOME/work on branch "mybranch" (as in layout.bats), and
# the JSON for it. $1: "cc" for a version on stdin.
make_repo() {
  git -c core.fsmonitor=false init -q -b mybranch "${TEST_HOME}/work"
  git -C "${TEST_HOME}/work" config user.email t@t
  git -C "${TEST_HOME}/work" config user.name t
  echo a > "${TEST_HOME}/work/f.txt"
  git -C "${TEST_HOME}/work" -c core.fsmonitor=false add f.txt
  git -C "${TEST_HOME}/work" -c core.fsmonitor=false commit -qm one
}
repo_json() {
  local ver=""; [ "${1:-}" = "cc" ] && ver='"version":"2.1.358",'
  printf '{%s"cwd":"%s/work","model":{"display_name":"Opus"},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000}}' "$ver" "$TEST_HOME"
}

# Line $1 of the output without colours and links.
plain_line() {
  local esc=$'\x1b'
  printf '%s\n' "$output" | sed -n "${1}p" \
    | sed -e "s/${esc}\[[0-9;]*[a-zA-Z]//g" -e "s/${esc}\]8;;[^${esc}]*${esc}\\\\//g"
}

# How many cells line $1 takes, into REPLY.
line_width() {
  local line; line="$(plain_line "$1")"
  REPLY=${#line}
}

# The hint for the moving bars is another matter (mod_hint.bats), and a path
# that shortens itself would blur which part went.
margin_conf() {
  write_conf "show_mod_hint=false" "dir_style=full" "$@"
}

# The same JSON with a model name of $1 letters ("◆ " and the name: $1 + 2
# cells). $2: "cc" for a version on stdin.
named_json() {
  local name; name="$(printf 'M%.0s' $(seq 1 "$1"))"
  local ver=""; [ "${2:-}" = "cc" ] && ver='"version":"2.1.358",'
  printf '{%s"cwd":"/tmp","model":{"display_name":"%s"},"cost":{"total_cost_usd":1.25}}' "$ver" "$name"
}

# An activity line that needs no helper run: the cache is fresh and the
# transcript is older than the marker of the last run. $1: the text.
seed_activity() {
  cp "${REPO_ROOT}/statusline-helper.js" "${TEST_HOME}/.claude/statusline-helper.js"
  printf '{"x":1}\n' > "${TEST_HOME}/t.jsonl"
  printf '%s {"activity":"%s"}\n' "$(date +%s)" "$1" > "${TEST_HOME}/.claude/.statusline-activity-cache"
  : > "${TEST_HOME}/.claude/.statusline-activity-cache.seen"
}
act_json() {
  local ver=""; [ "${1:-}" = "cc" ] && ver='"version":"2.1.358",'
  printf '{%s"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"transcript_path":"%s/t.jsonl"}' "$ver" "$TEST_HOME"
}

@test "row margin: with a version on stdin, a line that only just fits COLUMNS loses its last part" {
  margin_conf
  run_statusline_env "$CC_JSON" "COLUMNS=300"
  [ "$status" -eq 0 ]
  local full w c; full="$(plain_line 1)"; line_width 1; w=$REPLY
  [[ "$full" == "/tmp  ◆ Opus  "*"2h13m  \$1.25" ]] || { echo "$full"; return 1; }
  # The row holds COLUMNS - 4 cells. A window 0 to 3 cells wider than the
  # line is where Claude Code cut its end: there a part goes, and what is left
  # fits the row.
  for c in "$w" $(( w + 1 )) $(( w + 2 )) $(( w + 3 )); do
    run_statusline_env "$CC_JSON" "COLUMNS=$c"
    line_width 1
    [ "$REPLY" -lt "$w" ] || { echo "COLUMNS=$c: still whole: $(plain_line 1)"; return 1; }
    [ "$REPLY" -le $(( c - 4 )) ] || { echo "COLUMNS=$c: $REPLY cells: $(plain_line 1)"; return 1; }
    [[ "$(plain_line 1)" == "/tmp  ◆ Opus  "* ]]
    [[ "$(plain_line 1)" != *"…"* ]]
  done
  # From 4 cells more it is whole.
  for c in $(( w + 4 )) $(( w + 5 )) $(( w + 60 )); do
    run_statusline_env "$CC_JSON" "COLUMNS=$c"
    [ "$(plain_line 1)" = "$full" ] || { echo "COLUMNS=$c: $(plain_line 1)"; return 1; }
  done
}

@test "row margin: without a version on stdin COLUMNS counts in full, as it always did" {
  margin_conf
  run_statusline_env "$PLAIN_JSON" "COLUMNS=300"
  local full w c; full="$(plain_line 1)"; line_width 1; w=$REPLY
  for c in "$w" $(( w + 1 )) $(( w + 2 )) $(( w + 3 )) $(( w + 4 )); do
    run_statusline_env "$PLAIN_JSON" "COLUMNS=$c"
    [ "$(plain_line 1)" = "$full" ] || { echo "COLUMNS=$c: $(plain_line 1)"; return 1; }
  done
  run_statusline_env "$PLAIN_JSON" "COLUMNS=$(( w - 1 ))"
  line_width 1
  [ "$REPLY" -lt "$w" ]
}

@test "row margin: lines 2 and 3 keep the same 4 cells free" {
  local n w c full
  for n in 2 3; do
    if [ "$n" = "2" ]; then
      margin_conf 'line1="model"' 'line2="dir context duration cost"'
    else
      margin_conf 'line1="model"' 'line2="dir"' 'line3="context duration cost"'
    fi
    run_statusline_env "$CC_JSON" "COLUMNS=300"
    full="$(plain_line "$n")"; line_width "$n"; w=$REPLY
    [[ "$full" == *"2h13m  \$1.25" ]] || { echo "line $n: $full"; return 1; }
    for c in "$w" $(( w + 3 )); do
      run_statusline_env "$CC_JSON" "COLUMNS=$c"
      line_width "$n"
      [ "$REPLY" -lt "$w" ] || { echo "line $n, COLUMNS=$c: still whole"; return 1; }
      [ "$REPLY" -le $(( c - 4 )) ] || { echo "line $n, COLUMNS=$c: $REPLY cells"; return 1; }
      # Without a version the same window shows it whole.
      run_statusline_env "$PLAIN_JSON" "COLUMNS=$c"
      [ "$(plain_line "$n")" = "$full" ] || { echo "line $n, COLUMNS=$c, no version: $(plain_line "$n")"; return 1; }
    done
    run_statusline_env "$CC_JSON" "COLUMNS=$(( w + 4 ))"
    [ "$(plain_line "$n")" = "$full" ] || { echo "line $n: $(plain_line "$n")"; return 1; }
  done
}

@test "row margin: the folder path shortens by the same count" {
  # dir_style=auto: the path gives way where the line does not fit the row.
  write_conf "show_mod_hint=false"
  local w
  run_statusline_env "$CC_PATH_JSON" "COLUMNS=300"
  line_width 1; w=$REPLY
  [[ "$(plain_line 1)" == "/srv/www/clients/acme/app  "* ]] || { echo "$(plain_line 1)"; return 1; }
  run_statusline_env "$CC_PATH_JSON" "COLUMNS=$(( w + 3 ))"
  [[ "$(plain_line 1)" == "app  "*"\$1.25" ]] || { echo "$(plain_line 1)"; return 1; }
  run_statusline_env "$CC_PATH_JSON" "COLUMNS=$(( w + 4 ))"
  [[ "$(plain_line 1)" == "/srv/www/clients/acme/app  "*"\$1.25" ]] || { echo "$(plain_line 1)"; return 1; }
  # Without a version the path is whole in both windows.
  run_statusline_env "$PLAIN_PATH_JSON" "COLUMNS=$(( w + 3 ))"
  [[ "$(plain_line 1)" == "/srv/www/clients/acme/app  "*"\$1.25" ]] || { echo "$(plain_line 1)"; return 1; }
}

@test "row margin: a grouped bar (use_groups) counts its brackets and stays inside the row" {
  local json='{"cwd":"/tmp","version":"2.1.358","model":{"display_name":"Opus"},"context_window":{"used_percentage":40},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000,"total_lines_added":10,"total_lines_removed":3}}'
  margin_conf "use_groups=true"
  run_statusline_env "$json" "COLUMNS=300"
  local full w c; full="$(plain_line 1)"; line_width 1; w=$REPLY
  [[ "$full" == *"["*"]"*"["*"]"* ]] || { echo "no groups: $full"; return 1; }
  # Every width from far too narrow to roomy: never wider than the row, and
  # whole as soon as the row holds it.
  for (( c = 24; c <= w + 6; c++ )); do
    run_statusline_env "$json" "COLUMNS=$c"
    line_width 1
    [ "$REPLY" -le $(( c - 4 )) ] || { echo "COLUMNS=$c: $REPLY cells: $(plain_line 1)"; return 1; }
    if [ "$c" -ge $(( w + 4 )) ]; then
      [ "$(plain_line 1)" = "$full" ] || { echo "COLUMNS=$c: $(plain_line 1)"; return 1; }
    fi
  done
}

@test "row margin: max_width is taken as it is" {
  margin_conf
  run_statusline_env "$CC_JSON" "COLUMNS=300"
  local full w; full="$(plain_line 1)"; line_width 1; w=$REPLY
  # Exactly as wide as the line: whole, whatever COLUMNS says.
  margin_conf "max_width=$w"
  run_statusline_env "$CC_JSON" "COLUMNS=$w"
  [ "$(plain_line 1)" = "$full" ] || { echo "$(plain_line 1)"; return 1; }
  run_statusline_env "$CC_JSON" "COLUMNS=40"
  [ "$(plain_line 1)" = "$full" ] || { echo "$(plain_line 1)"; return 1; }
  # One cell less and a part goes.
  margin_conf "max_width=$(( w - 1 ))"
  run_statusline_env "$CC_JSON" "COLUMNS=300"
  line_width 1
  [ "$REPLY" -lt "$w" ]
}

@test "row margin: it never takes the width under 20 cells" {
  margin_conf 'line1="model cost"'
  local c
  # A line of 21 cells: it fits a window of 25 (a row of 21), not one of 24.
  run_statusline_env "$(named_json 12 cc)" "COLUMNS=25"
  [ "$(plain_line 1)" = "◆ MMMMMMMMMMMM  \$1.25" ] || { echo "$(plain_line 1)"; return 1; }
  run_statusline_env "$(named_json 12 cc)" "COLUMNS=24"
  [ "$(plain_line 1)" = "◆ MMMMMMMMMMMM" ] || { echo "$(plain_line 1)"; return 1; }
  # A line of 20 cells: whole down to a window of 20, as 21 to 23 give a row
  # of 20 and not of 17 to 19.
  for c in 24 23 22 21 20; do
    run_statusline_env "$(named_json 11 cc)" "COLUMNS=$c"
    [ "$(plain_line 1)" = "◆ MMMMMMMMMMM  \$1.25" ] || { echo "COLUMNS=$c: $(plain_line 1)"; return 1; }
  done
  # 20 cells or fewer are left alone: 19 is 19, with and without a version.
  run_statusline_env "$(named_json 11 cc)" "COLUMNS=19"
  [ "$(plain_line 1)" = "◆ MMMMMMMMMMM" ] || { echo "$(plain_line 1)"; return 1; }
  run_statusline_env "$(named_json 9 cc)" "COLUMNS=18"
  [ "$(plain_line 1)" = "◆ MMMMMMMMM  \$1.25" ] || { echo "$(plain_line 1)"; return 1; }
  run_statusline_env "$(named_json 9)" "COLUMNS=18"
  [ "$(plain_line 1)" = "◆ MMMMMMMMM  \$1.25" ] || { echo "$(plain_line 1)"; return 1; }
}

@test "row margin: without COLUMNS there is none, from tput or the fallback of 120" {
  margin_conf 'line1="model cost"'
  local ver bin="${TEST_HOME}/bin"
  mkdir -p "$bin"
  # tput says 60: a line of 60 cells is whole, one of 61 loses its last part,
  # with and without a version.
  printf '#!/bin/sh\necho 60\n' > "$bin/tput"; chmod +x "$bin/tput"
  for ver in cc ""; do
    run_statusline_env "$(named_json 51 "$ver")" -u COLUMNS "PATH=${bin}:${PATH}"
    [ "$status" -eq 0 ]
    line_width 1
    [ "$REPLY" -eq 60 ] || { echo "[$ver] tput 60: $REPLY cells: $(plain_line 1)"; return 1; }
    run_statusline_env "$(named_json 52 "$ver")" -u COLUMNS "PATH=${bin}:${PATH}"
    line_width 1
    [ "$REPLY" -eq 54 ] || { echo "[$ver] tput 60: $REPLY cells: $(plain_line 1)"; return 1; }
  done
  # tput says nothing: 120.
  printf '#!/bin/sh\nexit 1\n' > "$bin/tput"
  for ver in cc ""; do
    run_statusline_env "$(named_json 111 "$ver")" -u COLUMNS "PATH=${bin}:${PATH}"
    line_width 1
    [ "$REPLY" -eq 120 ] || { echo "[$ver] no tput: $REPLY cells"; return 1; }
    run_statusline_env "$(named_json 112 "$ver")" -u COLUMNS "PATH=${bin}:${PATH}"
    line_width 1
    [ "$REPLY" -eq 114 ] || { echo "[$ver] no tput: $REPLY cells"; return 1; }
  done
}

@test "row margin: the activity line keeps 4 cells free too" {
  require_node
  margin_conf
  seed_activity "$(printf 'X%.0s' $(seq 1 120))"
  local c
  # A plain line is cut to the cell: COLUMNS - 4 with a version, COLUMNS without.
  for c in 40 80; do
    run_statusline_env "$(act_json cc)" "COLUMNS=$c"
    [ "$status" -eq 0 ]
    line_width 2
    [ "$REPLY" -eq $(( c - 4 )) ] || { echo "COLUMNS=$c: $REPLY cells"; return 1; }
    [[ "$(plain_line 2)" == *"…" ]]
    run_statusline_env "$(act_json)" "COLUMNS=$c"
    line_width 2
    [ "$REPLY" -eq "$c" ] || { echo "COLUMNS=$c, no version: $REPLY cells"; return 1; }
  done
  # The same floor of 20 cells.
  for c in 24 22 21 20; do
    run_statusline_env "$(act_json cc)" "COLUMNS=$c"
    line_width 2
    [ "$REPLY" -eq 20 ] || { echo "COLUMNS=$c: $REPLY cells"; return 1; }
  done
  run_statusline_env "$(act_json cc)" "COLUMNS=12"
  line_width 2
  [ "$REPLY" -eq 12 ]
}

@test "row margin: a coloured activity line drops whole parts to fit the row" {
  require_node
  margin_conf
  # Three parts of 17, 17 and 6 cells with "  │  " between them: 50 in all.
  seed_activity '{w}Bash{d} npm test 12s  │  {i}→{d} Read main.ts 1s  │  {e}✗ Edit{d}'
  # A row of 50 holds it all.
  run_statusline_env "$(act_json cc)" "COLUMNS=54"
  [ "$(plain_line 2)" = "Bash npm test 12s  │  → Read main.ts 1s  │  ✗ Edit" ] || { echo "$(plain_line 2)"; return 1; }
  # A window of 50 to 53 is a row of 46 to 49: the last part goes.
  run_statusline_env "$(act_json cc)" "COLUMNS=53"
  [ "$(plain_line 2)" = "Bash npm test 12s  │  → Read main.ts 1s …" ] || { echo "$(plain_line 2)"; return 1; }
  run_statusline_env "$(act_json cc)" "COLUMNS=50"
  [ "$(plain_line 2)" = "Bash npm test 12s  │  → Read main.ts 1s …" ] || { echo "$(plain_line 2)"; return 1; }
  # Without a version a window of 50 holds it all, as before.
  run_statusline_env "$(act_json)" "COLUMNS=50"
  [ "$(plain_line 2)" = "Bash npm test 12s  │  → Read main.ts 1s  │  ✗ Edit" ] || { echo "$(plain_line 2)"; return 1; }
}

@test "row margin: activity beside metrics on one line ends 4 cells before COLUMNS" {
  require_node
  margin_conf 'line1="model activity"' 'line2=""'
  seed_activity "$(printf 'X%.0s' $(seq 1 120))"
  run_statusline_env "$(act_json cc)" "COLUMNS=60"
  [ "$status" -eq 0 ]
  [[ "$(plain_line 1)" == "◆ Opus  XXXX"*"…" ]] || { echo "$(plain_line 1)"; return 1; }
  line_width 1
  [ "$REPLY" -eq 56 ] || { echo "$REPLY cells"; return 1; }
  run_statusline_env "$(act_json)" "COLUMNS=60"
  line_width 1
  [ "$REPLY" -eq 60 ] || { echo "no version: $REPLY cells"; return 1; }
}

@test "row margin: a branch printed apart from its folder is counted apart" {
  require_git
  make_repo
  # The duration stands between folder and branch, and it is the first part
  # to go in a narrow window.
  write_conf "show_mod_hint=false" "dir_style=basename" 'line1="dir duration branch model cost"'
  run_statusline_env "$(repo_json cc)" "COLUMNS=300"
  [ "$status" -eq 0 ]
  local full w c want cost='$1.25'
  full="$(plain_line 1)"; line_width 1; w=$REPLY
  [[ "$full" == "work  2h13m  "*"mybranch  ◆ Opus  ${cost}" ]] || { echo "$full"; return 1; }
  # Without the duration the branch is printed apart from the folder: two
  # blanks and its name, not " on " and its name. That line is 7 cells
  # shorter. It shows whole in a row of that width and in one a cell wider
  # (while the branch was counted with " on ", 2 cells too many, the cost
  # went as well).
  want="work  ${full#work  2h13m  }"
  for c in $(( w - 7 )) $(( w - 6 )); do
    run_statusline_env "$(repo_json cc)" "COLUMNS=$(( c + 4 ))"
    [ "$(plain_line 1)" = "$want" ] || { echo "row $c: $(plain_line 1)"; return 1; }
    run_statusline_env "$(repo_json)" "COLUMNS=$c"
    [ "$(plain_line 1)" = "$want" ] || { echo "row $c, no version: $(plain_line 1)"; return 1; }
  done
  # One cell less and the next part goes: never wider than the row.
  run_statusline_env "$(repo_json cc)" "COLUMNS=$(( w - 8 + 4 ))"
  [ "$(plain_line 1)" = "${want%  $cost}" ] || { echo "row $(( w - 8 )): $(plain_line 1)"; return 1; }
  # Folder and branch side by side keep " on " between them, counted as such.
  write_conf "show_mod_hint=false" "dir_style=basename" 'line1="dir branch model cost"'
  run_statusline_env "$(repo_json cc)" "COLUMNS=300"
  full="$(plain_line 1)"; line_width 1; w=$REPLY
  [[ "$full" == "work on "*"mybranch  ◆ Opus  ${cost}" ]] || { echo "$full"; return 1; }
  run_statusline_env "$(repo_json cc)" "COLUMNS=$(( w + 4 ))"
  [ "$(plain_line 1)" = "$full" ] || { echo "row $w: $(plain_line 1)"; return 1; }
  run_statusline_env "$(repo_json cc)" "COLUMNS=$(( w + 3 ))"
  [ "$(plain_line 1)" = "${full%  $cost}" ] || { echo "row $(( w - 1 )): $(plain_line 1)"; return 1; }
}

@test "row margin: activity beside metrics is left out where under 2 cells are left for it" {
  require_node
  seed_activity "$(printf 'X%.0s' $(seq 1 120))"
  # The parts by themselves.
  margin_conf 'line1="model context"' 'line2=""'
  run_statusline_env "$(act_json cc)" "COLUMNS=300"
  local parts w c
  parts="$(plain_line 1)"; line_width 1; w=$REPLY
  [[ "$parts" == "◆ Opus  "*"40%" ]] || { echo "$parts"; return 1; }
  margin_conf 'line1="model context activity"' 'line2=""'
  # The activity needs two blanks and 2 cells of its own. In a row that holds
  # the parts and up to 3 cells more there is no activity on the line, and the
  # line is never the parts with the whole activity after them.
  for c in "$w" $(( w + 1 )) $(( w + 2 )) $(( w + 3 )); do
    run_statusline_env "$(act_json cc)" "COLUMNS=$(( c + 4 ))"
    [ "$status" -eq 0 ]
    [ "$(plain_line 1)" = "$parts" ] || { echo "row $c: $(plain_line 1)"; return 1; }
    [ "$(printf '%s\n' "$output" | grep -c '')" -eq 1 ]
    run_statusline_env "$(act_json)" "COLUMNS=$c"
    [ "$(plain_line 1)" = "$parts" ] || { echo "row $c, no version: $(plain_line 1)"; return 1; }
  done
  # From 4 cells more it is there, cut to the row.
  run_statusline_env "$(act_json cc)" "COLUMNS=$(( w + 4 + 4 ))"
  [ "$(plain_line 1)" = "${parts}  X…" ] || { echo "row $(( w + 4 )): $(plain_line 1)"; return 1; }
  run_statusline_env "$(act_json cc)" "COLUMNS=$(( w + 14 + 4 ))"
  [ "$(plain_line 1)" = "${parts}  XXXXXXXXXXX…" ] || { echo "row $(( w + 14 )): $(plain_line 1)"; return 1; }
}

@test "row margin: max_width bounds the activity line too, alone and beside metrics" {
  require_node
  seed_activity "$(printf 'X%.0s' $(seq 1 120))"
  local ver c want
  # A line to itself: a max_width narrower than the row cuts it to max_width,
  # with and without a version on stdin. A max_width wider than the row never
  # makes it wider than the row (36 with the row margin, 40 without).
  margin_conf "max_width=60"
  for ver in cc ""; do
    for c in 120 40; do
      run_statusline_env "$(act_json "$ver")" "COLUMNS=$c"
      [ "$status" -eq 0 ]
      [[ "$(plain_line 2)" == "XXXX"*"…" ]] || { echo "[$ver] COLUMNS=$c: $(plain_line 2)"; return 1; }
      want=60
      if [ "$c" = "40" ]; then want=40; [ -n "$ver" ] && want=36; fi
      line_width 2
      [ "$REPLY" -eq "$want" ] || { echo "[$ver] COLUMNS=$c: $REPLY cells, want $want"; return 1; }
    done
  done
  # A max_width of 1 is no width to cut to: the row counts.
  # (Lines 1 to 3 have no room at that width, so the activity may be line 1.)
  margin_conf "max_width=1"
  run_statusline_env "$(act_json cc)" "COLUMNS=64"
  c=2; [[ "$(plain_line 1)" == "XXXX"* ]] && c=1
  line_width "$c"
  [ "$REPLY" -eq 60 ] || { echo "max_width=1: $REPLY cells in line $c of: $output"; return 1; }
  # Also where nothing else asks for the width.
  margin_conf "max_width=60" "enable_truncation=false"
  run_statusline_env "$(act_json cc)" "COLUMNS=120"
  line_width 2
  [ "$REPLY" -eq 60 ] || { echo "truncation off: $REPLY cells"; return 1; }
  # Beside metrics on one line: the line ends at max_width, or at the row
  # where that is narrower.
  margin_conf "max_width=60" 'line1="model activity"' 'line2=""'
  for c in 120 40; do
    run_statusline_env "$(act_json cc)" "COLUMNS=$c"
    [[ "$(plain_line 1)" == "◆ Opus  XXXX"*"…" ]] || { echo "COLUMNS=$c: $(plain_line 1)"; return 1; }
    want=60; [ "$c" = "40" ] && want=36
    line_width 1
    [ "$REPLY" -eq "$want" ] || { echo "beside metrics, COLUMNS=$c: $REPLY cells, want $want"; return 1; }
  done
  # A coloured line drops whole parts to fit max_width (50 cells in three
  # parts, see above).
  seed_activity '{w}Bash{d} npm test 12s  │  {i}→{d} Read main.ts 1s  │  {e}✗ Edit{d}'
  margin_conf "max_width=50"
  run_statusline_env "$(act_json cc)" "COLUMNS=120"
  [ "$(plain_line 2)" = "Bash npm test 12s  │  → Read main.ts 1s  │  ✗ Edit" ] || { echo "$(plain_line 2)"; return 1; }
  margin_conf "max_width=49"
  run_statusline_env "$(act_json cc)" "COLUMNS=120"
  [ "$(plain_line 2)" = "Bash npm test 12s  │  → Read main.ts 1s …" ] || { echo "$(plain_line 2)"; return 1; }
}
