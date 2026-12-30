#!/usr/bin/env bats
#
# A usage window whose reset time has passed is dropped, not shown:
#   - an OAuth usage cache that outlived its window (failed fetches, a machine
#     off for days, a plan whose 5h limit was removed) used to show that old
#     number at session start, before Claude Code sends its own rate_limits
#   - a live window, from the cache or from stdin, still shows

load test_helper

# ISO-8601 UTC timestamp N seconds from now (negative = in the past).
iso_in() {
  local ts=$(( $(date +%s) + $1 ))
  date -u -d "@$ts" '+%Y-%m-%dT%H:%M:%S+00:00' 2>/dev/null \
    || date -u -r "$ts" '+%Y-%m-%dT%H:%M:%S+00:00'
}

# Usage: seed_usage_cache <5h resets offset> <7d resets offset>
seed_usage_cache() {
  printf '%s %s\n' "$(date +%s)" \
    '{"five_hour":{"utilization":64.0,"resets_at":"'"$(iso_in "$1")"'"},"seven_day":{"utilization":28.0,"resets_at":"'"$(iso_in "$2")"'"}}' \
    > "${TEST_HOME}/.claude/.statusline-usage-cache"
}

# A session's first render: no rate_limits on stdin yet.
FIRST_RENDER='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40}}'

@test "a window that already reset is dropped, from the cache or from stdin; live ones still show" {
  # Cached 5h window that reset a month ago
  seed_usage_cache $(( -30 * 86400 )) $(( 4 * 86400 ))
  run_statusline "$FIRST_RENDER"
  assert_plain_not_contains "5hr"
  assert_plain_not_contains "64%"
  assert_plain_contains "28%"

  # Cached weekly window that reset a day ago
  seed_usage_cache $(( 3 * 3600 )) $(( -86400 ))
  run_statusline "$FIRST_RENDER"
  assert_plain_contains "64%"
  assert_plain_not_contains "28%"

  # Both live
  seed_usage_cache $(( 3 * 3600 )) $(( 4 * 86400 ))
  run_statusline "$FIRST_RENDER"
  assert_plain_contains "5hr"
  assert_plain_contains "64%"
  assert_plain_contains "28%"

  # An expired stdin 5h window, with no cache behind it
  rm -f "${TEST_HOME}/.claude/.statusline-usage-cache"
  local now; now=$(date +%s)
  run_statusline '{"cwd":"/tmp","model":{"display_name":"Opus"},"rate_limits":{"five_hour":{"used_percentage":64,"resets_at":'"$(( now - 60 ))"'},"seven_day":{"used_percentage":28,"resets_at":'"$(( now + 86400 ))"'}}}'
  assert_plain_not_contains "64%"
  assert_plain_contains "28%"
}
