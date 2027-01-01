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

Claude Code warns you about your limits and your full context window when it is too late to do much about it. This keeps them in sight, with your git state, your cost and what Claude is doing right now. [Install it](#install) with one line.

**The moving bars**, above the message box:

<div align="center">

<img src="docs/assets/moving-bars-demo.svg" alt="The moving bars in a terminal. Above the message box: the model and its effort, three bars for context, 5-hour limit and weekly limit, and a line of what Claude is doing. Under the message box: the folder, the branch and what the chat used. The bars fill while Claude works and turn red when one runs ahead." width="880">

</div>

**The status bar**, under it, in any terminal:

<div align="center">

<img src="docs/assets/hero-demo.svg?v=2" alt="Animated demo: line 1's context bar fills green to red as a session progresses and the auto-compact warning fires while usage and cost climb; line 2 shows live tools, a running subagent, and the todo bar filling 0/5 to 5/5" width="880">

</div>

## What you get

- **Your limits, before you hit them.** The 5-hour and weekly limit, a marker for an even pace, and `▲1h20m` when one runs out before it resets.
- **Your context, before it compacts.** A line marks the point where Claude Code compacts, with a warning 20k tokens ahead.
- **What Claude is doing.** The command that runs and for how long, the agents, the todos, and where the time went.
- **Warm or cold.** How long your next message stays cheap. [Keep warm](mods/moving-bars/README.md#keep-warm) can hold a chat there for hours while you are away.
- **Git and cost.** Branch, pull request, changed files, session time and cost.
- **Usage promotions.** A badge such as `2x usage`, with the time left.
- **Yours to shape.** Eight themes, one to three lines, and a switch for each part.

Plain bash, no jq, nothing to compile. macOS, Linux and Windows, with 240+ automated tests on all three. Network calls run in the background, so the bar never waits for one.

## Install

**macOS / Linux** (or Git Bash on Windows):

```bash
curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.sh | bash
```

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.ps1 | iex
```

At the end it asks `Add the moving bars too?` Press Enter for yes, start Claude Code again and type `/bars demo`. The status bar shows after Claude's next response. It needs only `bash` and `curl`. `git` and Node.js are optional and add more parts.

**If it helps you, please give it a ⭐.** Stars are how other people find it.

<details>
<summary><b>Other ways to install</b>: only the moving bars, the desktop app, or as a plugin</summary>

**Only the moving bars**, in Claude Code 2.1.358 or newer:

```
/plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
```

From a shell: `claude plugin install usage-bars --marketplace briansmith80/claude-code-status-bar`.

**In the desktop app** `/plugin` does not run. Click `+` next to the message box, then **Plugins**, **Add marketplace** with `briansmith80/claude-code-status-bar`, then **Add plugin**. An install from a terminal or a shell shows in the desktop app too.

**The status bar as a plugin:**

```
/plugin marketplace add briansmith80/claude-code-status-bar
/plugin install claude-code-status-bar
/claude-code-status-bar:setup
```

What the installer does, notes for Windows and a manual install: [docs/install.md](docs/install.md).

</details>

## Moving bars

An add-on with your limits and context as bars that fill while Claude works and pulse when it is time to look. Click one for a side panel:

<div align="center">

<img src="docs/assets/moving-bars-panel.svg" alt="The side panel beside a chat in a terminal, one tab after the other. Usage: the context and both limits, what fills the context and what the chat cost. Agents: what each agent does, its model, context and cost. Settings: a look, a theme and a switch for each part." width="720">

</div>

- **Point at a bar** for a small card: when the limit resets, and whether it lasts at this speed.
- **Click a bar** for what fills your context, what the chat cost, your agents and the settings.
- **A row for Claude's work**: a mark for each step, how many files changed and commands ran, and how long the chat stays warm.
- **Your agents**: what each one does, its model, context and cost.
- **No file to edit**: looks, themes, emojis and a switch for each part in `/bars settings`.
- **Keep warm**, off until you pick it: a chat you leave open stays warm for 2, 4 or 8 hours, so your next message doesn't read it all again at the full price. It uses a little of your limits. [How it works](mods/moving-bars/README.md#keep-warm).
- **One message at 90% of a limit**: when it runs out and when it resets.

| Type | What it does |
|---|---|
| `/bars demo` | Plays made-up numbers for about 20 seconds |
| `/bars settings` | Opens the settings |
| `/bars split` | Bars above the message box, folder and numbers under it. This is what you start with |
| `/bars above` | Everything above the message box |
| `/bars under` | Your status bar where it always was, with its bars moving |
| `/bars still`, `/bars off`, `/bars on` | No motion, hidden, back again |

They move in the terminal's fullscreen layout and in the desktop app's Code tab. They hold still in the classic layout (as in tmux) and in the VS Code panel. The places need the status bar too. Everything else: [the add-on's own page](mods/moving-bars/README.md).

### Already use the status bar?

The moving bars are a separate install. After an update the status bar says `✦ new: moving bars` for a week (`show_mod_hint=false` in `statusline.conf` hides it). To add them:

1. Update the status bar: `bash ~/.claude/statusline-command.sh --update`. Check that `claude --version` says 2.1.358 or newer.
2. In Claude Code, type:

   ```
   /plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
   ```

   If Claude Code says it can't find the add-on, type `/plugin marketplace update claude-code-status-bar` and try again.
3. Type `/bars demo`. If nothing shows, start Claude Code again.

<details>
<summary><b>What Claude Code asks, what changes, and how to go back</b></summary>

- If it asks `Add marketplace?`, answer `y`. It then asks where to install it: the first choice, for all your projects, is the usual one.
- On that screen Claude Code warns that an add-on with code of its own may approve or rewrite what Claude's tools do, as it can't look inside. This one approves and rewrites nothing: see [what it reads and changes](mods/moving-bars/README.md#what-it-reads-and-changes).
- What you pick in `/bars settings`, and the place you pick, goes into a few lines at the end of `statusline.conf`. A copy of the file is made first.
- While the bars are on, they also write the rows of Claude Code's agent list. **Agent list in my colours** off in the settings gives them back to Claude Code.
- To go back, type `/bars off`, or remove the add-on in `/plugin`. What you picked in its Settings tab stays in `statusline.conf`: press **Put my old settings back** there first.

</details>

## What the status bar shows

```
5hr (2h20m) ███│░░░░░░ 37%  wk (3d4h) ███████│░░ 72%
⠙ Bash npm test 1m24s  │  → Edit SignupForm.tsx  [Edit 5 · Read 4 · Bash 2]  │  ⚒ research 12s  │  ██░░░ 2/5 Add tests
```

- **5hr** / **wk**: your two limits, with the time left until each one resets.
- **`│`**: an even pace. Past it you use more than your share for now. On the context bar it is the point where Claude Code compacts.
- **`▲1h20m`**: at this speed the limit runs out in that time, before it resets.
- **`wk:Fable`**: your plan's weekly limit for one model, when that one runs out first.
- **The second line**: what runs, the last thing done, tool counts, agents and todos. It needs Node.js.

Every part and its switch: [docs/configuration.md](docs/configuration.md). New to this? [How to see your Claude Code usage limits](https://briansmith80.github.io/claude-code-status-bar/usage-limits.html).

## Configuration

Three ways, whichever you like:

- **[In the browser](https://briansmith80.github.io/claude-code-status-bar/#configure)**: pick with a live preview, then copy the file.
- **In Claude Code**: `/bars settings` with the moving bars, or `/claude-code-status-bar:configure` with the plugin.
- **In the file** `~/.claude/statusline.conf`. Updates never overwrite it:

```bash
colour_theme=default        # default | nord | dracula | solarized | tokyo-night | catppuccin | matrix | mono
bar_gradient=true           # true = theme ramp | false = flat | heat = fixed green→red
usage_label=countdown       # countdown (2h20m) | clock (2pm)
auto_update=false           # opt-in: install new versions in the background
```

Every option: [docs/configuration.md](docs/configuration.md) and [`statusline.conf.example`](statusline.conf.example).

## Colour themes

`default`, `dracula`, `tokyo-night`, `catppuccin`, `solarized`, `nord`, `matrix` and `mono`. This is `default`:

<img src="docs/assets/themes/default-demo.svg" alt="default theme: cyan directory, magenta branch, orange Opus, green-to-red heat gradient bars" width="880">

See them all in [docs/themes.md](docs/themes.md), or in your own terminal with `bash ~/.claude/statusline-command.sh --demo`.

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
| Automated tests on macOS, Linux and Windows | ✅ 240+ | ✅ | ⚠️ Linux | ⚠️ Linux |

<sub>From each project's public docs and test setup on 26 December 2026. "–" means we didn't find it there. They change quickly, so check their repos, and tell us if a cell is wrong.</sub>

## Updating

`↑ <version>` in the bar means there is a new one. With the moving bars, click it and then **Update now**: that updates both. When it says `ready, restart Claude Code`, the new version is installed and only needs that. Or from a shell:

```bash
bash ~/.claude/statusline-command.sh --update
```

<details>
<summary><b>Updating the add-ons by hand, and updates by themselves</b></summary>

- `--update` is for the status bar only. For the add-ons, from a shell: `claude plugin marketplace update claude-code-status-bar`, then `claude plugin update usage-bars` (or `status-bar-agent-rows`), and start Claude Code again.
- `auto_update=true` in `statusline.conf` installs new versions of the status bar in the background. It is off until you switch it on.
- The check runs every 6 hours. Your `statusline.conf` is never overwritten. More in [docs/install.md](docs/install.md#updating).

</details>

## Uninstall

```bash
bash ~/.claude/statusline-command.sh --uninstall
```

It asks first, and asks again before it removes your settings. Then take the `statusLine` block out of `~/.claude/settings.json`. Remove the add-ons with `/plugin`: in the moving bars' Settings tab, press **Put my old settings back** before that. By hand: [docs/install.md](docs/install.md#manual-removal).

## Subagent status line

Without the moving bars, a second small add-on gives Claude Code's agent list the look of the status bar, with live numbers:

```
⚒ Audit the usage parsing code  1m24s · 12.4k tok · 354 tok/s ▄▅▆▇▇▆█
✓ Verify the rate-limit fix     3m2s · 48.1k tok
```

<details>
<summary><b>Install it</b> (Claude Code 2.1.326 or newer)</summary>

```
/plugin marketplace add briansmith80/claude-code-status-bar
/plugin install status-bar-agent-rows@claude-code-status-bar
```

With the moving bars on, they write these rows in their own look, without tok/s. `/bars off` gives the rows back to this add-on. More: [mods/agent-rows/README.md](mods/agent-rows/README.md).

</details>

## Troubleshooting

<details>
<summary><b>The bar doesn't show, a part is missing, or the bars don't move</b></summary>

- **The bar doesn't appear at all.** Check that `~/.claude/settings.json` has the `statusLine` entry (the installer leaves an existing one alone). Then wait for the next Claude Code response: the bar renders after responses, not on launch.
- **The bar disappeared after setting a low `refreshInterval`.** An interval below the script's runtime blanks the bar. Measure with `--benchmark`, then use `2` or more on Windows and `1` elsewhere.
- **The bar just says `Starting...`** Normal. It means Claude Code hasn't sent model or context data yet, which happens at the start of every session.
- **A part I enabled isn't showing.** Most parts hide when their value is zero or their data is missing. `--dump-config` shows your resolved settings, and `--dump-stdin` shows which fields Claude Code sends.
- **The limits are missing.** On Claude Code 2.1+ they should appear automatically. If not, clear the caches: `rm -f ~/.claude/.statusline-usage-cache ~/.claude/.statusline-usage-backoff`.
- **The activity line never appears.** It needs Node.js on `PATH`, `~/.claude/statusline-helper.js`, and a Claude Code version that sends `transcript_path` (`--dump-stdin` reports this as YES/NO).
- **The dirty count is missing in one project.** That repo's own git config names a filter or an include, so the bar doesn't read its files. Why, and how to get the count back: [SECURITY.md](SECURITY.md#security-in-detail).
- **The moving bars don't move.** In the terminal's classic layout (the usual one inside tmux, or after `/tui classic`) they hold still, though `/bars demo` moves. `/tui fullscreen` switches to the layout where they move. They also hold still when your computer asks for less motion, and in the VS Code panel.
- **Claude Code can't find the add-on.** Type `/plugin marketplace update claude-code-status-bar` and try the install again. A marketplace you added earlier does not update by itself.

</details>

More answers: [docs/troubleshooting.md](docs/troubleshooting.md).

## Security

It is a local script: nothing is downloaded or run when the bar renders. Your login token is never put on a command line, and updates are checked against the release's checksums. One known limit: a prepared project can make git look at a network address, so don't open a project from somebody you don't trust.

<details>
<summary><b>The details</b></summary>

- **The few network calls** (update check, usage API, opt-in status check and self-update) run in background jobs. **Keep warm**, when you switch it on, has Claude Code ask Claude a hidden question about once an hour.
- **A project's own git settings are not trusted.** git runs read-only and never fetches, and the bar doesn't read the project's files when the repo's config names a filter or points outside the project.
- **The known limit:** on Windows, a network address that a prepared project names can be offered your login to that server.
- **The checksums** (`SHA256SUMS`) catch a broken download, not a taken-over GitHub account.
- **Caches are readable only by you**, and text from paths, branch names or transcripts can't turn into terminal control codes.
- **`statusline.conf` is sourced as bash**, so treat it like your `.bashrc` and only put your own settings in it.

</details>

All of it, and how to report a problem: [SECURITY.md](SECURITY.md). What is stored and sent: [PRIVACY.md](PRIVACY.md). The moving bars: [what they read and change](mods/moving-bars/README.md#what-it-reads-and-changes).

## Changelog

- **2.33.1**: the moving bars tell an open chat when a new version is installed and only needs a restart.
- **2.33.0**: **Keep warm** in the moving bars: a chat you leave open can stay warm for 2, 4 or 8 hours. Off until you pick it.
- **2.32.0**: the [moving bars](#moving-bars), with a side panel, a settings tab and an update button. The end of the status bar is no longer cut at some window widths.

All of it: [CHANGELOG.md](CHANGELOG.md).

<details>
<summary><b>Contributing and all the docs</b></summary>

- [CONTRIBUTING.md](CONTRIBUTING.md) and [tests/README.md](tests/README.md): the project's layout, its design rules and how to run the tests
- [docs/how-it-works.md](docs/how-it-works.md): how the bar renders, the files it keeps in `~/.claude/`, where the usage data comes from
- [docs/install.md](docs/install.md): what the installer does, Windows notes, manual install, updating, removing by hand
- [docs/configuration.md](docs/configuration.md): layouts, icons, parts, the activity line, usage labels, option notes, CLI flags
- [docs/themes.md](docs/themes.md): previews of all eight themes
- [docs/troubleshooting.md](docs/troubleshooting.md): every problem we know an answer to
- [mods/moving-bars/README.md](mods/moving-bars/README.md) and [mods/agent-rows/README.md](mods/agent-rows/README.md): the two add-ons

</details>

## License

MIT, see [LICENSE](LICENSE).
