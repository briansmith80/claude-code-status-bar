<div align="center">

<img src="docs/assets/hero.svg" alt="claude-code-status-bar: real-time Claude Code usage, context window, live activity, and session cost, right in your status bar" width="880">

[![ShellCheck](https://github.com/briansmith80/claude-code-status-bar/actions/workflows/shellcheck.yml/badge.svg)](https://github.com/briansmith80/claude-code-status-bar/actions/workflows/shellcheck.yml)
[![Tests](https://github.com/briansmith80/claude-code-status-bar/actions/workflows/tests.yml/badge.svg)](https://github.com/briansmith80/claude-code-status-bar/actions/workflows/tests.yml)
[![Version](https://img.shields.io/github/v/release/briansmith80/claude-code-status-bar?label=version&color=blue)](https://github.com/briansmith80/claude-code-status-bar/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-555)
[![Made for Claude Code](https://img.shields.io/badge/made%20for-Claude%20Code-d97757)](https://code.claude.com)
[![Listed on ClaudePluginHub](https://www.claudepluginhub.com/badge/briansmith80-claude-code-status-bar)](https://www.claudepluginhub.com/plugins/briansmith80-claude-code-status-bar?ref=badge)

*Your quota burn, context fill, git state, and live activity, visible under every response.*

[![Live interactive demo](https://img.shields.io/badge/%F0%9F%8C%90%20Live%20interactive%20demo-d97757?style=for-the-badge)](https://briansmith80.github.io/claude-code-status-bar/)

<sub>Independent open-source project. Not made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic.</sub>

</div>

---

Claude Code warns you about your rate limit and your full context window only once it's already too late to act gracefully. This Claude Code status line keeps those numbers, plus your git state, session cost, and what Claude is doing right now, under every response:

<div align="center">

<img src="docs/assets/hero-demo.svg?v=2" alt="Animated demo: line 1's context bar fills green to red as a session progresses and the auto-compact warning fires while usage and cost climb; line 2 shows live tools, a running subagent, and the todo bar filling 0/5 to 5/5" width="880">

</div>

```
~/my-app on ↱ main  ◆ Opus 4.8 (1M)  ███████░░│ 78% of 1M  5hr (2h20m) ███░░│░░░░ 37%  wk (3d4h) ███████░│░ 72%  +42 -7  ● 3 dirty  ↓2 ↑1  12m  $0.45
→ Edit SignupForm.tsx  [Edit 5 · Read 4 · Bash 2]  │  ⚒ research 12s  │  ██░░░ 2/5 Add tests
```

<sub>**Line 1:** dir · branch · model · context fill · 5h + weekly quota · git state · duration · cost   •   **Line 2:** live tool · tool counts · subagent · todos</sub>

- **Quota**: 5-hour and weekly usage with pacing markers showing where you *should* be for even consumption.
- **Context**: a colour-coded bar that warns *before* auto-compact, not after.
- **Live activity**: a second line of running tools, subagents, and todo progress.
- **Cost**: session cost and burn rate, colour-coded.
- **[Moving bars](#moving-bars)**: an optional add-on that shows context and usage as smoothly moving bars above the message box, in the desktop app too.
- **Usage promotions**: when Claude runs one, such as 2x usage, a badge shows it with the time left, then goes away by itself:

<div align="center">

<img src="docs/assets/promo-badge.svg" alt="The 5-hour and weekly usage bars, followed by a green badge that reads 2x usage with 8 days and 3 hours left" width="640">

</div>

Pure bash, no jq, no compiled binaries, one-line install, eight colour themes. Works on macOS, Linux, and Windows (Git Bash); every network call runs in the background, so the bar itself never blocks. Backed by 341 automated tests on all three platforms (plus ShellCheck) in CI.

## Install

**macOS / Linux** (or Git Bash on Windows):

```bash
curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.sh | bash
```

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.ps1 | iex
```

**The status bar appears after the next Claude Code response** (not immediately). It needs only `bash` and `curl`, both already required by Claude Code on every OS; `git` and `Node.js` are optional and just light up extra segments. Re-running either installer is always safe, and it's also how you update.

**If it helps you, please give it a ⭐.** Stars are how other people find it.

**Pick a theme** (optional): set `colour_theme` in `~/.claude/statusline.conf` or run `/claude-code-status-bar:configure`, and preview all eight with `bash ~/.claude/statusline-command.sh --demo`.

<details>
<summary>What the installer does (non-interactive, safe to re-run)</summary>

<br>

1. Download `statusline-command.sh`, the optional Node.js helpers (`statusline-helper.js` for the activity line; `statusline-subagent.js`, the agent panel renderer for Claude Code before 2.1.326), and the version file into `~/.claude/`.
2. Create `~/.claude/settings.json` with a `statusLine` entry, or merge it into your existing file **without touching your other settings**. The bash installer merges using node, python3, or python; the PowerShell installer does it natively.
3. An existing `statusLine` entry is left untouched, with one exception: a command this installer itself wrote in an older format (MSYS-style `/c/...` or unquoted paths, which fail under some spawn shells on Windows) is upgraded in place on re-run. On Claude Code 2.1.326+, a `subagentStatusLine` entry this installer wrote earlier is removed (the agent rows are a [mod](#subagent-status-line) now); a custom one is left alone. Migrating from another status line? Remove your old entry first, then re-run the installer.
4. If the bash installer finds no JSON-capable interpreter, it prints the exact snippets to paste into `settings.json` yourself.
5. Clear the update-check cache so the new version is picked up immediately.

</details>

<details>
<summary>Windows notes</summary>

<br>

The status bar runs through Git for Windows, which Claude Code on Windows already requires; the PowerShell installer checks for `bash` and tells you what to do if it is missing. Avoid piping `curl.exe` output straight into `bash` from PowerShell: PowerShell 5.1 re-encodes pipeline data between native programs and can corrupt the script. If you prefer the bash installer from PowerShell, run it as one unit instead: `bash -c "curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.sh | bash"`

</details>

### Plugin install

If you prefer the Claude Code plugin system:

```
/plugin marketplace add briansmith80/claude-code-status-bar
/plugin install claude-code-status-bar
/claude-code-status-bar:setup
```

The plugin ships two slash commands:

| Command | What it does |
|---------|--------------|
| `/claude-code-status-bar:setup` | Guided install: copies the files from the plugin cache (no network download), configures `settings.json` (asking before replacing an existing `statusLine` entry), runs a smoke test, and offers to set a theme and toggles. |
| `/claude-code-status-bar:configure` | Interactive editor for `~/.claude/statusline.conf`: themes, segment toggles, display options, and grouping, written as a minimal diff against the defaults. |

<details>
<summary><strong>Manual install</strong> (without the installer)</summary>

<br>

1. Download the files to `~/.claude/`:

```bash
curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/statusline-command.sh -o ~/.claude/statusline-command.sh
curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/VERSION -o ~/.claude/.statusline-version
# Optional: live activity line (requires Node.js)
curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/statusline-helper.js -o ~/.claude/statusline-helper.js
```

2. Make it executable: `chmod +x ~/.claude/statusline-command.sh`
3. Add to `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "bash ~/.claude/statusline-command.sh"
  }
}
```

</details>

**Jump to:** [Configuration](#configuration) · [Colour themes](#colour-themes) · [Segments](#segments) · [CLI flags](#cli-flags) · [Updating](#updating) · [Troubleshooting](#troubleshooting)

## Highlights

- **Auto-compact awareness**: the context bar marks the point where Claude Code will auto-compact and fires a `▲` warning within 20k tokens of it, on any window size, also when Claude Code uses a smaller auto-compact window than the model's own.
- **Pacing markers**: a `│` on each usage bar shows where your usage *should* be for even consumption, so "37% used" becomes "37% used and comfortably under pace".
- **Burn-rate forecast**: when you're on track to hit a limit *before* it resets, the countdown turns into a `▲time-to-limit` warning (e.g. `▲1h20m`). It stays quiet while you're under pace, so it only speaks up when it matters.
- **Model-scoped weekly limits**: if your plan carries a per-model weekly cap (the "Fable"/"Opus" row on claude.ai) and it's running hotter than the all-models one, the weekly bar swaps to it — `wk:Fable (3d17h) ███░░ 36%` — because that's the limit that will actually throttle you.
- **Live activity line**: running tools, completed tool counts, subagent status, and todo progress, parsed from Claude Code's transcript by an optional Node.js helper.
- **Subagent panel rows**: a status icon, elapsed time, token cost, and a live `tok/s` burn rate for every running subagent, as a Claude Code mod.
- **Pure bash, no jq**: bash 3.2+ (stock macOS works); JSON is parsed with bash regex, so there's nothing to compile or install on Windows.
- **Never blocks**: update checks, the usage fallback, and transcript parsing all run in background subshells; the bar renders from caches.

## How it compares

There are a lot of Claude Code status lines now, and the big ones are good. This is where this one differs from three popular ones:

| | **this** | claude-hud | ccstatusline | claude-powerline |
|---|:---:|:---:|:---:|:---:|
| Runs without Node.js | ✅ bash (Node adds the activity line) | ❌ | ❌ Node or Bun | ❌ |
| Marker for an even pace on the usage bars | ✅ | – | ✅ | ✅ opt-in |
| Time left before you hit a limit (`▲1h20m`) | ✅ | – | ✅ | – |
| Badge while a usage promotion runs (`2x usage`) | ✅ | – | – | – |
| Marks the auto-compact point and warns before it | ✅ | – | ⚠️ as a percentage | ⚠️ as a percentage |
| Warning when Claude itself has problems | ✅ opt-in | – | ✅ | – |
| Live tools, subagents and todos | ✅ | ✅ | – | – |
| Automated tests on macOS, Linux and Windows | ✅ 341 | ✅ | ⚠️ Linux | ⚠️ Linux |

<sub>From each project's public docs and test setup on 26 December 2026. "–" means we didn't find it there. They change quickly, so check their repos, and tell us if a cell is wrong.</sub>

## Layouts (1–3 lines)

By default the bar is two lines — **line 1** the metrics bar (directory, branch, model, context, usage limits, git state, duration, cost) and **line 2** the live activity line. Since v2.19.0 you can rearrange that across **up to three lines**, putting any segment on any line, in any order.

Pick a preset with `layout=`:

| Preset | Line 1 | Line 2 | Line 3 |
|--------|--------|--------|--------|
| `classic` *(default)* | all metrics | live activity | — |
| `three-line` | model · context · usage · duration · cost | dir · branch · git state | live activity |
| `stacked` | dir · branch · model · context · usage · cost | git state · duration | live activity |

Or hand-build each line with a space-separated list of segment **tokens** (these override the preset, per line). **Quote any value with spaces** — `statusline.conf` is sourced as shell:

```bash
# ~/.claude/statusline.conf
line1="model context usage_5h usage_7d duration cost"
line2="dir branch lines_changed ahead_behind dirty stash pr"
line3="activity"
```

Reorder freely (e.g. activity on top), and set a line to `""` to hide that row. Tokens: `dir` `branch` `model` `context` `usage_5h` `usage_7d` `usage_promo` `lines_changed` `dirty` `ahead_behind` `stash` `pr` `duration` `worktree` `cost` `cost_rate` `vim` `agent` `effort` `fast_mode` `tokens` `update` `activity`. A token still obeys its `show_*` toggle, unknown tokens are ignored, a segment lives on the first line that lists it, and segments you don't list anywhere won't show. The default (no `layout`/`line*` set) is byte-identical to previous versions.

### Icons

`icon_set=classic` (the default) keeps the original glyphs; `icon_set=modern` switches to a more coherent set — directory ↱, branch ⑂, lines-changed ⇄, and a duration ⏱ that fills a previously-empty slot (model ◆ is unchanged). `use_icons=false` removes all icons regardless of the set.

### The live activity line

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

<details>
<summary>Activity-line details</summary>

<br>

- The line appears only when there is activity to show. It hides when the cached activity is older than `activity_ttl_seconds` (default 120, chosen to stay above typical `refreshInterval` values) and reappears once the helper has re-parsed the transcript.
- Completed tools, failures, and finished subagents stop being displayed five minutes after they finish; the tool counts cover the whole session.
- Transcript parsing is incremental: each run parses only the lines appended since the last one, so even very long sessions stay cheap. The line is also trimmed to your terminal width (via `$COLUMNS`) so it never wraps.
- Parsing happens in a background process, so the line runs one status bar refresh behind the transcript. That keeps the bar itself instant.
- It requires Node.js on your `PATH`, the `statusline-helper.js` file (installed by default), and a Claude Code version that sends `transcript_path` (2.1+). If any of those are missing, line 2 silently stays off and everything else works.
- Each session gets its own activity cache (keyed by Claude Code's session ID), so parallel Claude Code windows never show each other's activity. Stale per-session caches are swept automatically after a day.
- Disable it entirely with `show_activity=false` in your config.

</details>

## Usage limits & pacing

New to this? [How to see your Claude Code usage limits](https://briansmith80.github.io/claude-code-status-bar/usage-limits.html) covers the built-in ways too.

The bar shows your Anthropic usage limits as colour-coded progress bars with reset labels:

```
5hr (2h20m) ███│░░░░░░ 37%  wk (3d4h) ███████│░░ 72%
```

- **5hr** / **wk**: the rolling 5-hour and 7-day windows, each with the time remaining until reset.
- **`wk:Fable`** (model-scoped swap, on by default): some plans have a per-model weekly cap alongside the all-models one — the "Fable" or "Opus" row on claude.ai's usage page. When that scoped cap is running **higher** than the all-models one, it binds first, so the weekly bar swaps to it and names the model. Under or at the all-models level, the plain `wk` bar stays. Pacing marker, countdown, and burn-rate forecast all compute on whichever limit is shown. Set `usage_scoped=false` for the plain all-models bar always.
- **`│` pacing marker**: where your usage *should* be for even consumption across the window. Bar past the marker means you are ahead of pace and may hit the limit early; behind it means you have headroom.
- **`~` suffix** (e.g. `37%~`): the data came from the OAuth cache and is stale (more than two refresh intervals old).

### Label style: reset time or countdown

By default the label counts down the time remaining (`5hr (2h20m)`, `wk (3d4h)`). Set `usage_label=clock` to show the reset moment instead (`5hr (2pm)`, `wk (fri,3am)`).

<details>
<summary>Keeping the countdown fresh with <code>refreshInterval</code></summary>

<br>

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

</details>

<details>
<summary>Where the usage data comes from (and the OAuth fallback)</summary>

<br>

1. **Stdin (preferred)**: Claude Code 2.1+ sends `rate_limits` directly in the JSON it pipes to the bar. Real-time, zero network requests, no configuration. The 5h and all-models weekly numbers always come from here when available.
2. **OAuth API (fallback + scoped limits)**: the script fetches `api.anthropic.com/api/oauth/usage` in a background subshell, cached for 10 minutes (`usage_cache_seconds`); on repeated failures it backs off exponentially, up to 30 minutes (tracked in `~/.claude/.statusline-usage-backoff`). For older Claude Code versions this supplies the 5h/7d numbers themselves; on current versions it is only read for the model-scoped weekly limit (`usage_scoped`), which Claude Code doesn't forward on stdin. It reads your existing Claude Code token, so nothing extra is needed:

| Platform | Credential source |
|----------|------------------|
| macOS | Keychain (`Claude Code-credentials`), falling back to `~/.claude/.credentials.json` |
| Linux | `~/.claude/.credentials.json` |
| Windows / MSYS2 | `~/.claude/.credentials.json` |

The token must have the `user:profile` scope, which browser sign-in grants automatically. Tokens created with `claude setup-token` only have `user:inference` and will not work; quit all Claude Code instances and restart to trigger a fresh browser OAuth login.

Everything about the OAuth path is fail-silent: no usable token (API-key sessions, CI) means the fetch quietly backs off and the bar renders from stdin exactly as before — no prompt, no error, no delay. If neither source has data, the usage segments are hidden. Run `--dump-stdin` (see [CLI flags](#cli-flags)) to check which fields your Claude Code version sends.

</details>

## Configuration

The installers create `~/.claude/statusline.conf` on first install: a fully commented copy of [`statusline.conf.example`](statusline.conf.example) with every option and its default. Uncomment and edit the lines you want; it's **never overwritten** by updates. Confirm resolved values any time with `--dump-config`. A few common ones:

```bash
# ~/.claude/statusline.conf
colour_theme=default        # default | nord | dracula | solarized | tokyo-night | catppuccin | matrix | mono
bar_gradient=true           # true = theme ramp | false = flat | heat = fixed green→red
usage_label=countdown       # countdown (2h20m) | clock (2pm)
dir_style=auto              # auto (responsive) | full | basename
show_cost_rate=false        # opt-in: $/hr burn rate
auto_update=false           # opt-in: install new versions in the background
```

The full list (every segment toggle, the activity-line options, grouping, and timing) lives in [`statusline.conf.example`](statusline.conf.example).

<details>
<summary>Configuration notes worth knowing</summary>

<br>

- **Gradient bars** (`bar_gradient`, on by default): each filled cell is interpolated along the theme's gradient (the `default` theme uses a green→red heat ramp). `false` gives flat bars; `heat` forces green→red on any theme. No-op under `mono`/`NO_COLOR`. Preview with `--demo`.
- **Context warnings are compaction-aware**: Claude Code auto-compacts at a fixed reserve below the window (~83% of a 200k window, ~92% of a 400k one, ~97% of a 1M one). Many 1M models use an auto-compact window near 400k without any setting, and since 2.1.336 Claude Code counts the percentage against that one. The bar works the size out from the tokens and shows it, for example `27% of 400k`. Before Claude's first answer there is nothing to work it out from, so it can say `0% of 1M` until then, and in the first few percent the size is a best guess. With `context_warn_threshold=auto` (default) the `│` marker sits at that point and `▲` fires within 20k tokens of it. Honours `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, the `autoCompactWindow` setting, and `DISABLE_AUTO_COMPACT`; set a number to use a fixed percentage instead.
- **Animated effects** (opt-in `activity_pulse`, `activity_scanner`): need a low **odd** `refreshInterval` such as `3` to animate, otherwise they sit static. `/claude-code-status-bar:configure` can set it for you.
- **Claude API status** (opt-in `show_claude_status`, off by default): a degraded-only early-warning badge fed by the public [`status.claude.com`](https://status.claude.com) page. It polls in the background (never on the render path, so it can't slow or block the bar) and appears **only when Claude is degraded** — `claude_status_min=major` (default) shows major/critical outages, `minor` also surfaces minor degradation and maintenance windows. It's an early warning, not ground truth: a status page is reactive and can lag a live incident.
- **Usage promotions** (`show_usage_promo`, on by default): while Anthropic runs a promotion such as doubled usage for your account, the bar shows `2x usage (9d4h)` with the time left, and nothing the rest of the time. Anthropic sends the promotion (start, end and label, so `3x` works too) to Claude Code, which keeps it in `~/.claude.json`; the bar reads it from there in the background, so there is no request and nothing to update when a new one starts. It is an undocumented field: if Claude Code changes it, the badge stops showing until the bar is updated. It also needs Claude Code to fetch its feature flags, which some privacy settings turn off. If you set your own `line1`/`line2`/`line3`, add the `usage_promo` token where you want it.
- **Git results are cached** (`git_cache_seconds=5`, default): each folder's branch, dirty count and ahead/behind are reused for 5 seconds by every session, then refreshed by a background job, so most renders run no git at all. A branch switch or new file can show up a few seconds late. `git_cache_seconds=0` runs git on every render (the old behaviour). For huge or network-mounted repos, `git_untracked=false` skips the untracked-file scan and `git_timeout=N` caps each git call.
- **Session file for other tools** (opt-in `session_file`, off by default): Claude Code tells only the status line the real context window size (1M vs 200k); hooks never see it. With `session_file=true` the script keeps `~/.claude/.statusline-sessions/<session_id>.json` up to date so a local tool (a terminal panel, say) can show each session's context use. One line of JSON: `{"session_id":"…","context_window_size":1000000,"total_input_tokens":257000,"used_percentage":26,"compact_at":967000,"cwd":"…","at":<epoch>}`. `total_input_tokens` is the tokens in context now (Claude Code 2.1.132+), `used_percentage` is Claude Code's own (since 2.1.336 it counts against the auto-compact window, not `context_window_size`), `compact_at` the token count where auto-compact fires (same rules as the `│` marker; `null` when compaction is off), and any value Claude Code didn't send is `null`. The file is written through a temp file and a rename, only when a value changes (`at` is the time of that change), and swept after 7 days untouched. The bar's output is the same with it on or off.
- **Narrow terminals**: with `enable_truncation=true` (default) low-priority segments drop tier by tier (update notice first, directory and branch last), after `dir_style=auto` has already collapsed the path to its basename.
- **Groups**: `use_groups=true` brackets related segments: `[model + context]` `[usage bars]` `[git stats]` `[duration + cost]`.
- **Trust level**: the config is sourced as bash, so treat it like your `.bashrc` and only put your own settings in it. (`show_usage_weekly` still works as an alias for `show_usage_7d`.)

</details>

## Colour themes

Eight built-in themes, spread across a saturation/temperature ladder so no two read alike. Each preview is a **real render** of the bar in that theme (the same output `--demo` prints):

**`default`** · bold, bright primary heat gradient

<img src="docs/assets/themes/default-demo.svg" alt="default theme: cyan directory, magenta branch, orange Opus, green-to-red heat gradient bars" width="880">

<details>
<summary><strong>Preview the other seven themes</strong> (dracula · tokyo-night · catppuccin · solarized · nord · matrix · mono)</summary>

<br>

**`dracula`** · neon, electric

<img src="docs/assets/themes/dracula-demo.svg" alt="dracula theme: purple directory, pink branch, neon green-to-orange gradient bars" width="880">

**`tokyo-night`** · deep midnight blue + neon

<img src="docs/assets/themes/tokyo-night-demo.svg" alt="tokyo-night theme: royal-blue directory, violet branch, peach Opus, green-to-peach gradient bars" width="880">

**`catppuccin`** · soft warm pastel

<img src="docs/assets/themes/catppuccin-demo.svg" alt="catppuccin theme: lavender directory, mauve branch, soft pastel green-to-pink gradient bars" width="880">

**`solarized`** · earthy, vintage

<img src="docs/assets/themes/solarized-demo.svg" alt="solarized theme: teal directory, violet branch, earthy olive-to-red gradient bars" width="880">

**`nord`** · muted, cool steel

<img src="docs/assets/themes/nord-demo.svg" alt="nord theme: steel-blue directory, muted-purple branch, sage-to-terracotta gradient bars" width="880">

**`matrix`** · monochrome phosphor green

<img src="docs/assets/themes/matrix-demo.svg" alt="matrix theme: monochrome phosphor green, dark-to-bright gradient bars" width="880">

**`mono`** · greyscale, no colour

<img src="docs/assets/themes/mono-demo.svg" alt="mono theme: greyscale, flat bars distinguished by block shading, no colour" width="880">

</details>

The named themes render in **24-bit truecolour** when your terminal supports it (force with `STATUSLINE_TRUECOLOR=1`/`0`), falling back to the nearest **256-colour**. `default` tracks your terminal's own ANSI palette; `matrix` is a monochrome phosphor-green tribute (removals are dim green, not red); `mono` and [`NO_COLOR`](https://no-color.org/) drop all colour. Set `colour_theme` in `statusline.conf` (or run `/claude-code-status-bar:configure`); it takes effect on the next render, and `--dump-config | grep colour_theme` confirms it applied.

## Updating

When a new version is available you'll see `↑ <version>` in the bar (e.g. `↑ 2.18.1`), clickable through to that release's notes. The check runs in the background every 6 hours. The simplest way to update is the built-in self-update:

```bash
bash ~/.claude/statusline-command.sh --update
```

It downloads the latest script and helpers, swaps them in only once every file has downloaded, bumps the version, and leaves your `settings.json` entries alone. It also refreshes `statusline.conf.example` and, **only if you don't have a `statusline.conf` yet**, creates one from it; your existing config is never overwritten. Run `--check-update` first to see what's current versus latest. (Too old to have `--update`? Re-running the [installer](#install) also updates in place.)

### Automatic updates (opt-in)

Set `auto_update=true` in `statusline.conf` and the bar installs new versions for you: once the background check flags a newer release, it runs the same self-update in a detached background process (it never blocks rendering), serialised with a lock so parallel sessions don't all download at once. A failed or interrupted download changes nothing, and `statusline.conf`/`settings.json` are never touched. It stays off by default so the tool never replaces its own executable without you asking.

## Uninstall

```bash
bash ~/.claude/statusline-command.sh --uninstall
```

It lists what will be deleted and asks for confirmation, prompts **separately** before removing `statusline.conf` (so you can keep your config for a reinstall), and reminds you to remove the `statusLine` block from `~/.claude/settings.json` yourself.

<details>
<summary>Manual removal, if you prefer</summary>

<br>

```bash
rm -f ~/.claude/statusline-command.sh
rm -f ~/.claude/statusline-helper.js
rm -f ~/.claude/statusline-subagent.js
rm -f ~/.claude/.statusline-version
rm -f ~/.claude/.statusline-update-cache
rm -f ~/.claude/.statusline-usage-cache
rm -f ~/.claude/.statusline-usage-backoff
rm -f ~/.claude/.statusline-activity-cache
rm -f ~/.claude/.statusline-activity-cache.*
rm -f ~/.claude/.statusline-node-path
rm -f ~/.claude/.statusline-compact-cache
rm -f ~/.claude/.statusline-claude-status-cache
rm -f ~/.claude/.statusline-promo-cache ~/.claude/.statusline-promo-cache.tmp
rm -f ~/.claude/.statusline-git-cache.*
rm -f ~/.claude/.statusline-*.lock
rm -rf ~/.claude/.statusline-transcript-cache
rm -rf ~/.claude/.statusline-autoupdate.lock
rm -rf ~/.claude/.statusline-sessions
rm -f ~/.claude/statusline.conf.example
rm -f ~/.claude/statusline.conf   # your config; skip this line to keep it
```

Then remove the `"statusLine"` block from `~/.claude/settings.json`.

</details>

## Segments

All segments are on by default except token counts, cost rate, and the Claude API status badge. Zero-valued segments auto-hide (configurable via `auto_hide`), and segments whose data is missing are simply omitted, so your actual bar is usually shorter than the full list.

<details>
<summary>All 22 line-one segments</summary>

<br>

| Segment | Looks like | Toggle | Notes |
|---------|-----------|--------|-------|
| Directory | `~/my-app` | `show_directory` | Prefers `workspace.current_dir`, falls back to `cwd`; home shown as `~` |
| Branch | `on ↱ main` | `show_branch` | Short commit hash when detached; truncate long names with `branch_max_length` |
| Vim mode | `NORMAL` | `show_vim_mode` | Only when Claude Code sends `vim.mode` |
| Model | `◆ Opus 4.8 (1M)` | `show_model` | Tier colours: Haiku green, Sonnet yellow, Opus orange, Fable purple (theme-aware); the redundant " context" is trimmed from the name |
| Agent name | `▸ my-agent` | `show_agent` | Only when running with an agent |
| Effort level | `eff:xhigh` | `show_effort` | Reasoning effort, when Claude Code sends `effort.level` (CC 2.1.133+) |
| Fast mode | `⚡ fast` | `show_fast_mode` | Only when fast mode is on; yellow because it bills at a higher rate |
| Context bar | `███████░│░ 78% of 200k` | `show_context_bar` | Green under 50%, yellow 50-79%, red 80%+. The `│` marker sits at the auto-compact point; `▲` appears within 20k tokens of it |
| Token counts | `348k in 820 out` | `show_tokens` *(off)* | From the most recent API response: `in` is the context it carried, `out` the size of that one reply (a few hundred tokens is normal, so it's shown exactly under 1k and as `1.2k` under 10k). Cumulative session totals before CC 2.1.132. |
| 5-hour usage | `5hr (2h20m) ███│░░░░░░ 37%` | `show_usage_5h` | Rolling 5-hour window with countdown to reset and pacing marker |
| Weekly usage | `wk (3d4h) ███████│░░ 72%` | `show_usage_7d` | Rolling 7-day window with countdown to reset and pacing marker. Swaps to a per-model weekly cap (`wk:Fable … 36%`) when that cap is the binding one; `usage_scoped=false` disables |
| Usage promotion | `2x usage (9d4h)` | `show_usage_promo` | Shows only while Claude runs a usage promotion, with the time left. See the note under [Configuration](#configuration) |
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
| Moving bars hint | `✦ new: moving bars` | `show_mod_hint` | A pointer to the optional [moving bars](#moving-bars) add-on. Shows for one week, only on Claude Code 2.1.358 or newer, and never once you have used the add-on. The first part to go in a narrow window |
| Update notice | `↑ 2.18.1` | *(automatic)* | Background version check against GitHub every 6 hours; shows the new version, links to its release notes, and `--update` installs it |
| Live activity | *(its own line by default; place anywhere via `layout`)* | `show_activity` | Running tools, tool counts, subagents, todo progress; `activity_colour=false` for the classic all-dim look |

Every segment above is also a layout **token** you can assign to a specific line. Most token names match the toggle's `show_*` suffix (e.g. `usage_5h`, `lines_changed`), but a few are shorter — `vim` (`show_vim_mode`), `context` (`show_context_bar`), `dirty` (`show_dirty_count`). The token list under [Layouts](#layouts-13-lines) is the source of truth.

</details>

Before the first API response of a session, the bar shows a dim `Starting...` placeholder. That is normal; the real segments appear as soon as Claude Code sends model and context data.

## CLI flags

The script normally runs with no arguments, fed JSON on stdin by Claude Code. The flags are for setup, diagnostics, and removal; the handy ones are `--update`, `--demo`, `--check-update`, and `--uninstall`.

<details>
<summary>All CLI flags</summary>

<br>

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
| `--uninstall` | Interactively remove all installed files. See [Uninstall](#uninstall). |

</details>

## Moving bars

An optional add-on: your context, 5-hour and weekly limits as bars that move, right above the message box. In the terminal and in the desktop app's Code tab, and as still bars in VS Code.

<div align="center">

<img src="docs/assets/moving-bars-demo.svg" alt="Three bars above the message box: context, 5-hour limit and weekly limit. They fill while Claude works. The context turns red close to the point where Claude Code compacts, then drains; the 5-hour bar turns red when it runs ahead." width="880">

</div>

- **They fill smoothly while Claude works**, and rest when nothing happens.
- **The upright line** is an even pace on the two limits, and the point where Claude Code compacts on the context.
- **They pulse when it is time to look**: over an even pace, or within 20k tokens of a compact. The words change to `▲` and what is left.

Install it in Claude Code:

```
/plugin install status-bar-moving-bars --marketplace briansmith80/claude-code-status-bar
```

In the desktop app: `+` next to the message box, **Plugins**, **Add marketplace**, type `briansmith80/claude-code-status-bar`, then add `status-bar-moving-bars`.

Then type `/bars demo` to see it move. `/bars still` stops the motion and `/bars off` hides the bars. It uses your `colour_theme` and works with or without the status bar. It needs Claude Code 2.1.358 or newer. More in [its own notes](mods/moving-bars/README.md).

### Already use the status bar?

Updating the status bar changes nothing by itself. The moving bars are a separate install, and you can go back at any time.

1. Check your Claude Code with `claude --version`. It has to be 2.1.358 or newer.
2. Install the add-on with the line above and start Claude Code again.
3. Type `/bars demo` to see it move.
4. Pick where it goes:

| Type | What you get |
|---|---|
| `/bars split` | The bars above the message box, the folder and the chat's numbers under it. This is what you start with |
| `/bars above` | Everything above the message box: the bars, the status bar's words, and what Claude is doing |
| `/bars under` | Your status bar where it always was, with its bars moving |

`/bars settings` opens a tab where you switch parts on and off, pick a look and a theme. What you pick there goes into a few lines of its own at the end of `statusline.conf`. A copy of the file is made first, and one button puts everything back.

To go back, type `/bars off`, or remove the add-on in `/plugin`. Your status bar is then as it was.

Claude Code warns about every add-on of this kind that it "may approve or rewrite every tool call", as it can't look inside. This one approves and rewrites none. It reads your usage, the status bar's text and `statusline.conf`, and notes which tools Claude runs to show what it is doing. It writes `statusline.conf` only when you pick something, and compacts the chat only when you press that button and say yes. It keeps your last limits in its own file on your computer and sends nothing.

## Subagent status line

While subagents run, Claude Code shows an agent panel below the prompt. The `status-bar-agent-rows` mod restyles those rows to match the status bar and adds live numbers:

```
⚒ Audit the usage parsing code  1m24s · 12.4k tok · 354 tok/s ▄▅▆▇▇▆█
✓ Verify the rate-limit fix     3m2s · 48.1k tok
✗ security review               41s · 2k tok
```

Install it in Claude Code 2.1.326 or later:

```
/plugin marketplace add briansmith80/claude-code-status-bar
/plugin install status-bar-agent-rows@claude-code-status-bar
```

<details>
<summary>How the subagent rows work</summary>

<br>

- **Status at a glance**: `⚒` running (yellow), `✓` done (green), `✗` failed (red), `◌` queued (dim), using your `colour_theme` and honouring `NO_COLOR`.
- **Elapsed time** per agent, ticking with each panel refresh (roughly every 5 seconds).
- **Token cost and burn rate**: Claude Code samples each agent's token count on every refresh; the mod turns those samples into a `tok/s` rate plus a small sparkline, so a runaway agent is visible before it finishes. Readings from before an agent's first request are left out, so its starting context does not count as burn.
- **Aligned and width-aware**: descriptions are padded into a column across rows, and each row is trimmed to the panel width (the sparkline is dropped first, then the rate, then the description is shortened).
- **Fail-safe**: on any error the mod leaves Claude Code's own row in place. Set `subagent_rows=false` in `statusline.conf` to keep the default rows (picked up within 5 seconds, no restart).
- **How it hooks in**: the mod (`mods/agent-rows/`) answers Claude Code's `AgentRow` render hook with the row's text. It runs inside Claude Code: no process is started per refresh, and it reads only `statusline.conf`.

**Why a mod:** Claude Code deprecated the `subagentStatusLine` setting in favour of mods and warns at startup while it is set. Re-running the installer on Claude Code 2.1.326+ removes the `subagentStatusLine` entry it wrote earlier (a custom entry is left alone). `statusline-subagent.js` still ships for older Claude Code versions, wired by hand:

```json
{
  "subagentStatusLine": {
    "type": "command",
    "command": "node ~/.claude/statusline-subagent.js"
  }
}
```

</details>

## Troubleshooting

- **The bar doesn't appear at all.** Check that `~/.claude/settings.json` has the `statusLine` entry (the installer skips this step if any `statusLine` entry already exists, including one from a different status line). Then wait for the next Claude Code response; the bar renders after responses, not on launch.
- **The bar disappeared after setting a low `refreshInterval`.** Claude Code aborts an in-flight statusLine run when the next one starts, and an aborted run blanks the bar. If the interval is below the script's runtime, every run is aborted and nothing ever renders. Measure with `--benchmark` (~285ms on Windows under MSYS bash, well under 100ms on macOS/Linux), then pick an interval comfortably above it: `2`+ on Windows, `1` elsewhere.
- **The bar just says `Starting...`** Normal. It means Claude Code hasn't sent model or context data yet, which happens at the start of every session.
- **A segment I enabled isn't showing.** Most segments auto-hide when their value is zero or their data is missing. Run `--dump-config` to confirm your override took effect, and `--dump-stdin` to see which fields your Claude Code version actually sends.
- **Usage segments are missing.** On Claude Code 2.1+ they should appear automatically from stdin. For the OAuth fallback, check credentials exist (see [Where the usage data comes from](#usage-limits--pacing)), then clear the caches: `rm -f ~/.claude/.statusline-usage-cache ~/.claude/.statusline-usage-backoff`. After repeated failures the script waits up to 30 minutes before retrying.
- **Usage shows `~` after the percentage.** The OAuth data is stale. Usually transient; if it persists, clear the two cache files above.
- **The activity line never appears.** It needs Node.js on `PATH`, `~/.claude/statusline-helper.js`, and a Claude Code version that sends `transcript_path` (`--dump-stdin` reports this as YES/NO). It also lags one refresh behind and hides when its cache is older than `activity_ttl_seconds` (default 120).
- **`--check-update` shows an old version right after a release.** GitHub's raw CDN caches for a few minutes. Try again shortly.
- **The dirty count is missing in one project.** That repo's own config has a `[filter]` or an `[include]` (even commented out), a git-lfs extension, a `core.worktree` that points to another folder or a value that starts like a network address (`//`, `\\` or `%(prefix)`), so the bar doesn't read its files (see [Security](#security) for why, and how to get the count back). Edits inside a submodule don't count either; a submodule on another commit does.
- **The branch or dirty count lags a few seconds.** Expected: git results are cached per folder for `git_cache_seconds` (default 5) and refreshed in the background. Set `git_cache_seconds=0` to run git on every render.
- **Windows: lots of stuck `git.exe`, `curl.exe` or `node.exe` processes (versions before 2.25.0).** Claude Code cancels a slow render by killing its whole process tree, and on Windows that could strand a child it had just started, suspended forever. 2.25.0 keeps that work outside the render. To clear leftovers once, in PowerShell: `Get-Process git,curl,node -ErrorAction SilentlyContinue | Where-Object { $t = @($_.Threads); $t.Count -gt 0 -and -not ($t | Where-Object { $_.ThreadState -ne 'Wait' -or $_.WaitReason -ne 'Suspended' }) } | Stop-Process -Force` (it only matches processes whose every thread is suspended).

## Security

Points that matter for a tool that runs on every response and can read your OAuth token:

- **Nothing is downloaded or executed on the render path.** This is a copied local script (plus an optional local helper), not an `npx`/`npm exec` that resolves a moving version on every keystroke. The only network calls are the update check, the usage API, the opt-in Claude status check, and the opt-in self-update (`--update` or `auto_update`), which verifies every file against the release's checksums before swapping it in. Each runs in a detached background job, at most once per 30 seconds across all sessions when it keeps failing, and never on the critical path.
- **The bar guards against a project's own git settings.** A repo's config can name commands for git to run, and a repo can arrive in a zip or inside a clone. The bar runs git read-only, never fetches, skips bare repos hidden in a subfolder (git 2.38+) and doesn't look inside submodules. When the repo's own config sets up a `[filter]`, an `[include]` or a git-lfs extension, the bar doesn't open the project's files at all: branch, ahead/behind and stashes still show, the dirty count doesn't. Filters in your own `~/.gitconfig` (a normal git-lfs install) are your choice and keep working. If you use a tool that writes its filter into the repo (git-crypt, nbstripout, `git lfs install --local`), move that `[filter]` section to `~/.gitconfig` to get the count back.
- **Files outside the project are not read.** A `.git` folder that came with a project can point git at other folders, and your own filters (git-lfs) would then copy what is there. The bar checks that the files belong to the folder the `.git` is in, and that no name in git's file list leaves it. A folder link (junction) somebody made inside the project is followed, as git does on Windows.
- **What a prepared project can still do:** make git look at a network address it names (`//server/share`). On Windows that can offer your login name and a scrambled form of your password to that server. git opens a repo before the bar checks it, and the bar's check of the settings knows the usual ways to write such an address, not every way. The repo can be a `.git` folder that came with the project. It can also be ordinary files in a subfolder of a plain `git clone`, when Claude Code is opened in that subfolder or below it, so a clone is no protection against this. Git itself does the same in those folders. Don't open a project from somebody you don't trust. No setting of the bar turns this off.
- All cache and temp files are created with `umask 077` (owner-readable only).
- The OAuth token is passed to curl via `--config -` on stdin, so it never appears in the process list. The wget fallback writes the bearer header to a `0600` temp file passed via `--config` (never on argv, where `ps aux` could read it) and runs with `--max-redirect=0` to prevent token leakage on redirects; curl is still strongly preferred.
- The self-updater (`--update` and the opt-in `auto_update`) **and the installers** (`install.sh` / `install.ps1`, which double as the update path) check the script, its helpers and the config template against a per-release `SHA256SUMS` before installing them. A mismatch in the script or a helper stops the install with nothing changed; a template that doesn't match is skipped. The list comes from the same place as the files, so it catches a broken or half-finished download, not a taken-over GitHub account. When the list can't be fetched the files are installed unchecked, and the installer says so. The update source can only be set by a real environment variable, never by `statusline.conf`.
- Branch names, paths, worktree names, the model and vim-mode labels, and all transcript-derived text are stripped of ANSI escapes and control characters before being printed. Both status-bar lines are printed with `printf '%s'` (never `%b`), so escape *text* embedded in an untrusted field (for example a maliciously named directory) is shown literally and can never decode into a live terminal control sequence.
- `~/.claude/statusline.conf` is sourced as bash; it has the same trust level as your `.bashrc`. The helper stores activity summaries, not transcript content (tool names, file basenames, and short snippets, 30-50 chars at most).

## More

<details>
<summary>How it works</summary>

<br>

Claude Code pipes a JSON payload to the script on every refresh. The script parses it with bash regex (no jq), builds the segments, and prints one to three lines per your [layout](#layouts-13-lines). Everything slow happens in detached background jobs that write caches; the bar only ever reads caches, so it never waits on the network, on transcript parsing, or (after the first render in a folder) on git.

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

Files at `~/.claude/` after install:

| File | Purpose | Overwritten on update? |
|------|---------|----------------------|
| `statusline-command.sh` | The script Claude Code runs | Yes |
| `statusline-helper.js` | Node.js transcript parser (optional) | Yes |
| `statusline-subagent.js` | Node.js subagent panel renderer for Claude Code before 2.1.326 (the [mod](#subagent-status-line) replaces it) | Yes |
| `.statusline-version` | Installed version | Yes |
| `statusline.conf` | Your config overrides | **Never** |
| `.statusline-update-cache` | Update check cache | Cleared on update |
| `.statusline-promo-cache` | The usage promotion last seen in `~/.claude.json` (dates and label only) | Auto-refreshes |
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

</details>

<details>
<summary>Repository layout</summary>

<br>

```
claude-code-status-bar/
├── README.md
├── CHANGELOG.md                  # release history
├── LICENSE                       # MIT
├── VERSION                       # single source of truth for the version
├── install.sh                    # one-line installer / updater (macOS, Linux, Git Bash)
├── install.ps1                   # one-line installer / updater (Windows PowerShell)
├── statusline-command.sh         # the status bar (pure bash, installed to ~/.claude/)
├── statusline-helper.js          # optional Node.js transcript parser (live activity line)
├── statusline-subagent.js        # subagent panel renderer for Claude Code before 2.1.326
├── mods/agent-rows/              # the subagent panel rows as a Claude Code mod (status-bar-agent-rows)
├── mods/moving-bars/             # the moving context and usage bars as a Claude Code mod (status-bar-moving-bars)
├── docs/
│   ├── assets/                   # README images + generators (hero, animated demo, per-theme previews under themes/)
│   └── enhancement-backlog.md    # backlog, parked ideas, competitive landscape, principles
├── commands/
│   ├── setup.md                  # /claude-code-status-bar:setup
│   └── configure.md              # /claude-code-status-bar:configure
├── .claude-plugin/
│   ├── plugin.json               # plugin manifest
│   └── marketplace.json          # marketplace catalog for /plugin marketplace add
├── .github/workflows/
│   ├── shellcheck.yml            # lint (pushes to main, PRs)
│   └── tests.yml                 # BATS suite on Linux, macOS, Windows (MSYS2)
├── tests/                        # 341 BATS tests across 27 files
└── CLAUDE.md                     # project guide for working on this repo with Claude Code
```

</details>

<details>
<summary>Running the tests</summary>

<br>

A BATS suite under [`tests/`](tests/) covers schema parsing, segments, all eight themes (truecolour, 256-colour fallback, and `NO_COLOR`), config overrides, context window formatting and compaction awareness, the live activity helper, the colourful activity line, the git segments, the styling options, the PR link, the self-update and `auto_update` paths, and the subagent panel renderer. Each test runs in a sandboxed `HOME`, so your real config and credentials are never touched. CI runs the suite on Linux, macOS, and Windows (MSYS2), plus ShellCheck.

```bash
brew install bats-core            # macOS
sudo apt-get install -y bats      # Debian / Ubuntu
# Windows (Git Bash / MSYS2): no pacman package; clone bats-core
git clone --depth 1 https://github.com/bats-core/bats-core.git ~/bats-core

bats tests/                       # macOS / Linux
~/bats-core/bin/bats tests/       # Windows
```

See [`tests/README.md`](tests/README.md) for layout details.

</details>

## Changelog

Full release history lives in [CHANGELOG.md](CHANGELOG.md). Recent highlights:

- **2.31.1**: the context bar counts right again. Since Claude Code 2.1.336 it could say `27% of 1M` where it was 27% of 400k, with the compact line in the wrong place and, for many, no warning before a compact.
- **2.31.0**: while Claude runs a usage promotion, the bar shows it with the time left, for example `2x usage (9d4h)`, and hides it when it ends. With your own `line1`/`line2`/`line3`, add the `usage_promo` token (#81, thanks @ArtMin96).
- **2.30.1**: the bar no longer keeps a processor core busy in a project with many changed files (worst on macOS), a slow git no longer piles up background jobs, and each render and activity update does less work (#77, thanks @ArtMin96).
- **2.30.0**: security update. The git settings that come with a project can't start a program through the bar or have it read files outside the project, as far as we know (see [Security](#security) for what is left). Repos with their own `[filter]` or `[include]` section no longer show the dirty count. The Windows installer keeps accented letters in `settings.json`, and both installers make a backup before they change it.
- **2.29.1**: the folder shows as `~/proj` on macOS bash 3.2 (was `\~/proj`), and the cost rounds to two places under comma-decimal locales such as fr_FR and de_DE (#75, thanks @ded703).
- **2.29.0**: the agent panel rows now ship as the `status-bar-agent-rows` mod (Claude Code 2.1.326 deprecated `subagentStatusLine`), the installers stop writing that setting, and a usage window whose reset time has passed no longer shows an old number.
- **2.28.0**: opt-in `session_file` keeps a small JSON file per session with the real context window size, the tokens in context and the auto-compact point, so another local tool (a terminal panel, say) can show each session's context use. Hooks are never told the window size; only the status line is. Off by default, and the bar looks the same either way.
- **2.27.1**: the usage fetch sends your Claude login token, not an MCP server's token stored next to it, and the bar, installers and `/configure` now honour `CLAUDE_CONFIG_DIR`.
- **2.27.0**: nothing runs inside the render any more: the first-render git probe is detached too (the render waits briefly for it), a cold start parses only the last 4 MB of a transcript, cache files are written through a temp file and rename, and all background jobs due in one render start with a single spawn.
- **2.26.0**: the running-tool timer on the activity line is now drawn by the bash script from a small slot the helper leaves (`--live`), so the Node helper runs only when the transcript changes, not once per refresh while a tool runs. Same look, far less load with many sessions open.
- **2.25.0**: Windows process-leak fix and a lighter bar with many sessions open. Git results are cached per folder (`git_cache_seconds=5`) and refreshed in the background, every background job runs outside the render's process tree (Claude Code's tree kill of a cancelled render could strand suspended `git.exe`/`curl.exe`/`node.exe` processes), and a failing fetch is retried once per 30 seconds instead of on every render.
- **2.24.0**: Model-scoped weekly limits — when your plan's per-model weekly cap (the "Fable"/"Opus" row on claude.ai) is running higher than the all-models one, the weekly bar swaps to it: `wk:Fable (3d17h) ███░░ 36%`. On by default, fail-silent, `usage_scoped=false` to disable.
- **2.23.0–2.23.2**: Opt-in Claude API status badge (degraded-only early warning fed by status.claude.com), plus a fix for doubled backslashes in Windows paths.
- **2.22.0 / 2.22.1**: Burn-rate forecast — a `▲time-to-limit` warning when you're on track to hit a limit before it resets — plus a guided `/configure` wizard, and a fix so stale todos no longer linger on the activity line.
- **2.21.0**: Performance — the live-activity helper now runs only when the line can actually change instead of on every render, so idle sessions stop re-spawning Node; every visual effect (spinner, flash, heat, fade) is unchanged.
- **2.20.0–2.20.2**: Security & performance hardening — checksum-verified (`SHA256SUMS`) self-update *and* installers, a line-1 control-sequence-injection fix, restored never-block guarantees, and opt-in `git_untracked` / `git_timeout` knobs for large or network-mounted repos.
- **2.19.0**: Customizable multi-line layout — `layout` presets plus `line1`/`line2`/`line3` token overrides (up to three lines), and a refreshed `icon_set=modern`.
- **2.18.0**: Better defaults out of the box: gradient bars on, a responsive `dir_style=auto` that collapses a long path before any segment is dropped, and a commented `statusline.conf` the installers create.
- **2.14.0**: The named themes redesigned in 24-bit truecolour (with a 256-colour fallback) and spread across a saturation/temperature ladder so no two read alike.

## License

MIT, see [LICENSE](LICENSE).
