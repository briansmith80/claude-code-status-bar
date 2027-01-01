#!/usr/bin/env bats
#
# Claude API status segment (v2.23.0):
#   - opt-in (default off), shows ONLY when degraded
#   - tier floor (claude_status_min), severity glyph/colour mapping
#   - staleness ceiling, fail-silent guard, OSC 8 link (honours pr_link)
#   - summary.json parser + the "monitoring incident while indicator=none"
#     under-report escalation (file://)

load test_helper

STATUS_JSON='{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":40}}'

# Seed the status cache directly (no network). seed_status <indicator> [age_secs]
seed_status() {
  local ind="$1" age="${2:-0}"
  printf '%s %s\n' "$(( $(date +%s) - age ))" "$ind" \
    > "${TEST_HOME}/.claude/.statusline-claude-status-cache"
}

# ── Display policy ───────────────────────────────────────────

@test "badge: which indicators show at which floor, its link and glyph settings, and a stale cache" {
  local ind

  # Off by default: nothing, even when critical.
  seed_status critical
  run_statusline "$STATUS_JSON"
  assert_plain_not_contains "Claude:"

  # Default floor (major): healthy, minor and maintenance stay quiet.
  write_conf "show_claude_status=true"
  for ind in none minor maintenance; do
    seed_status "$ind"
    run_statusline "$STATUS_JSON"
    assert_plain_not_contains "Claude:" || { echo "$ind at the default floor"; return 1; }
  done

  seed_status critical
  run_statusline "$STATUS_JSON"
  assert_plain_contains "Claude: critical outage"

  # major, with the hyperlink to status.claude.com (like the update notice)
  seed_status major
  run_statusline "$STATUS_JSON"
  assert_plain_contains "Claude: major outage"
  [[ "$output" == *$'\x1b]8;;https://status.claude.com\x1b\\'* ]] || { echo "no link: $output"; return 1; }
  [[ "$output" == *$'\x1b]8;;\x1b\\'* ]] || { echo "no link close: $output"; return 1; }

  # pr_link=false drops the hyperlink and use_icons=false the glyph; the text
  # stays.
  write_conf "show_claude_status=true" "pr_link=false" "use_icons=false"
  seed_status major
  run_statusline "$STATUS_JSON"
  [[ "$output" != *$'\x1b]8'* ]] || { echo "link left: $output"; return 1; }
  assert_plain_contains "Claude: major outage"
  assert_plain_not_contains "●"

  # claude_status_min=minor shows minor, and maintenance as info.
  write_conf "show_claude_status=true" "claude_status_min=minor"
  seed_status minor
  run_statusline "$STATUS_JSON"
  assert_plain_contains "Claude: degraded"
  seed_status maintenance
  run_statusline "$STATUS_JSON"
  assert_plain_contains "Claude: maintenance"

  # A stale cache (past the ceiling) shows no badge: cache_seconds=60 ->
  # ceiling 360s; age 3000s is well past it. Point the URL at a bogus file://
  # so the stale-triggered background refresh hits nothing.
  write_conf "show_claude_status=true" "claude_status_cache_seconds=60"
  seed_status major 3000
  run_statusline_env "$STATUS_JSON" "STATUSLINE_CLAUDE_STATUS_URL=file:///nonexistent-cc-status"
  assert_plain_not_contains "Claude:"
}

# ── status.json parser (file://) ─────────────────────────────

# Run the background writer against a local fixture. Also drops the fetch claim
# the last run left, which would otherwise stop this one.
fetch_status_fixture() {
  local fixture="$1"
  rm -f "${TEST_HOME}/.claude/.statusline-claude-status-cache" \
    "${TEST_HOME}/.claude/.statusline-claude-status-cache.lock"
  printf 'show_claude_status=true\n' > "${TEST_HOME}/.claude/statusline.conf"
  printf '%s' "$STATUS_JSON" | HOME="${TEST_HOME}" \
    STATUSLINE_CLAUDE_STATUS_URL="$(file_url "$fixture")" \
    bash "${STATUSLINE_SCRIPT}" >/dev/null 2>&1
}

# The same, then wait for the cache; leaves its indicator in $ind.
write_status_via_fixture() {
  fetch_status_fixture "$1"
  local i
  ind=""
  for i in $(seq 1 25); do
    [ -s "${TEST_HOME}/.claude/.statusline-claude-status-cache" ] && break
    sleep 0.2
  done
  read -r _ ind < "${TEST_HOME}/.claude/.statusline-claude-status-cache" || true
}

@test "status.json: the indicator is cached verbatim, an incident does not raise it, garbage writes nothing" {
  command -v curl >/dev/null 2>&1 || skip "curl required for file:// fetch"
  local fx ind
  fx="${TEST_HOME}/crit.json"
  cat > "$fx" <<'EOF'
{"page":{"id":"x"},"status":{"indicator":"critical","description":"Major Service Outage"}}
EOF
  write_status_via_fixture "$fx"
  [ "$ind" = "critical" ] || { echo "critical page: [$ind]"; return 1; }

  fx="${TEST_HOME}/healthy.json"
  cat > "$fx" <<'EOF'
{"page":{"id":"x"},"status":{"indicator":"none","description":"All Systems Operational"}}
EOF
  write_status_via_fixture "$fx"
  [ "$ind" = "none" ] || { echo "healthy page: [$ind]"; return 1; }

  # v2.23.1 regression: a mitigated 'monitoring' incident (components
  # recovered) or a long-lived suspension leaves the page indicator at 'none'.
  # We deliberately do NOT escalate on the incident's impact, so the badge
  # stays clear while requests still work. (v2.23.0 took the worst-of and
  # wrongly read 'critical'.)
  fx="${TEST_HOME}/underreport.json"
  cat > "$fx" <<'EOF'
{"page":{"id":"x"},"components":[{"name":"claude.ai","status":"operational"}],"incidents":[{"id":"a","name":"Suspended access to a model","status":"monitoring","impact":"critical","resolved_at":null}],"status":{"indicator":"none","description":"All Systems Operational"}}
EOF
  write_status_via_fixture "$fx"
  [ "$ind" = "none" ] || { echo "open incident, indicator none: [$ind]"; return 1; }

  # A garbage (non-JSON) response writes nothing, so never a false 'down'.
  fx="${TEST_HOME}/garbage.json"
  printf '<html>503 Service Unavailable</html>\n' > "$fx"
  fetch_status_fixture "$fx"
  sleep 1
  [ ! -f "${TEST_HOME}/.claude/.statusline-claude-status-cache" ]
}
