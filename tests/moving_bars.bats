#!/usr/bin/env bats
#
# Parity between the moving bars mod (mods/moving-bars, TypeScript) and the bar
# (statusline-command.sh): the same pacing/forecast vectors must give the same
# answers, and the mod's copy of the theme palettes must match apply_palette.
# The mod's own suite (`claude plugin test mods/moving-bars`) runs the same
# vectors through the TypeScript side.

load test_helper

MOD="${REPO_ROOT}/mods/moving-bars"

# Pull the three pure functions out of the script without running it.
load_pacing_fns() {
  eval "$(sed -n '/^iso_to_epoch()/,/^}/p;/^calc_pacing_target()/,/^}/p;/^calc_forecast()/,/^}/p' "$STATUSLINE_SCRIPT")"
}

@test "pacing vectors: bash gives the mod's expected pace and forecast" {
  load_pacing_fns
  NOW_EPOCH=1793700000
  local n=0 off win used pace fc got
  while read -r off win used pace fc; do
    n=$((n + 1))
    calc_pacing_target $((NOW_EPOCH + off)) "$win" || true
    [ "$REPLY" = "$pace" ] || { echo "vector $n ($off $win $used): pace $REPLY, mod expects $pace"; return 1; }
    if calc_forecast $((NOW_EPOCH + off)) "$win" "$used"; then got=$REPLY; else got=null; fi
    [ "$got" = "$fc" ] || { echo "vector $n ($off $win $used): forecast $got, mod expects $fc"; return 1; }
  done < <(sed -n "s/^ *\[\(-*[0-9]*\), *\([0-9]*\), *\([0-9]*\), *\([0-9]*\), *\([^]]*\)\].*/\1 \2 \3 \4 \5/p" "$MOD/tests/vectors.ts" | tr -d "'")
  [ "$n" -ge 8 ]
}

@test "theme palettes: the mod's copy matches apply_palette" {
  local name bash_hex mod_hex
  for name in nord dracula solarized tokyo-night catppuccin matrix; do
    # bash: apply_palette roles 11-18 (bar_ok bar_med bar_high pace ramp0..3)
    bash_hex="$(sed -n "/^    ${name})/,/apply_palette/p" "$STATUSLINE_SCRIPT" \
      | sed -n 's/.*apply_palette //p' | tr -d ';' \
      | awk '{print $11, $12, $13, $14, $15, $16, $17, $18}')"
    mod_hex="$(grep "^  '\{0,1\}${name}'\{0,1\}: named(" "$MOD/hooks/theme.ts" \
      | sed "s/.*named(//; s/).*//; s/[',]//g")"
    [ -n "$bash_hex" ] && [ -n "$mod_hex" ] || { echo "$name: not found in one side"; return 1; }
    [ "$bash_hex" = "$mod_hex" ] || { echo "$name: bash [$bash_hex] mod [$mod_hex]"; return 1; }
  done
}

@test "theme palettes: the default heat ramp matches" {
  local bash_hex mod_hex
  bash_hex="$(sed -n 's/^ *RAMP_HEX="\([0-9a-f][0-9a-f ]*\)".*/\1/p' "$STATUSLINE_SCRIPT" | head -1)"
  mod_hex="$(sed -n "s/^const HEAT = \[\(.*\)\].*/\1/p" "$MOD/hooks/theme.ts" | sed "s/[',#]//g; s/  */ /g")"
  [ -n "$bash_hex" ] && [ "$bash_hex" = "$mod_hex" ] || { echo "bash [$bash_hex] mod [$mod_hex]"; return 1; }
}

@test "context vectors: the bar's window size and warning are the mod's" {
  local n=0 win tokens of near out
  unset CLAUDE_CODE_AUTO_COMPACT_WINDOW DISABLE_AUTO_COMPACT DISABLE_COMPACT
  while IFS='|' read -r win tokens of near; do
    n=$((n + 1))
    out="$(printf '{"cwd":"/tmp","display_name":"Opus","context_window":{"used_percentage":%s,"context_window_size":%s,"total_input_tokens":%s}}' \
      $((tokens * 100 / win)) "$win" "$tokens" | HOME="$TEST_HOME" NO_COLOR=1 bash "$STATUSLINE_SCRIPT")"
    case "$out" in *"% $of "*|*"% $of") ;; *) echo "vector $n: no [$of] in [$out]"; return 1 ;; esac
    case "$out" in *▲*) got=true ;; *) got=false ;; esac
    [ "$got" = "$near" ] || { echo "vector $n ($win $tokens): warns $got, mod expects $near: $out"; return 1; }
  done < <(sed -n "s/^ *\[\([0-9]*\), *\([0-9]*\), *'\([^']*\)', *\([a-z]*\)\].*/\1|\2|\3|\4/p" "$MOD/tests/vectors.ts")
  [ "$n" -ge 5 ]
}

@test "the bar writes its context and limits the way the mod looks for them" {
  local ctx five week now extra out line part found
  unset CLAUDE_CODE_AUTO_COMPACT_WINDOW DISABLE_AUTO_COMPACT DISABLE_COMPACT
  ctx="$(sed -n 's|^  context: /\(.*\)/,$|\1|p' "$MOD/hooks/below.ts")"
  five="$(sed -n 's|^  five_hour: /\(.*\)/,$|\1|p' "$MOD/hooks/below.ts")"
  week="$(sed -n 's|^  seven_day: /\(.*\)/,$|\1|p' "$MOD/hooks/below.ts")"
  [ -n "$ctx" ] && [ -n "$five" ] && [ -n "$week" ]
  now=$(date +%s)
  # Calm, too fast with a full context, and with clock labels and wide bars.
  for extra in "10 20000 5 3" "92 184000 95 97" "0 0 100 100"; do
    set -- $extra
    for conf in "" "usage_label=clock" "bar_width=25" "bar_gradient=false" "colour_theme=dracula"; do
      echo "$conf" > "${TEST_HOME}/.claude/statusline.conf"
      out="$(printf '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":%s,"context_window_size":200000,"total_input_tokens":%s},"rate_limits":{"five_hour":{"used_percentage":%s,"resets_at":%s},"seven_day":{"used_percentage":%s,"resets_at":%s}}}' \
        "$1" "$2" "$3" $((now + 7200)) "$4" $((now + 300000)) | HOME="$TEST_HOME" COLUMNS=250 bash "$STATUSLINE_SCRIPT" | strip_ansi)"
      found=""
      while IFS= read -r part; do
        [[ "$part" =~ $ctx ]] && found="${found}c"
        [[ "$part" =~ $five ]] && found="${found}5"
        [[ "$part" =~ $week ]] && found="${found}w"
      done < <(printf '%s\n' "$out" | awk '{gsub(/  +/, "\n"); print}')
      [ "$found" = "c5w" ] || { echo "[$extra] [$conf] found [$found] in: $out"; return 1; }
    done
  done
}
