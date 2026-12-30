#!/usr/bin/env bats
#
# Opt-in styling: gradient progress bars (theme ramp or fixed "heat"), and the
# --demo theme preview. Both off by default.

load test_helper

JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":78,"context_window_size":200000},"total_cost_usd":1.0,"rate_limits":{"five_hour":{"used_percentage":42,"resets_at":4102444800}}}'
# Context-only payload: exactly one progress bar, so a single-bar colour count
# is unambiguous (no usage bars adding their own colour).
GRAD_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":78,"context_window_size":200000}}'

# Count distinct truecolour fills immediately preceding a filled bar cell.
bar_fill_colours() {
  printf '%s' "$output" | grep -oE '38;2;[0-9;]+m█' | sort -u | wc -l | tr -d ' '
}

@test "bar_gradient: smooth per cell when true and by default, flat when false, fixed ramp with heat" {
  # ~7 filled cells at 78%; interpolation should give well more than the old
  # 4 ramp stops, so assert a smooth spread, not banding.
  write_conf "colour_theme=tokyo-night" "bar_gradient=true"
  run_statusline_env "$GRAD_JSON" "STATUSLINE_TRUECOLOR=1"
  [ "$status" -eq 0 ]
  [ "$(bar_fill_colours)" -ge 5 ] || { echo "bar_gradient=true: $(bar_fill_colours) colours"; return 1; }

  # No bar_gradient line: the default is on.
  write_conf "colour_theme=tokyo-night"
  run_statusline_env "$GRAD_JSON" "STATUSLINE_TRUECOLOR=1"
  [ "$status" -eq 0 ]
  [ "$(bar_fill_colours)" -ge 5 ] || { echo "default: $(bar_fill_colours) colours"; return 1; }

  write_conf "colour_theme=tokyo-night" "bar_gradient=false"
  run_statusline_env "$GRAD_JSON" "STATUSLINE_TRUECOLOR=1"
  [ "$status" -eq 0 ]
  [ "$(bar_fill_colours)" -le 1 ] || { echo "bar_gradient=false: $(bar_fill_colours) colours"; return 1; }

  # heat: a fixed green->red ramp regardless of theme. 100% so the final cell
  # reaches the red stop, on the all-green matrix theme.
  write_conf "colour_theme=matrix" "bar_gradient=heat"
  run_statusline_env '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":100,"context_window_size":200000}}' "STATUSLINE_TRUECOLOR=1"
  [ "$status" -eq 0 ]
  [[ "$output" == *"38;2;255;65;54"* ]]   # red end, so it is not the theme ramp
}

@test "--demo: one theme renders the full scene, all cycles the eight themes" {
  output="$(HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" --demo nord 2>/dev/null)"
  status=$?
  [ "$status" -eq 0 ]
  [[ "$output" == *"── nord ──"* ]] || { echo "no nord header: $output"; return 1; }
  # Regression: demo mode forces no-truncation, so the model, both usage bars,
  # and cost always survive regardless of terminal width.
  [[ "$output" == *"Opus 4.8 (1M)"* ]] || { echo "model, with the \" context\" trimmed: $output"; return 1; }
  [[ "$output" == *"5hr ("* ]] || { echo "5-hour bar: $output"; return 1; }
  [[ "$output" == *"wk ("* ]] || { echo "weekly bar: $output"; return 1; }
  [[ "$output" == *'$0.45'* ]] || { echo "cost: $output"; return 1; }
  # Tokens kept below the auto-compact warning band.
  [[ "$output" != *"▲"* ]] || { echo "warning shown: $output"; return 1; }

  output="$(HOME="${TEST_HOME}" bash "${STATUSLINE_SCRIPT}" --demo all 2>/dev/null)"
  [ "$(printf '%s' "$output" | grep -c '^── ')" -eq 8 ]
}

@test "env STATUSLINE_THEME wins over the conf, and a STATUSLINE_THEME conf line does nothing" {
  write_conf "colour_theme=nord"
  run_statusline_env "$JSON" "STATUSLINE_TRUECOLOR=1" "STATUSLINE_THEME=matrix"
  [ "$status" -eq 0 ]
  [[ "$output" == *"38;2;0;255;65"* ]] || { echo "conf nord beat env matrix: $output"; return 1; }   # matrix dir
  # A conf STATUSLINE_THEME must NOT clobber a real env override (the --demo bug).
  write_conf "colour_theme=dracula" "STATUSLINE_THEME=mono"
  run_statusline_env "$JSON" "STATUSLINE_TRUECOLOR=1" "STATUSLINE_THEME=matrix"
  [ "$status" -eq 0 ]
  [[ "$output" == *"38;2;0;255;65"* ]]   # env matrix wins over both conf lines
}
