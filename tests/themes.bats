#!/usr/bin/env bats
#
# Theme tests. The script applies one of eight palettes via apply_theme().
# - non-mono themes must emit at least one ANSI CSI sequence (\033[)
# - mono must emit zero CSI sequences
# - NO_COLOR=1 must force mono behaviour regardless of theme

load test_helper

JSON='{"cwd":"/tmp","display_name":"Sonnet","used_percentage":40,"total_cost_usd":0.10}'

# Helper: count ANSI CSI introducer bytes (ESC + [) in $output.
csi_count() {
  # printf '%s' keeps the literal ESC character that the script emits.
  printf '%s' "$output" | LC_ALL=C tr -cd $'\x1b' | wc -c | tr -d ' '
}

@test "every colour theme emits ANSI escapes; mono and NO_COLOR emit none" {
  local theme
  for theme in default nord dracula solarized tokyo-night catppuccin matrix; do
    write_conf "colour_theme=${theme}"
    run_statusline "$JSON"
    [ "$status" -eq 0 ] || { echo "${theme}: status $status"; return 1; }
    [ "$(csi_count)" -gt 0 ] || { echo "${theme}: no escapes: $output"; return 1; }
  done
  write_conf "colour_theme=mono"
  run_statusline "$JSON"
  [ "$status" -eq 0 ]
  [ "$(csi_count)" -eq 0 ] || { echo "mono: $(csi_count) escapes"; return 1; }
  # NO_COLOR forces mono behaviour
  write_conf "colour_theme=dracula"
  run_statusline_env "$JSON" "NO_COLOR=1"
  [ "$status" -eq 0 ]
  [ "$(csi_count)" -eq 0 ] || { echo "NO_COLOR: $(csi_count) escapes"; return 1; }
}

@test "24-bit and 256-colour output, and STATUSLINE_TRUECOLOR beats COLORTERM" {
  write_conf "colour_theme=tokyo-night"
  run_statusline_env "$JSON" "STATUSLINE_TRUECOLOR=1"
  [ "$status" -eq 0 ]
  [[ "$output" == *"38;2;90;123;240"* ]] || { echo "truecolour: $output"; return 1; }   # tokyo-night dir #5a7bf0
  run_statusline_env "$JSON" "STATUSLINE_TRUECOLOR=0"
  [ "$status" -eq 0 ]
  [[ "$output" == *"38;5;"* ]] || { echo "256 fallback: $output"; return 1; }
  [[ "$output" != *"38;2;"* ]] || { echo "256 fallback has 24-bit: $output"; return 1; }
  write_conf "colour_theme=nord"
  run_statusline_env "$JSON" "COLORTERM=truecolor" "STATUSLINE_TRUECOLOR=0"
  [ "$status" -eq 0 ]
  [[ "$output" != *"38;2;"* ]]
}
