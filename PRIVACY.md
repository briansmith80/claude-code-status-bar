# Privacy Policy

**claude-code-status-bar** is a local status line for Claude Code: a bash script
(with an optional Node.js helper) that runs entirely on your own machine.

## What it collects

**Nothing.** The tool has no analytics, no telemetry, and no tracking of any
kind. It does not collect, store, or transmit any personal data, usage data, or
identifiers to the author or to any third party.

## What runs locally

It reads the JSON that Claude Code passes on stdin (model, context window, usage
limits, cost, git state, transcript path) to render the status line. Optional
caches (parsed activity, usage, the update-check result) are written only under
your `~/.claude/` directory with owner-only permissions (`umask 077`). If you
turn on `session_file` (off by default), it also keeps one small file per
session in `~/.claude/.statusline-sessions/` holding the session ID, context
window size, token count, context percentage, auto-compact point and working
folder, for other tools on your own machine to read; files untouched for 7 days
are deleted. To show a running usage
promotion (`show_usage_promo`, on by default) it searches Claude Code's own
`~/.claude.json` for that one entry and keeps only its dates and label. Nothing
leaves your machine as a result of normal rendering.

## Network access

The only network requests the tool can make are:

- **Update check** (default on, version string only): roughly every 6 hours it
  fetches the latest `VERSION` file from this project's public GitHub repository
  to show an "update available" notice. No information about you is sent.
  Auto-*installing* updates is opt-in (`auto_update`, off by default) and
  verifies every download against a per-release `SHA256SUMS` checksum before
  installing.
- **Usage limits** (default on): about every 10 minutes the tool calls
  Anthropic's own usage API (`api.anthropic.com`) using your existing Claude
  credentials, read from your local macOS Keychain or
  `~/.claude/.credentials.json`. Current Claude Code versions send the 5h/7d
  numbers on stdin, so there it is mostly for the weekly limit of a single
  model. It is also used when those numbers are missing, for example at the start
  of a session, and older versions need it for all the numbers. In
  `statusline.conf`, `usage_scoped=false` stops the first use, and
  `show_usage_5h=false` together with `show_usage_7d=false` turns the call off
  completely. With the moving bars add-on on, set `usage_scoped=false` as well:
  its own bar for that limit asks even with both switched off. This request goes only to Anthropic's servers. The token is passed to
  curl via stdin (never on the command line) and is never logged or stored by
  this tool; only the non-sensitive usage response is cached locally.
- **Update now** (a button in the moving bars' panel, only when you press it):
  runs the status bar's own `--update` and Claude Code's own plugin update. Both
  download from this project on GitHub.
- **Keep warm** (`bars_keep_warm`, off by default, a setting of the moving bars):
  about once an hour, for the hours you picked, Claude Code sends the open chat to
  Claude once more with a one-line question, the same way and to the same place
  as your own messages. The answer is thrown away. Nothing goes anywhere else.
- **Claude status check** (`show_claude_status`, off by default, also a switch
  in the moving bars' settings tab): fetches the
  public status page `status.claude.com`. No information about you is sent.

There are no other network calls, no third-party servers, and no telemetry
endpoints.

## The add-ons

The two optional add-ons (`usage-bars` and `status-bar-agent-rows`)
run inside Claude Code and make no network requests of their own. Only two things
in the moving bars start one, see above: the **Update now** button, and **Keep
warm** when you switch it on. They read what
Claude Code tells an add-on about the chat (limits, context, cost, the agent
list) and the status bar's own settings file. The moving bars also read four
small files the status bar writes (its version, the newest version it found, the
usage promotion note, the limits it asked for), and hear the name of each tool Claude uses and a few
words about it, which they keep for the chat only and write nowhere. They keep
one small file of their own on your machine (your last limits and your `/bars`
choice) and change `statusline.conf` only when you pick something in their
settings or pick a place with `/bars`.
They never read your login. The full list:
[what the moving bars read and change](mods/moving-bars/README.md#what-it-reads-and-changes).

## Permissions

The tool does not require or request "bypass permissions" mode and does not
modify shared system files. It only reads Claude Code's stdin and writes within
your `~/.claude/` directory.

## Contact

Questions or concerns: please open an issue at
<https://github.com/briansmith80/claude-code-status-bar/issues>.

_Last updated: 2026-12-29_
