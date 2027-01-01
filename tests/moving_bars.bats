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

# One line with more than fits in 80 columns, as Claude Code sends it. $1: the
# window's size, or nothing for a Claude Code too old to say.
full_json() {
  local now; now=$(date +%s)
  printf '{"session_id":"me-1","cwd":"/tmp","model":{"display_name":"Opus"},"effort":{"level":"high"},"context_window":{"used_percentage":50%s,"total_input_tokens":100000,"total_output_tokens":900},"cost":{"total_cost_usd":1.25,"total_duration_ms":7980000},"rate_limits":{"five_hour":{"used_percentage":5,"resets_at":%s},"seven_day":{"used_percentage":3,"resets_at":%s}}}' \
    "${1:+,\"context_window_size\":$1}" $((now + 7230)) $((now + 300030))
}
ABOVE="context usage_5h usage_7d"

@test "parts that show above leave their room to the others, and are still there" {
  run_statusline_env "$(full_json 200000)" "COLUMNS=80"
  local before; before="$(strip_ansi "$output")"
  [[ "$before" != *'$1.25'* ]] || return 1
  run_statusline_env "$(full_json 200000)" "COLUMNS=80" "STATUSLINE_ABOVE=me-1 $ABOVE"
  local after part rest; after="$(strip_ansi "$output")"
  for part in 'eff:high' '$1.25' '2h13m' '50% of 200k' '5hr (' 'wk ('; do
    [[ "$after" == *"$part"* ]] || { echo "no [$part] in [$after]"; return 1; }
  done
  # What the mod leaves of it fits.
  rest="$(printf '%s' "$after" | awk '{gsub(/  +/, "\n"); print}' | grep -v '[█░│]' | awk '{n += length($0) + 2} END {print n - 2}')"
  [ "$rest" -le 80 ] || { echo "$rest wide: [$after]"; return 1; }
}

# A promotion called $1 that runs for another 6 and a half days.
seed_promo() {
  local now; now=$(date +%s)
  printf '%s %s %s %s\n' "$now" $((now - 60)) $((now + 561630)) "$1" > "${TEST_HOME}/.claude/.statusline-promo-cache"
}

@test "the promotion is kept and written the way the mod looks for it" {
  local bash_re mod_re label
  bash_re="$(sed -n "s/^PROMO_CACHE_RE='\(.*\)'$/\1/p" "$STATUSLINE_SCRIPT" | tr -d '()?')"
  mod_re="$(sed -n 's|^const KEPT = /\(.*\)/$|\1|p' "$MOD/hooks/promo.ts" | tr -d '()?')"
  [ -n "$bash_re" ] && [ "$bash_re" = "$mod_re" ] || { echo "bash [$bash_re] mod [$mod_re]"; return 1; }
  # `<label> usage (<time left>)`, two blanks from the next part.
  for label in "2x" "1.5x more"; do
    seed_promo "$label"
    run_statusline_env "$(full_json 200000)" "COLUMNS=250"
    strip_ansi "$output" | awk '{gsub(/  +/, "\n"); print}' | grep -Fxq "${label} usage (6d12h)" || { strip_ansi "$output"; return 1; }
  done
}

@test "the promotion leaves its room too when a card tells it" {
  local before after
  seed_promo "2x"
  run_statusline_env "$(full_json 200000)" "COLUMNS=45" "STATUSLINE_ABOVE=me-1 $ABOVE"
  before="$(strip_ansi "$output")"
  run_statusline_env "$(full_json 200000)" "COLUMNS=45" "STATUSLINE_ABOVE=me-1 $ABOVE usage_promo"
  after="$(strip_ansi "$output")"
  # Still printed, and something else has its place.
  [[ "$after" == *"2x usage (6d12h)"* ]] || { echo "$after"; return 1; }
  [ "${#after}" -gt "${#before}" ] || { echo "[$before] [$after]"; return 1; }
}

@test "the word of another session, or none that is known, changes nothing" {
  local before word
  run_statusline_env "$(full_json 200000)" "COLUMNS=80"; before="$output"
  for word in "me-2 $ABOVE" "$ABOVE" "me-1" "me-1 " "me-1 cost_ dur" " " '*'; do
    run_statusline_env "$(full_json 200000)" "COLUMNS=80" "STATUSLINE_ABOVE=$word"
    [ "$output" = "$before" ] || { echo "[$word] changed it: $output"; return 1; }
  done
}

@test "a form that the mod leaves in the status bar still takes its room" {
  local before
  # No window size, so no " of 200k" for the mod to know it by.
  run_statusline_env "$(full_json)" "COLUMNS=60"; before="$output"
  run_statusline_env "$(full_json)" "COLUMNS=60" "STATUSLINE_ABOVE=me-1 context"
  [ "$output" = "$before" ]
  # Parts in brackets.
  write_conf 'use_groups=true'
  run_statusline_env "$(full_json 200000)" "COLUMNS=80"; before="$output"
  run_statusline_env "$(full_json 200000)" "COLUMNS=80" "STATUSLINE_ABOVE=me-1 $ABOVE"
  [ "$output" = "$before" ]
}

@test "the weekly limit of one model still takes its room" {
  local before now r7; now=$(date +%s); r7="$(date -u -d "@$((now + 300030))" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u -r $((now + 300030)) +%Y-%m-%dT%H:%M:%SZ)"
  printf '%s {"limits":[{"kind":"weekly_scoped","group":"weekly","percent":80,"severity":"normal","resets_at":"%s","scope":{"model":{"id":null,"display_name":"Opus"},"surface":null},"is_active":true}]}\n' "$now" "$r7" > "${TEST_HOME}/.claude/.statusline-usage-cache"
  run_statusline_env "$(full_json 200000)" "COLUMNS=80"; before="$output"
  [[ "$(strip_ansi "$before")" == *"wk:Opus"* ]] || { echo "no wk:Opus in: $before"; return 1; }
  run_statusline_env "$(full_json 200000)" "COLUMNS=80" "STATUSLINE_ABOVE=me-1 usage_7d"
  [ "$output" = "$before" ]
  # But not where it has a bar of its own above.
  run_statusline_env "$(full_json 200000)" "COLUMNS=80" "STATUSLINE_ABOVE=me-1 usage_model"
  local after; after="$(strip_ansi "$output")"
  [[ "$after" == *"wk:Opus"* ]] && [ "${#after}" -gt "$(strip_ansi "$before" | wc -m)" ] || { echo "$after"; return 1; }
}

@test "parts that show above are not dropped, and don't shorten the folder" {
  local out json long="/home/me/some/long/folder/name"
  # Nothing is won by dropping them, and the mod may need them back.
  json="$(full_json 200000)"
  run_statusline_env "${json/\/tmp//home/me/a-name-that-is-too-long}" "COLUMNS=12" "STATUSLINE_ABOVE=me-1 $ABOVE"
  out="$(strip_ansi "$output")"
  [[ "$out" == *"50% of 200k"* && "$out" == *"5hr ("* && "$out" == *"wk ("* && "$out" != *"eff:high"* ]] || { echo "$out"; return 1; }
  json="${json/\/tmp/$long}"
  write_conf 'line1="dir context usage_5h usage_7d"' 'line2=""' 'line3=""'
  run_statusline_env "$json" "COLUMNS=60"
  [[ "$(strip_ansi "$output")" != *"$long"* ]] || return 1
  run_statusline_env "$json" "COLUMNS=60" "STATUSLINE_ABOVE=me-1 $ABOVE"
  [[ "$(strip_ansi "$output")" == *"$long"* ]]
}

@test "parts that show above don't shorten the activity beside them" {
  command -v node > /dev/null 2>&1 || skip "node not available"
  local json tr="${TEST_HOME}/t.jsonl"
  # A helper that writes nothing, so the line below stays as it is.
  echo '' > "${TEST_HOME}/.claude/statusline-helper.js"; echo '{"x":1}' > "$tr"
  printf '%s {"activity":"Edit: some/long/file-name.ts"}\n' "$(date +%s)" > "${TEST_HOME}/.claude/.statusline-activity-cache.me-1"
  json="$(full_json 200000)"; json="{\"transcript_path\":\"${tr}\",${json#\{}"
  write_conf 'line1="model context usage_5h usage_7d activity"' 'line2=""' 'line3=""'
  run_statusline_env "$json" "COLUMNS=100"
  [[ "$(strip_ansi "$output")" != *"file-name.ts"* ]] || return 1
  run_statusline_env "$json" "COLUMNS=100" "STATUSLINE_ABOVE=me-1 $ABOVE"
  [[ "$(strip_ansi "$output")" == *"some/long/file-name.ts"* ]] || { strip_ansi "$output"; return 1; }
}

@test "settings tab: the usual value and the place of each part are the bar's" {
  local n=0 key usual token got
  while read -r key usual token; do
    n=$((n + 1))
    # Those that only the mod reads.
    case "$key" in bars_shine|bars_warm|bars_emoji|bars_agent_list|show_tool_counts|show_chat_above|bars_under|words_under) ! grep -q "^${key}=" "$STATUSLINE_SCRIPT" || return 1; continue ;; esac
    got="$(sed -n "s/^${key}=\([a-z]*\).*/\1/p" "$STATUSLINE_SCRIPT" | head -1)"
    [ "$got" = "$usual" ] || { echo "$key: bash [$got] mod [$usual]"; return 1; }
    [ -z "$token" ] || [ "$token" = "activity" ] || grep -q "add_seg .* \"${token}\"" "$STATUSLINE_SCRIPT" || { echo "$key: no part is called $token"; return 1; }
  done < <(sed -n "s/^  one('[a-z]*', '\([a-z_0-9]*\)', ['\"].*['\"], \([tf][a-z]*\).*/\1 \2 &/p" "$MOD/hooks/conf.ts" | sed -e "s/^\([^ ]* [^ ]*\) .*token: '\([a-z_]*\)'.*/\1 \2/" -e t -e "s/^\([^ ]* [^ ]*\) .*/\1/")
  [ "$n" -ge 21 ]
}

@test "settings tab: the usual value of each choice is the bar's" {
  local n=0 key usual got
  while read -r key usual; do
    n=$((n + 1))
    # Only the mod reads this one.
    case "$key" in bars_keep_warm) [ "$usual" = off ] && ! grep -q "^${key}=" "$STATUSLINE_SCRIPT" || return 1; continue ;; esac
    got="$(sed -n "s/^${key}=\"\{0,1\}\([a-z]*\)\"\{0,1\}.*/\1/p" "$STATUSLINE_SCRIPT" | head -1)"
    [ "$got" = "$usual" ] || { echo "$key: bash [$got] mod [$usual]"; return 1; }
  done < <(sed -n "/^const USUAL_VALUES/,/^}/s/^  \([a-z_]*\): '\([a-z]*\)',/\1 \2/p" "$MOD/hooks/conf.ts")
  [ "$n" -eq 7 ]
}

@test "settings tab: the lines of each layout are the bar's" {
  local name bash_lines mod_lines
  eval "$(sed -n '/^resolve_layout_preset() {/,/^}/p' "$STATUSLINE_SCRIPT")"
  for name in classic three-line stacked; do
    resolve_layout_preset "$name"
    bash_lines="$lp1|$lp2|$lp3"
    mod_lines="$(sed -n "/^const PRESETS/,/^}/s/^  '\{0,1\}${name}'\{0,1\}: \['\(.*\)', '\(.*\)', '\(.*\)'\],/\1|\2|\3/p" "$MOD/hooks/conf.ts")"
    [ "$bash_lines" = "$mod_lines" ] || { echo "$name: bash [$bash_lines] mod [$mod_lines]"; return 1; }
  done
}

@test "settings tab: the keys that only the mod reads change nothing in the bar" {
  local one two json='{"cwd":"/tmp","display_name":"Opus","used_percentage":12}'
  one="$(printf '%s' "$json" | HOME="$TEST_HOME" bash "$STATUSLINE_SCRIPT")"
  mkdir -p "$TEST_HOME/.claude"
  printf 'bars_shine=false\nbars_warm=false\nbars_keep_warm=4\nbars_emoji=true\nbars_agent_list=false\nshow_tool_counts=false\nshow_chat_above=false\nbars_under=true\nwords_under=true\n' >> "$TEST_HOME/.claude/statusline.conf"
  two="$(printf '%s' "$json" | HOME="$TEST_HOME" bash "$STATUSLINE_SCRIPT")"
  [ -n "$one" ] && [ "$one" = "$two" ]
}

@test "--uninstall takes the mod's copy of the settings with the settings, and keeps it with them" {
  d="${TEST_HOME}/.claude"
  echo "show_cost=false" > "$d/statusline.conf"; echo "show_cost=true" > "$d/statusline.conf.before-settings"
  run bash -c "printf 'y\nn\n' | HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --uninstall"
  [ "$status" -eq 0 ]
  [[ "$output" == *"statusline.conf.before-settings too"* ]] || return 1
  [ -f "$d/statusline.conf" ]
  [ -f "$d/statusline.conf.before-settings" ]
  run bash -c "printf 'y\ny\n' | HOME='${TEST_HOME}' bash '${STATUSLINE_SCRIPT}' --uninstall"
  [ "$status" -eq 0 ]
  [[ "$output" != *"before-settings"* ]] || return 1
  [ ! -e "$d/statusline.conf" ]
  [ ! -e "$d/statusline.conf.before-settings" ]
}

@test "a matching mod requests model usage without stdin limits" {
  write_conf show_usage_5h=false show_usage_7d=false usage_scoped=true
  run_statusline_env '{"session_id":"me-1"}' "STATUSLINE_ABOVE=me-1 context"
  [ -e "$TEST_HOME/.claude/.statusline-usage-cache.lock" ]
}

@test "empty bars and split promo labels give no width back" {
  local before
  write_conf bar_width=0 max_width=32
  seed_promo "2x  bonus"
  run_statusline_env "$(full_json 200000)" "STATUSLINE_ABOVE=me-1 none"
  before="$output"
  run_statusline_env "$(full_json 200000)" "STATUSLINE_ABOVE=me-1 $ABOVE"
  [ "$before" = "$output" ]
  run_statusline_env "$(full_json 200000)" "STATUSLINE_ABOVE=me-1 usage_promo"
  [ "$before" = "$output" ]
}
