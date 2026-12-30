#!/usr/bin/env bats
#
# Security regression tests for the line-1 render.
#
# S-1: line 1 is printed with `printf '%s'` (never `%b`), and the script's own
#      colours / OSC 8 links carry REAL ESC bytes set at their source. So a
#      field carrying the printable TEXT "\033..." can never be decoded into a
#      live control sequence.
# S-3: model and vim.mode are passed through sanitize() like every other
#      displayed field, so a RAW ESC byte in them is stripped.

load test_helper

# ── S-1: escape *text* is never decoded ───────────────────────────────

@test "S-1: escape text in model or cwd is never decoded" {
  # Under NO_COLOR the script emits no escapes of its own, so ANY real ESC byte
  # in the output could only have come from decoding the untrusted field text.
  # Both at once: SGR text in the model, an OSC window-title in the cwd.
  run_statusline_env \
    '{"cwd":"/work/\033]0;PWNED\007x","model":{"display_name":"Opus\033[31mPWNED"},"context_window":{"used_percentage":10}}' \
    NO_COLOR=1 COLUMNS=200
  [ "$status" -eq 0 ]
  [[ "$output" != *$'\x1b'* ]] || { echo "real ESC byte"; return 1; }
  [[ "$output" != *$'\x07'* ]] || { echo "real BEL (OSC terminator)"; return 1; }
  [[ "$output" == *'\033[31mPWNED'* ]] || { echo "model text not literal: $output"; return 1; }
  [[ "$output" == *']0;PWNED'* ]] || { echo "cwd text not rendered: $output"; return 1; }

  # OSC title injection in model, WITH colours: the output legitimately holds
  # real ESC bytes (CLR_*), so the check is specific. The script never emits
  # OSC ]0; (only ]8; for hyperlinks), so a real ESC]0; could only be decoded.
  run_statusline \
    '{"cwd":"/tmp","model":{"display_name":"Opus\033]0;PWNED\007"},"context_window":{"used_percentage":10}}'
  [ "$status" -eq 0 ]
  [[ "$output" == *$'\x1b'* ]] || { echo "no colours, check is void"; return 1; }
  [[ "$output" != *$'\x1b]0;'* ]]    # no decoded set-window-title sequence
}

# ── S-3: raw ESC bytes are stripped from model / vim.mode ─────────────

@test "S-3: raw ESC bytes in model and vim.mode are stripped by sanitize" {
  local json
  json="$(printf '{"cwd":"/tmp","model":{"display_name":"Op\033[31mu\001\007\033s"},"vim":{"mode":"NOR\033[5mMAL"},"context_window":{"used_percentage":10}}')"
  run_statusline_env "$json" NO_COLOR=1 COLUMNS=200
  [ "$status" -eq 0 ]
  [[ "$output" != *$'\x1b'* ]] || { echo "raw ESC kept"; return 1; }
  [[ "$output" != *$'\x01'* && "$output" != *$'\x07'* ]] || { echo "raw control byte kept"; return 1; }
  assert_plain_contains "Opus"           # the visible text rejoins cleanly
  assert_plain_contains "NORMAL"         # so does the mode label
}
