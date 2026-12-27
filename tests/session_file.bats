#!/usr/bin/env bats
#
# Opt-in session file (session_file, v2.28.0).
#
# Claude Code tells only the status line the real context window size (1M vs
# 200k/400k); hooks never see it. With session_file=true the script keeps
# ~/.claude/.statusline-sessions/<session_id>.json up to date so another local
# tool can show each session's context use. These tests pin the file's shape,
# the default-off behaviour, the no-rewrite-when-unchanged rule and the
# escaping of Windows paths.

load test_helper

SESS_DIR_REL=".claude/.statusline-sessions"

sess_file() { echo "${TEST_HOME}/${SESS_DIR_REL}/$1.json"; }

full_json() {
  echo '{"session_id":"abc-123","cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":26,"context_window_size":1000000,"total_input_tokens":257000,"current_usage":{"input_tokens":5}}}'
}

# Everything before ,"at": (the part that must not change on an idle render).
body_of() { local c; c="$(cat "$1")"; printf '%s' "${c%,\"at\":*}"; }

@test "session_file is off by default: no file is written and --dump-config shows false" {
  run_statusline "$(full_json)"
  [ "$status" -eq 0 ]
  [ ! -e "${TEST_HOME}/${SESS_DIR_REL}" ]
  output="$(HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" --dump-config 2>/dev/null)"
  [[ "$output" == *"session_file=false"* ]]
}

@test "session_file=true writes the expected JSON for the session" {
  write_conf "session_file=true"
  run_statusline "$(full_json)"
  [ "$status" -eq 0 ]
  f="$(sess_file abc-123)"
  [ -f "$f" ]
  [ "$(body_of "$f")" = '{"session_id":"abc-123","context_window_size":1000000,"total_input_tokens":257000,"used_percentage":26,"compact_at":967000,"cwd":"/tmp"' ]
  at_re=',"at":[0-9]+}$'
  [[ "$(cat "$f")" =~ $at_re ]]
  # One line, nothing else in the folder (no temp file left behind)
  [ "$(wc -l < "$f" | tr -d ' ')" -eq 1 ]
  [ "$(ls -A "${TEST_HOME}/${SESS_DIR_REL}" | wc -l | tr -d ' ')" -eq 1 ]
  if command -v node > /dev/null 2>&1; then
    node -e 'JSON.parse(require("fs").readFileSync(0,"utf8"))' < "$f"
  fi
}

@test "turning session_file on leaves the bar's output byte-identical" {
  run_statusline "$(full_json)"
  off="$output"
  write_conf "session_file=true"
  run_statusline "$(full_json)"
  [ "$status" -eq 0 ]
  [ "$output" = "$off" ]
  [ -f "$(sess_file abc-123)" ]
}

@test "an unchanged render does not rewrite the file; a changed value does" {
  write_conf "session_file=true"
  run_statusline "$(full_json)"
  f="$(sess_file abc-123)"
  # Stamp a sentinel "at" so any rewrite is visible without relying on mtimes
  printf '%s,"at":1}\n' "$(body_of "$f")" > "$f"
  run_statusline "$(full_json)"
  [[ "$(cat "$f")" == *',"at":1}' ]]
  # A new token count is a change: rewritten with a real timestamp
  run_statusline '{"session_id":"abc-123","cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":27,"context_window_size":1000000,"total_input_tokens":270000}}'
  [[ "$(cat "$f")" != *',"at":1}' ]]
  [[ "$(cat "$f")" == *'"total_input_tokens":270000,"used_percentage":27,'* ]]
}

@test "a Windows cwd with backslashes is written as valid JSON" {
  write_conf "session_file=true"
  run_statusline '{"session_id":"win-1","cwd":"C:\\Users\\nobody\\loadout","model":{"display_name":"Opus"},"context_window":{"used_percentage":5,"context_window_size":200000,"total_input_tokens":10000}}'
  f="$(sess_file win-1)"
  [ -f "$f" ]
  [[ "$(cat "$f")" == *'"cwd":"C:\\Users\\nobody\\loadout","at":'* ]]
  if command -v node > /dev/null 2>&1; then
    decoded="$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0,"utf8")).cwd)' < "$f")"
    [ "$decoded" = 'C:\Users\nobody\loadout' ]
  fi
}

@test "a missing context_window writes nulls, never a guess" {
  write_conf "session_file=true"
  run_statusline '{"session_id":"nul-1","model":{"display_name":"Opus"}}'
  [ "$status" -eq 0 ]
  [ "$(body_of "$(sess_file nul-1)")" = '{"session_id":"nul-1","context_window_size":null,"total_input_tokens":null,"used_percentage":null,"compact_at":null,"cwd":null' ]
}

@test "compact_at follows the auto-compact window and is null when compaction is off" {
  write_conf "session_file=true"
  f="$(sess_file abc-123)"
  run_statusline_env "$(full_json)" "CLAUDE_CODE_AUTO_COMPACT_WINDOW=400000"
  [[ "$(cat "$f")" == *'"compact_at":367000,'* ]]
  run_statusline_env "$(full_json)" "DISABLE_AUTO_COMPACT=1"
  [[ "$(cat "$f")" == *'"compact_at":null,'* ]]
  # Resolved the same way when the context bar itself is hidden
  write_conf "session_file=true" "show_context_bar=false"
  run_statusline "$(full_json)"
  [[ "$(cat "$f")" == *'"compact_at":967000,'* ]]
}

@test "no session_id means no session file" {
  write_conf "session_file=true"
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":26,"context_window_size":1000000}}'
  [ "$status" -eq 0 ]
  [ ! -e "${TEST_HOME}/${SESS_DIR_REL}" ]
}

@test "--uninstall removes the session files folder" {
  mkdir -p "${TEST_HOME}/${SESS_DIR_REL}"
  printf '{}\n' > "$(sess_file abc-123)"
  run bash -c "printf 'y\nn\n' | HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --uninstall"
  [ "$status" -eq 0 ]
  [ ! -e "${TEST_HOME}/${SESS_DIR_REL}" ]
}

@test "compact_at follows the window Claude Code counts against, bar on or off" {
  local shown
  for shown in true false; do
    write_conf "session_file=true" "show_context_bar=${shown}"
    run_statusline '{"version":"2.1.358","session_id":"win-400","cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":27,"context_window_size":1000000,"total_input_tokens":107000}}'
    [[ "$(cat "$(sess_file win-400)")" == *'"context_window_size":1000000,"total_input_tokens":107000,"used_percentage":27,"compact_at":367000,'* ]]
    rm -f "$(sess_file win-400)"
  done
}
