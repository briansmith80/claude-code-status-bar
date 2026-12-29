# How it works

How the bar renders without waiting, which files it keeps in `~/.claude/`, and where the usage numbers come from. Back to the [README](../README.md).

## How the bar renders

Claude Code pipes a JSON payload to the script on every refresh. The script parses it with bash regex (no jq), builds the segments, and prints one to three lines per your [layout](configuration.md#layouts-13-lines). Everything slow happens in detached background jobs that write caches; the bar only ever reads caches, so it never waits on the network, on transcript parsing, or (after the first render in a folder) on git.

```mermaid
flowchart LR
    CC["Claude Code"] -->|"JSON on stdin"| S["statusline-command.sh"]
    S --> L["Lines 1–3 (per layout)"]
    S -.->|"background, every 5s per folder"| G["git status"]
    S -.->|"background, every 6h"| U["Version check (GitHub)"]
    S -.->|"background, every 10 min"| O["OAuth usage API"]
    S -.->|"background, when the transcript changes"| H["statusline-helper.js parses the transcript"]
    G & U & O & H -.->|"write"| C["caches in ~/.claude/"]
    C -.->|"read next refresh"| S
```

## Files in `~/.claude/`

Files at `~/.claude/` after install:

| File | Purpose | Overwritten on update? |
|------|---------|----------------------|
| `statusline-command.sh` | The script Claude Code runs | Yes |
| `statusline-helper.js` | Node.js transcript parser (optional) | Yes |
| `statusline-subagent.js` | Node.js subagent panel renderer for Claude Code before 2.1.326 (the [mod](../README.md#subagent-status-line) replaces it) | Yes |
| `.statusline-version` | Installed version | Yes |
| `statusline.conf` | Your config overrides | **Never** |
| `statusline.conf.before-settings` | A copy of your config from before the moving bars' Settings tab first changed it (only with that add-on) | Never |
| `.statusline-update-cache` | Update check cache | Cleared on update |
| `.statusline-promo-cache` | The usage promotion last seen in `~/.claude.json` (dates and label only) | Auto-refreshes |
| `.statusline-mod-hint` | When the `new: moving bars` note first showed | Written once |
| `.statusline-usage-cache` | OAuth usage cache | Auto-refreshes |
| `.statusline-usage-backoff` | OAuth failure backoff state | Auto-expires |
| `.statusline-activity-cache.<id>` | Live activity cache (one per session) | Auto-refreshes, swept after a day |
| `.statusline-node-path` | The Node.js binary the activity helper last ran as, started directly so a version manager's shim is not run each time | Rewritten when it changes |
| `.statusline-compact-cache` | The `autoCompactWindow` value last read from `settings.json` | Re-read when `settings.json` changes |
| `.statusline-git-cache.<hash>` | Git result per folder (shared by sessions) | Refreshed every `git_cache_seconds`, swept after a day |
| `.statusline-claude-status-cache` | Claude API status (opt-in) | Auto-refreshes |
| `.statusline-*.lock` | Tiny claim files that stop sessions repeating the same background job | Auto-expire |
| `.statusline-transcript-cache/` | Parsed transcript cache | Auto-invalidates, swept after 7 days unused |
| `.statusline-sessions/<session_id>.json` | Context window size and token count per session, for other local tools (opt-in `session_file`) | Rewritten when a value changes, swept after 7 days untouched |

All caches are created with `umask 077`, so they are readable only by you.

## Where the usage data comes from

1. **Stdin (preferred)**: Claude Code 2.1+ sends `rate_limits` directly in the JSON it pipes to the bar. Real-time, zero network requests, no configuration. The 5h and all-models weekly numbers always come from here when available.
2. **OAuth API (fallback + scoped limits)**: the script fetches `api.anthropic.com/api/oauth/usage` in a background subshell, cached for 10 minutes (`usage_cache_seconds`); on repeated failures it backs off exponentially, up to 30 minutes (tracked in `~/.claude/.statusline-usage-backoff`). For older Claude Code versions this supplies the 5h/7d numbers themselves; on current versions it is only read for the model-scoped weekly limit (`usage_scoped`), which Claude Code doesn't forward on stdin. It reads your existing Claude Code token, so nothing extra is needed:

| Platform | Credential source |
|----------|------------------|
| macOS | Keychain (`Claude Code-credentials`), falling back to `~/.claude/.credentials.json` |
| Linux | `~/.claude/.credentials.json` |
| Windows / MSYS2 | `~/.claude/.credentials.json` |

The token must have the `user:profile` scope, which browser sign-in grants automatically. Tokens created with `claude setup-token` only have `user:inference` and will not work; quit all Claude Code instances and restart to trigger a fresh browser OAuth login.

Everything about the OAuth path is fail-silent: no usable token (API-key sessions, CI) means the fetch quietly backs off and the bar renders from stdin exactly as before. No prompt, no error, no delay. If neither source has data, the usage segments are hidden. Run `--dump-stdin` (see [CLI flags](configuration.md#cli-flags)) to check which fields your Claude Code version sends.
