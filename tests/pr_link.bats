#!/usr/bin/env bats
#
# OSC 8 clickable PR links (v2.9.0) — the PR segment wraps in a hyperlink
# to pr.url when pr_link=true (default), with a strict https allowlist.

load test_helper

pr_json() {
  echo "{\"cwd\":\"/tmp\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40},\"pr\":{\"number\":123,\"url\":\"$1\",\"review_state\":\"approved\"}}"
}

@test "PR segment links to an https pr.url only, and not at all with pr_link=false" {
  run_statusline "$(pr_json "https://github.com/o/r/pull/123")"
  [[ "$output" == *$'\x1b]8;;https://github.com/o/r/pull/123\x1b\\'* ]] || { echo "no link: $output"; return 1; }
  [[ "$output" == *$'\x1b]8;;\x1b\\'* ]] || { echo "no link close: $output"; return 1; }
  assert_plain_contains "PR #123"

  # Non-https and unsafe URLs are rejected, the segment stays plain.
  run_statusline "$(pr_json "http://evil.example/x")"
  [[ "$output" != *$'\x1b]8'* ]] || { echo "http linked: $output"; return 1; }
  assert_plain_contains "PR #123"
  run_statusline "$(pr_json "https://e.com/a b")"
  [[ "$output" != *$'\x1b]8'* ]] || { echo "space linked: $output"; return 1; }

  write_conf "pr_link=false"
  run_statusline "$(pr_json "https://github.com/o/r/pull/123")"
  [[ "$output" != *$'\x1b]8'* ]] || { echo "pr_link=false linked: $output"; return 1; }
  assert_plain_contains "PR #123"
}
