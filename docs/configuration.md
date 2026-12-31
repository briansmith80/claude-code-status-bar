# Configuration reference

Everything `statusline.conf` can do: layouts, icons, every segment and its switch, the activity line, the usage bars and their labels, notes on single options, and the script's command-line flags. The short version is in the [README](../README.md#configuration). Every option with its default is in [`statusline.conf.example`](../statusline.conf.example).

- [Layouts (1–3 lines)](#layouts-13-lines) and [icons](#icons)
- [Segments](#segments)
- [The live activity line](#the-live-activity-line)
- [Usage limits & pacing](#usage-limits--pacing), [usage promotions](#usage-promotions) and the [label style](#label-style-reset-time-or-countdown)
- [Configuration notes worth knowing](#configuration-notes-worth-knowing)
- [CLI flags](#cli-flags)

## Layouts (1–3 lines)

By default the bar is two lines: **line 1** the metrics bar (directory, branch, model, context, usage limits, git state, duration, cost) and **line 2** the live activity line. Since v2.19.0 you can rearrange that across **up to three lines**, putting any segment on any line, in any order.

With every part on, the two lines look like this:

```
~/my-app on ↱ main  ◆ Opus 5.6 (1M)  ███████░░│ 78% of 1M  5hr (2h20m) ███░░│░░░░ 37%  wk (3d4h) ███████░│░ 72%  +42 -7  ● 3 dirty  ↓2 ↑1  12m  $0.45
→ Edit SignupForm.tsx  [Edit 5 · Read 4 · Bash 2]  │  ⚒ research 12s  │  ██░░░ 2/5 Add tests
```

Pick a preset with `layout=`:

| Preset | Line 1 | Line 2 | Line 3 |
|--------|--------|--------|--------|
| `classic` *(default)* | all metrics | live activity | none |
| `three-line` | model · context · usage · duration · cost | dir · branch · git state | live activity |
| `stacked` | dir · branch · model · context · usage · cost | git state · duration | live activity |

Or hand-build each line with a space-separated list of segment **tokens** (these override the preset, per line). **Quote any value with spaces**, as `statusline.conf` is sourced as shell:

```bash
# ~/.claude/statusline.conf
line1="model context usage_5h usage_7d duration cost"
line2="dir branch lines_changed ahead_behind dirty stash pr"
line3="activity"
```

Reorder freely (e.g. activity on top), and set a line to `""` to hide that row. Tokens: `dir` `branch` `model` `context` `usage_5h` `usage_7d` `usage_promo` `lines_changed` `dirty` `ahead_behind` `stash` `pr` `duration` `worktree` `cost` `cost_rate` `vim` `agent` `effort` `fast_mode` `tokens` `claude_status` `update` `mod_hint` `activity`. A token still obeys its `show_*` toggle, unknown tokens are ignored, a segment lives on the first line that lists it, and segments you don't list anywhere won't show. With no `layout` or `line*` set you get the classic two lines.

The `mod_hint` token is the one-week pointer to the moving bars. The presets place it for you: at the end of line 1 in `classic` and `three-line`, at the end of line 2 in `stacked` (or of the other line, where that one would hold nothing else). Without room there it goes behind the activity line, or on a second row while the bar has only one. With a `line1`/`line2`/`line3` of your own it shows only if you add the token, and on a line that also holds `activity` only where the whole activity line fits beside it.

### Icons

`icon_set=classic` (the default) keeps the original glyphs; `icon_set=modern` switches to a more coherent set: directory ↱, branch ⑂, lines-changed ⇄, and a duration ⏱ that fills a previously-empty slot (model ◆ is unchanged). `use_icons=false` removes all icons regardless of the set.

## Segments

All segments are on by default except token counts, cost rate, and the Claude API status badge. Zero-valued segments auto-hide (configurable via `auto_hide`), and segments whose data is missing are simply omitted, so your actual bar is usually shorter than the full list.

| Segment | Looks like | Toggle | Notes |
|---------|-----------|--------|-------|
| Directory | `~/my-app` | `show_directory` | Prefers `workspace.current_dir`, falls back to `cwd`; home shown as `~` |
| Branch | `on ↱ main` | `show_branch` | Short commit hash when detached; truncate long names with `branch_max_length` |
| Vim mode | `NORMAL` | `show_vim_mode` | Only when Claude Code sends `vim.mode` |
| Model | `◆ Opus 5.6 (1M)` | `show_model` | Tier colours: Haiku green, Sonnet yellow, Opus orange, Fable purple (theme-aware); the redundant " context" is trimmed from the name |
| Agent name | `▸ my-agent` | `show_agent` | Only when running with an agent |
| Effort level | `eff:xhigh` | `show_effort` | Reasoning effort, when Claude Code sends `effort.level` (CC 2.1.133+) |
| Fast mode | `⚡ fast` | `show_fast_mode` | Only when fast mode is on; yellow because it bills at a higher rate |
| Context bar | `███████░│░ 78% of 200k` | `show_context_bar` | Green under 50%, yellow 50-79%, red 80%+. The `│` marker sits at the auto-compact point; `▲` appears within 20k tokens of it |
| Token counts | `348k in 820 out` | `show_tokens` *(off)* | From the most recent API response: `in` is the context it carried, `out` the size of that one reply (a few hundred tokens is normal, so it's shown exactly under 1k and as `1.2k` under 10k). Cumulative session totals before CC 2.1.132. |
| 5-hour usage | `5hr (2h20m) ███│░░░░░░ 37%` | `show_usage_5h` | Rolling 5-hour window with countdown to reset and pacing marker |
| Weekly usage | `wk (3d4h) ███████│░░ 72%` | `show_usage_7d` | Rolling 7-day window with countdown to reset and pacing marker. Swaps to a per-model weekly cap (`wk:Fable … 36%`) when that cap is the binding one; `usage_scoped=false` disables |
| Usage promotion | `2x usage (9d4h)` | `show_usage_promo` | Shows only while Claude runs a usage promotion, with the time left. See the note under [Configuration notes](#configuration-notes-worth-knowing) |
| Lines changed | `+42 -7` | `show_lines_changed` | Session lines added (green) and removed (red) |
| Dirty count | `● 3 dirty` | `show_dirty_count` | Staged + unstaged + untracked files |
| Ahead/behind | `↓2 ↑1` | `show_ahead_behind` | Commits behind/ahead of upstream; hidden when there is no upstream |
| Stash count | `≡ stash:2` | `show_stash` | Git stash entries |
| Pull request | `PR #1234` | `show_pr` | Open PR for the branch (CC 2.1.145+); colour = review state: green approved, yellow pending, red changes requested, dim draft. Clickable in terminals with OSC 8 support; `pr_link=false` disables |
| Duration | `12m` / `1h23m` | `show_duration` | Session duration |
| Worktree | `⊞ hotfix` | `show_worktree` | Worktree name; covers `--worktree` sessions and any linked git worktree (CC 2.1.145+) |
| Cost | `$0.45` | `show_cost` | Green under $1, yellow $1-5, red $5+ |
| Cost rate | `$2.10/hr` | `show_cost_rate` *(off)* | Burn rate; appears once the session is over a minute old |
| Claude API status | `● Claude: major outage` | `show_claude_status` *(off)* | Opt-in early-warning badge; shows **only when Claude is degraded** (polls `status.claude.com` in the background, never on the render path). `claude_status_min=major` (default) shows major/critical, `minor` adds minor + maintenance; links to the status page when `pr_link=true` |
| Moving bars hint | `✦ new: moving bars` | `show_mod_hint` | A pointer to the optional [moving bars](../README.md#moving-bars) add-on. Shows for one week, only on Claude Code 2.1.358 or newer, and never once you have used the add-on. Never costs another part its room. More under [Configuration notes](#configuration-notes-worth-knowing) |
| Update notice | `↑ 2.18.1` | *(automatic)* | Background version check against GitHub every 6 hours; shows the new version, links to its release notes, and `--update` installs it |
| Live activity | *(its own line by default; place anywhere via `layout`)* | `show_activity` | Running tools, tool counts, subagents, todo progress; `activity_colour=false` for the classic all-dim look |

Every segment above is also a layout **token** you can assign to a specific line. Most token names match the toggle's `show_*` suffix (e.g. `usage_5h`, `lines_changed`), but a few are shorter: `vim` (`show_vim_mode`), `context` (`show_context_bar`), `dirty` (`show_dirty_count`). The token list under [Layouts](#layouts-13-lines) is the source of truth.

Before the first API response of a session, the bar shows a dim `Starting...` placeholder. That is normal; the real segments appear as soon as Claude Code sends model and context data.

## The live activity line

Active work pops in theme colours while history recedes into dim text:

```
⠙ Bash npm test 1m24s  │  → Edit SignupForm.tsx  [Edit 5 · Read 4 · Bash 2]  │  ⚒ research 12s  │  ██░░░ 2/5 Add tests
```

| You see | It means |
|---------|----------|
| `⠙ Edit main.ts...` | Tools running right now (up to the last two), in the theme's warning colour behind a spinner; elapsed time appears once a tool runs over 5 seconds and is heat-coloured (green under 30s, yellow under 2m, red beyond, so "stuck" is visible at a glance) |
| `→ Edit main.ts` | The last completed tool, shown when nothing is running; flashes bright green with a `✓` for its first ~5 seconds |
| `✗ Bash npm test` | The most recent tool failure, in red, shown for five minutes |
| `[Edit 5 · Read 4 · Bash 2]` | The top three tool counts for the session |
| `⚒ research 12s` | A running subagent (warning colour) with its heat-coloured elapsed time |
| `⚒ research ✓ (2)` | Finished subagents (and how many) |
| `██░░░ 2/5 Add tests` | Todo progress; filled cells shade through a per-theme gradient |

The spinner advances each time the bar re-renders, so it animates faster with a lower `refreshInterval` (see [Label style](#label-style-reset-time-or-countdown)). When the cached activity ages past `activity_fresh_seconds` (default 45) the colours drop back to all-dim, so stale data reads as stale. Set `activity_colour=false` for the classic all-dim line; `NO_COLOR` and the mono theme degrade to plain text automatically.

### Activity-line details

- The line appears only when there is activity to show. It hides when the cached activity is older than `activity_ttl_seconds` (default 120, chosen to stay above typical `refreshInterval` values) and reappears once the helper has re-parsed the transcript.
- Completed tools, failures, and finished subagents stop being displayed five minutes after they finish; the tool counts cover the whole session.
- Transcript parsing is incremental: each run parses only the lines appended since the last one, so even very long sessions stay cheap. The line is also trimmed to your terminal width (via `$COLUMNS`) so it never wraps.
- Parsing happens in a background process, so the line runs one status bar refresh behind the transcript. That keeps the bar itself instant.
- It requires Node.js on your `PATH`, the `statusline-helper.js` file (installed by default), and a Claude Code version that sends `transcript_path` (2.1+). If any of those are missing, line 2 silently stays off and everything else works.
- Each session gets its own activity cache (keyed by Claude Code's session ID), so parallel Claude Code windows never show each other's activity. Stale per-session caches are swept automatically after a day.
- Disable it entirely with `show_activity=false` in your config.

## Usage limits & pacing

New to this? [How to see your Claude Code usage limits](https://briansmith80.github.io/claude-code-status-bar/usage-limits.html) covers the built-in ways too.

The bar shows your Anthropic usage limits as colour-coded progress bars with reset labels:

```
5hr (2h20m) ███│░░░░░░ 37%  wk (3d4h) ███████│░░ 72%
```

- **5hr** / **wk**: the rolling 5-hour and 7-day windows, each with the time remaining until reset.
- **`wk:Fable`** (model-scoped swap, on by default): some plans have a per-model weekly cap alongside the all-models one, the "Fable" or "Opus" row on claude.ai's usage page. When that scoped cap is running **higher** than the all-models one, it binds first, so the weekly bar swaps to it and names the model. Under or at the all-models level, the plain `wk` bar stays. Pacing marker, countdown, and burn-rate forecast all compute on whichever limit is shown. Set `usage_scoped=false` for the plain all-models bar always.
- **`│` pacing marker**: where your usage *should* be for even consumption across the window. Bar past the marker means you are ahead of pace and may hit the limit early; behind it means you have headroom.
- **Burn-rate forecast**: when you're on track to hit a limit *before* it resets, the countdown turns into a `▲time-to-limit` warning (e.g. `▲1h20m`). It stays quiet while you're under pace, so it only speaks up when it matters. Set `usage_forecast=false` for the plain countdown always.
- **`~` suffix** (e.g. `37%~`): the data came from the OAuth cache and is stale (more than two refresh intervals old).

### Usage promotions

When Claude runs one, such as 2x usage, a badge shows it with the time left, then goes away by itself:

<div align="center">

<img src="assets/promo-badge.svg" alt="The 5-hour and weekly usage bars, followed by a green badge that reads 2x usage with 8 days and 3 hours left" width="640">

</div>

The longer note on where it comes from is under [Configuration notes](#configuration-notes-worth-knowing).

### Label style: reset time or countdown

By default the label counts down the time remaining (`5hr (2h20m)`, `wk (3d4h)`). Set `usage_label=clock` to show the reset moment instead (`5hr (2pm)`, `wk (fri,3am)`).

#### Keeping the countdown fresh with `refreshInterval`

The bar re-renders when Claude Code triggers it (after responses and state changes), so a countdown can sit stale while you are away. Claude Code can also re-run the bar on a timer via `refreshInterval` (seconds) on the `statusLine` block. **Fresh installs set `refreshInterval: 60` automatically**; the installer only sets it when it first writes the `statusLine` block, so an existing value is never overwritten. Tune or remove it in `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "bash ~/.claude/statusline-command.sh",
    "refreshInterval": 60
  }
}
```

On Windows the script takes ~285ms to run, so keep `refreshInterval` at `2` or higher there; a value below the script's own runtime can blank the bar. Animated effects (`activity_pulse`, `activity_scanner`) need a low **odd** value such as `3` to animate.

## Configuration notes worth knowing

- **Gradient bars** (`bar_gradient`, on by default): each filled cell is interpolated along the theme's gradient (the `default` theme uses a green→red heat ramp). `false` gives flat bars; `heat` forces green→red on any theme. No-op under `mono`/`NO_COLOR`. Preview with `--demo`.
- **Context warnings are compaction-aware**: Claude Code auto-compacts at a fixed reserve below the window (~83% of a 200k window, ~92% of a 400k one, ~97% of a 1M one). Many 1M models use an auto-compact window near 400k without any setting, and since 2.1.336 Claude Code counts the percentage against that one. The bar works the size out from the tokens and shows it, for example `27% of 400k`. Before Claude's first answer there is nothing to work it out from, so it can say `0% of 1M` until then, and in the first few percent the size is a best guess. With `context_warn_threshold=auto` (default) the `│` marker sits at that point and `▲` fires within 20k tokens of it. Honours `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, the `autoCompactWindow` setting, and `DISABLE_AUTO_COMPACT`; set a number to use a fixed percentage instead.
- **Animated effects** (opt-in `activity_pulse`, `activity_scanner`): need a low **odd** `refreshInterval` such as `3` to animate, otherwise they sit static. `/claude-code-status-bar:configure` can set it for you.
- **Claude API status** (opt-in `show_claude_status`, off by default): a degraded-only early-warning badge fed by the public [`status.claude.com`](https://status.claude.com) page. It polls in the background (never on the render path, so it can't slow or block the bar) and appears **only when Claude is degraded**: `claude_status_min=major` (default) shows major/critical outages, `minor` also surfaces minor degradation and maintenance windows. It's an early warning, not ground truth: a status page is reactive and can lag a live incident.
- **Usage promotions** (`show_usage_promo`, on by default): while Anthropic runs a promotion such as doubled usage for your account, the bar shows `2x usage (9d4h)` with the time left, and nothing the rest of the time. Anthropic sends the promotion (start, end and label, so `3x` works too) to Claude Code, which keeps it in `~/.claude.json`; the bar reads it from there in the background, so there is no request and nothing to update when a new one starts. It is an undocumented field: if Claude Code changes it, the badge stops showing until the bar is updated. It also needs Claude Code to fetch its feature flags, which some privacy settings turn off. If you set your own `line1`/`line2`/`line3`, add the `usage_promo` token where you want it.
- **Git results are cached** (`git_cache_seconds=5`, default): each folder's branch, dirty count and ahead/behind are reused for 5 seconds by every session, then refreshed by a background job, so most renders run no git at all. A branch switch or new file can show up a few seconds late. `git_cache_seconds=0` runs git on every render (the old behaviour). For huge or network-mounted repos, `git_untracked=false` skips the untracked-file scan and `git_timeout=N` caps each git call.
- **Session file for other tools** (opt-in `session_file`, off by default): Claude Code tells only the status line the real context window size (1M vs 200k); hooks never see it. With `session_file=true` the script keeps `~/.claude/.statusline-sessions/<session_id>.json` up to date so a local tool (a terminal panel, say) can show each session's context use. One line of JSON: `{"session_id":"…","context_window_size":1000000,"total_input_tokens":257000,"used_percentage":26,"compact_at":967000,"cwd":"…","at":<epoch>}`. `total_input_tokens` is the tokens in context now (Claude Code 2.1.132+), `used_percentage` is Claude Code's own (since 2.1.336 it counts against the auto-compact window, not `context_window_size`), `compact_at` the token count where auto-compact fires (same rules as the `│` marker; `null` when compaction is off), and any value Claude Code didn't send is `null`. The file is written through a temp file and a rename, only when a value changes (`at` is the time of that change), and swept after 7 days untouched. The bar's output is the same with it on or off.
- **Narrow terminals**: with `enable_truncation=true` (default) low-priority segments drop tier by tier (the moving bars hint first, then the update notice, directory and branch last), after `dir_style=auto` has already collapsed the path to its basename.
- **Groups**: `use_groups=true` brackets related segments: `[model + context]` `[usage bars]` `[git stats]` `[duration + cost]`.
- **Trust level**: the config is sourced as bash, so treat it like your `.bashrc` and only put your own settings in it. (`show_usage_weekly` still works as an alias for `show_usage_7d`.)
- **Moving bars hint** (`show_mod_hint`, on by default): `✦ new: moving bars` at the end of the bar tells people who already use the status bar about the optional [moving bars](../README.md#already-use-the-status-bar) add-on. It shows for one week, counted from the first render that really printed it, only on Claude Code 2.1.358 or newer, and never once the add-on was used. It never costs another part its room, and it is left out of the sum that decides whether the folder path is shortened. Where it does not fit beside the bar, it goes behind the activity line if that stays whole, or on a second row of its own while the bar has only one. `show_mod_hint=false` hides it.

## CLI flags

The script normally runs with no arguments, fed JSON on stdin by Claude Code. The flags are for setup, diagnostics, and removal; the handy ones are `--update`, `--demo`, `--check-update`, and `--uninstall`.

| Flag | Description |
|------|-------------|
| `--help`, `-h` | Show usage info and exit. |
| `--version`, `-v` | Print the installed version and exit. |
| `--check-update` | Clear the update cache and synchronously check GitHub for a newer version. Prints current and latest, plus the `--update` command if an update exists. |
| `--update` | Download and install the latest version in place: overwrites `statusline-command.sh` and the two Node helpers, bumps `.statusline-version`, and clears the update cache. Each file is staged and only swapped in once every download succeeds, so a failed fetch changes nothing. Never touches `statusline.conf` or `settings.json`. |
| `--open-config` | Open `~/.claude/statusline.conf` in your editor, creating it from the commented example template first if it doesn't exist yet. Editor preference: `$STATUSLINE_EDITOR`, then VS Code (`code`), then `$VISUAL`/`$EDITOR`, then the platform's default opener (`open`/`xdg-open`/`cygstart`/`start`). |
| `--dump-config` | Print the resolved configuration (defaults merged with your `statusline.conf`) as sorted `key=value` lines. The fastest answer to "why isn't my override taking effect?" |
| `--dump-stdin` | Echo the JSON Claude Code sends (pretty-printed when a working python3 is on PATH) plus a YES/NO report of detected fields: `rate_limits`, `transcript_path`, nested `model`, nested `context_window`. Pipe JSON in: `echo '<json>' \| bash ~/.claude/statusline-command.sh --dump-stdin` |
| `--benchmark [N]` | Time N end-to-end runs (default 5) against a realistic canned payload and report min/avg/max, for picking a safe `refreshInterval`. Needs GNU date `%N` (Linux/MSYS2). Add `STATUSLINE_PROFILE=1` to any run for a per-phase breakdown on stderr. |
| `--demo [theme]` | Preview a theme with a realistic canned payload, e.g. `--demo tokyo-night`. With no argument (or `all`) it cycles all eight themes, each labelled. Renders without touching your `statusline.conf`. |
| `--uninstall` | Interactively remove all installed files. See [Uninstall](install.md#uninstall). |
