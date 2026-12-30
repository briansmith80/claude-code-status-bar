# Tests

BATS test suite for `statusline-command.sh`. Each test sandboxes `HOME` to a
fresh temp directory so the developer's real `~/.claude/statusline.conf` and
credentials never leak into a run.

The suite covers schema parsing, segments, all eight themes (truecolour, 256-colour fallback, and `NO_COLOR`), config overrides, context window formatting and compaction awareness, the live activity helper, the colourful activity line, the git segments, the styling options, the PR link, the self-update and `auto_update` paths, and the subagent panel renderer. CI runs the suite on Linux, macOS, and Windows (MSYS2), plus ShellCheck.

## Install BATS

| Platform | Command |
|----------|---------|
| macOS | `brew install bats-core` |
| Debian / Ubuntu | `sudo apt-get install -y bats` |
| Windows (Git Bash / MSYS2) | `git clone --depth 1 https://github.com/bats-core/bats-core.git ~/bats-core`, then run `~/bats-core/bin/bats` (the MSYS2 pacman repo no longer ships a bats package) |
| Other Linux | see <https://github.com/bats-core/bats-core> |

## Run

From the repo root:

```bash
scripts/test.sh            # everything, four files at once
scripts/test.sh quick      # without the slow files: for between two edits
scripts/test.sh git usage  # the files with one of these words in their name
```

It prints what failed and one line at the end. Run everything before a release. If `bats` is not on your PATH, say where it is: `BATS=~/bats-core/bin/bats scripts/test.sh`.

One file on its own also works the usual way: `bats tests/basic.bats`.

## Layout

- `test_helper.bash` — shared helpers (`run_statusline`, `strip_ansi`, sandbox).
- `basic.bats` — schema parsing (old flat, new nested, stdin `rate_limits`).
- `segments.bats` — directory, model, cost, vim mode, agent segments.
- `themes.bats` — all eight themes plus `NO_COLOR` behaviour.
- `config.bats` — `~/.claude/statusline.conf` overrides.
- `context_window.bats` — `of 200k` / `of 1M` formatting, bar fill, and auto-compact marker/warning.
- `cc21.bats` — Claude Code 2.1.x schema: nested `cost`, `current_usage`, Fable tier colour, effort/fast-mode segments, rate-limit scoping, countdown labels, PR segment, worktree fallback.
- `activity.bats` — live activity helper: age-out, failure indicator, elapsed time, incremental parsing, `activity_ttl_seconds`, width trim.
- `subagent.bats` — subagent panel renderer: icons, rates, width fitting, toggles.
- The other `.bats` files cover one feature each and are named after it, such as `git_untrusted.bats`, `usage_promo.bats` and `mod_hint.bats`.

The two add-ons have tests of their own: `claude plugin test mods/moving-bars` and `claude plugin test mods/agent-rows`.
