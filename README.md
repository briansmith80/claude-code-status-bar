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

Claude Code warns you about your rate limit and your full context window only once it's already too late to act gracefully. This project keeps those numbers in sight, plus your git state, session cost, and what Claude is doing right now. [Install it](#install) with one line.

**The moving bars**, above the message box. They fill while Claude works and pulse when it is time to look. Click one for a side panel with your usage, your agents and all settings:

<div align="center">

<img src="docs/assets/moving-bars-demo.svg" alt="The moving bars in a terminal. Above the message box: the model and its effort, three bars for context, 5-hour limit and weekly limit, and a line of what Claude is doing. Under the message box: the folder, the branch and what the chat used. The bars fill while Claude works and turn red when one runs ahead." width="880">

</div>

**The status bar**, under it, in any terminal:

<div align="center">

<img src="docs/assets/hero-demo.svg?v=2" alt="Animated demo: line 1's context bar fills green to red as a session progresses and the auto-compact warning fires while usage and cost climb; line 2 shows live tools, a running subagent, and the todo bar filling 0/5 to 5/5" width="880">

</div>

<sub>**Line 1:** dir · branch · model · context fill · 5h + weekly quota · git state · duration · cost   •   **Line 2:** live tool · tool counts · subagent · todos</sub>

- **Quota**: 5-hour and weekly usage, each with a marker for an even pace and a warning when you are on track to hit the limit before it resets.
- **Context**: a colour-coded bar that warns *before* auto-compact, not after.
- **Live activity**: a second line of running tools, subagents, and todo progress.
- **Git and cost**: branch, changed lines, dirty files, ahead and behind, session time and cost.
- **Usage promotions**: when Claude runs one, such as 2x usage, a badge shows it with the time left, then goes away by itself.

Pure bash (3.2 and up, so stock macOS works), no jq, no compiled binaries, one-line install, eight colour themes. Works on macOS, Linux, and Windows (Git Bash). Every network call runs in the background, so the bar itself never blocks. Backed by 240+ automated tests on all three platforms (plus ShellCheck) in CI.

| | Where it shows |
|---|---|
| [Moving bars](#moving-bars) (Claude Code 2.1.358 or newer) | Terminal: moving in the fullscreen layout, still in the classic layout (for example inside tmux). Desktop app, Code tab: moving. VS Code panel: still bars. |
| Status bar | Any terminal, also the one inside VS Code |
| Neither | The desktop app's Chat and Cowork tabs, claude.ai. Phone apps show no bars. |

## Install

**macOS / Linux** (or Git Bash on Windows):

```bash
curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.sh | bash
```

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.ps1 | iex
```

**At the end it asks `Add the moving bars too?`** Press Enter for yes. Then start Claude Code again and type `/bars demo` to see them move. No question? Then [add them yourself](#moving-bars) with one line.

**The status bar appears after the next Claude Code response** (not immediately). It needs only `bash` and `curl`, both already required by Claude Code on every OS; `git` and `Node.js` are optional and just light up extra segments. Re-running either installer is always safe, and it's also how you update.

**If it helps you, please give it a ⭐.** Stars are how other people find it. **Pick a theme** (optional): set `colour_theme` in `~/.claude/statusline.conf` or run `/claude-code-status-bar:configure`, and preview all eight with `bash ~/.claude/statusline-command.sh --demo`. What the installer does, notes for Windows and a manual install: [docs/install.md](docs/install.md).

### Plugin install

If you prefer the Claude Code plugin system:

```
/plugin marketplace add briansmith80/claude-code-status-bar
/plugin install claude-code-status-bar
/claude-code-status-bar:setup
```

`/claude-code-status-bar:setup` installs from the plugin's own files and sets up `settings.json`. `/claude-code-status-bar:configure` is a guided editor for `statusline.conf`.

## Moving bars

Your context, 5-hour and weekly limits as bars that move, right above the message box. They are an add-on for Claude Code of their own. **Want everything?** Have the status bar too: then the terminal also shows the model, the folder, the git branch and pull requests, and can warn you when Claude has trouble. **Just the bars?** Install the add-on alone.

<div align="center">

<img src="docs/assets/moving-bars-panel.svg" alt="The side panel beside a chat in a terminal, one tab after the other. Usage: the context and both limits, what fills the context and what the chat cost. Agents: what each agent does, its model, context and cost. Settings: a look, a theme and a switch for each part." width="720">

</div>

- **They fill smoothly while Claude works**, and rest when nothing happens.
- **The upright line** is an even pace on the two limits, and the point where Claude Code compacts on the context.
- **They pulse when it is time to look**: over an even pace, or within 20k tokens of a compact. The words change to `▲` and what is left.
- **Point at a bar** for a small card: when the limit resets and whether it lasts at this speed. **Click a bar**, or type `/bars panel`, for a panel beside the chat with what fills your context, what the chat cost so far, your agents and the settings.
- **No file to edit.** `/bars settings` opens a tab with what most people change on its first page and the rest under **More settings**: a switch for each part, a theme, emojis, and three ready looks: **Usual**, **Simple** (the model and the bars) or **Full**.
- **One message when a limit reaches 90%**: when it runs out at this speed and when it resets.
- **A row for Claude's work**: what runs and how far it is, a mark for each step, how many files changed and commands ran, where the time went, and how long the chat stays warm before the next message costs more. **Your agents** are counted there too: point at them to see what each one does, or click for all about them. The agent list under the message box gets the same look, or switch it off.

The [installer](#install) offers it. To add it yourself, type this in Claude Code 2.1.358 or newer:

```
/plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
```

From a shell: `claude plugin install usage-bars --marketplace briansmith80/claude-code-status-bar`. In the desktop app `/plugin` does not run: click `+` next to the message box, then **Plugins**, **Add marketplace** with `briansmith80/claude-code-status-bar`, then **Add plugin**. An install from a terminal or a shell shows in the desktop app too.

Then type `/bars demo`. If nothing shows, start Claude Code again. `/bars still` stops the motion, `/bars off` hides the bars and `/bars on` shows them again. In the terminal's classic layout they hold still, and `/tui fullscreen` lets them move.

With the status bar you also pick one of three places for it all, listed under [Already use the status bar?](#already-use-the-status-bar). The bars use your `colour_theme`. Everything else is in [its own notes](mods/moving-bars/README.md).

### Already use the status bar?

Updating the status bar adds one thing: `✦ new: moving bars` for a week, at the end of the bar or on the row below it. `show_mod_hint=false` in `statusline.conf` hides it. The moving bars themselves are a separate install. They show your context and limits as bars that fill while Claude works, above the message box: see the pictures above.

1. Update the status bar first: `bash ~/.claude/statusline-command.sh --update`. Then check your Claude Code with `claude --version`. It has to be 2.1.358 or newer. If it is older, update Claude Code first.
2. In Claude Code, type:

   ```
   /plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
   ```

   If Claude Code says it can't find the add-on, type `/plugin marketplace update claude-code-status-bar` and try again.
3. If it asks `Add marketplace?`, answer `y`. It then shows the add-on and asks where to install it: the first choice, for all your projects, is the usual one. On that screen Claude Code warns that an add-on with code of its own may approve or rewrite what Claude's tools do, as it can't look inside. This one approves and rewrites nothing, and sends nothing: see [what it reads and changes](mods/moving-bars/README.md#what-it-reads-and-changes).
4. When it says the plugin is active, type `/bars demo`: the bars play made-up numbers for about 20 seconds. If nothing shows, start Claude Code again.
5. Pick where it goes:

| Type | What you get |
|---|---|
| `/bars split` | The bars above the message box, the folder and the chat's numbers under it. This is what you start with |
| `/bars above` | Everything above the message box: the bars, the status bar's words, and what Claude is doing |
| `/bars under` | Your status bar where it always was, with its bars moving |

`/bars settings` opens a tab where you switch parts on and off and pick a look and a theme. These are the status bar's own settings: what you pick there, and the place you pick above, goes into a few lines at the end of `statusline.conf`. A copy of the file is made first. More in [its notes on the settings](mods/moving-bars/README.md#settings).

While the bars are on, they also write the rows of Claude Code's agent list in their own look. `/bars off` gives the rows back to the `status-bar-agent-rows` add-on if you have it, and **Agent list in my colours** off in the Settings tab gives them back to Claude Code. To go back, type `/bars off`, or remove the add-on in `/plugin`. What you picked in its Settings tab stays in `statusline.conf`: press **Put my old settings back** there first.

## What the status bar shows

```
5hr (2h20m) ███│░░░░░░ 37%  wk (3d4h) ███████│░░ 72%
```

- **5hr** / **wk**: the rolling 5-hour and 7-day windows, each with the time remaining until reset.
- **`│` pacing marker**: where your usage *should* be for even consumption across the window. A bar past the marker means you are ahead of pace and may hit the limit early.
- **`▲` forecast**: when you're on track to hit a limit *before* it resets, the countdown turns into the time left until you hit it, such as `▲1h20m`. It stays quiet while you're under pace.
- **`wk:Fable`**: if your plan has a weekly cap for one model and it runs higher than the all-models one, the weekly bar swaps to it and names the model, as that limit binds first: `wk:Fable (3d17h) ███░░ 36%`.

The context bar marks the point where Claude Code will auto-compact with a `│` and shows `▲` within 20k tokens of it, on any window size. New to this? [How to see your Claude Code usage limits](https://briansmith80.github.io/claude-code-status-bar/usage-limits.html) covers the built-in ways too.

The second line shows what Claude is doing, with active work in colour and history in dim text:

```
⠙ Bash npm test 1m24s  │  → Edit SignupForm.tsx  [Edit 5 · Read 4 · Bash 2]  │  ⚒ research 12s  │  ██░░░ 2/5 Add tests
```

Running tools, the last finished one, tool counts, subagents and todo progress, parsed from Claude Code's transcript by an optional Node.js helper. Without Node.js that line stays off and everything else works. Every segment, its switch and what each mark means: [docs/configuration.md](docs/configuration.md).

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

The rest:

- [`statusline.conf.example`](statusline.conf.example): the full list, every option with its default.
- [The web configurator](https://briansmith80.github.io/claude-code-status-bar/#configure): pick in the browser with a live preview, then copy the file. With the moving bars, `/bars settings` does it inside Claude Code.
- `/claude-code-status-bar:configure`: a guided set-up inside Claude Code, if you installed the plugin.
- [docs/configuration.md](docs/configuration.md): layouts of one to three lines, icons, every segment, the activity line, usage labels, notes on single options and the command-line flags.

## Colour themes

Eight built-in themes: `default`, `dracula`, `tokyo-night`, `catppuccin`, `solarized`, `nord`, `matrix` and `mono`. This is `default`, a **real render** of the bar (the same output `--demo` prints):

<img src="docs/assets/themes/default-demo.svg" alt="default theme: cyan directory, magenta branch, orange Opus, green-to-red heat gradient bars" width="880">

Set `colour_theme` in `statusline.conf`. It takes effect on the next render. The other seven previews and the notes on truecolour: [docs/themes.md](docs/themes.md).

## Subagent status line

While subagents run, Claude Code shows an agent panel below the prompt. The `status-bar-agent-rows` add-on restyles those rows to match the status bar and adds live numbers:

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

With the [moving bars](#moving-bars) on, they write these rows in their own look: name, model, time, context and cost (no tok/s, no sparkline). `/bars off` gives the rows back to this add-on. Both add-ons can be installed together. How the rows work: [mods/agent-rows/README.md](mods/agent-rows/README.md).

## Updating

When a new version is available you'll see `↑ <version>` in the bar (e.g. `↑ 2.18.1`), clickable through to that release's notes. The check runs in the background every 6 hours. To update:

```bash
bash ~/.claude/statusline-command.sh --update
```

It swaps the new files in only once every download has succeeded, and never overwrites `statusline.conf` or your `settings.json` entries. `--check-update` shows current against latest, and re-running the [installer](#install) updates too. Set `auto_update=true` in `statusline.conf` to have new versions installed in the background (off by default). More in [docs/install.md](docs/install.md#updating).

With the [moving bars](#moving-bars) the notice stands at the right, on top of the bars. Click it, then **Update now**: that updates the status bar and the moving bars, and tells you to start Claude Code again. By hand the add-ons update through Claude Code, not through `--update`. From a shell: `claude plugin marketplace update claude-code-status-bar`, then `claude plugin update usage-bars` (or `status-bar-agent-rows`), and start Claude Code again.

## Uninstall

```bash
bash ~/.claude/statusline-command.sh --uninstall
```

It lists what will be deleted and asks for confirmation, prompts **separately** before removing `statusline.conf` (so you can keep your config for a reinstall), and reminds you to remove the `statusLine` block from `~/.claude/settings.json` yourself.

The add-ons are plugins of their own: remove `usage-bars` and `status-bar-agent-rows` in Claude Code with `/plugin`. If you used the moving bars' Settings tab, press **Put my old settings back** there first. Removing the files by hand: [docs/install.md](docs/install.md#manual-removal).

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

## Troubleshooting

- **The bar doesn't appear at all.** Check that `~/.claude/settings.json` has the `statusLine` entry (the installer leaves an existing one alone). Then wait for the next Claude Code response: the bar renders after responses, not on launch.
- **The bar disappeared after setting a low `refreshInterval`.** An interval below the script's runtime blanks the bar. Measure with `--benchmark`, then use `2` or more on Windows and `1` elsewhere.
- **The bar just says `Starting...`** Normal. It means Claude Code hasn't sent model or context data yet, which happens at the start of every session.
- **A segment I enabled isn't showing.** Most segments hide when their value is zero or their data is missing. `--dump-config` shows your resolved settings, and `--dump-stdin` shows which fields Claude Code sends.
- **Usage segments are missing.** On Claude Code 2.1+ they should appear automatically. If not, clear the caches: `rm -f ~/.claude/.statusline-usage-cache ~/.claude/.statusline-usage-backoff`.
- **The activity line never appears.** It needs Node.js on `PATH`, `~/.claude/statusline-helper.js`, and a Claude Code version that sends `transcript_path` (`--dump-stdin` reports this as YES/NO).
- **The dirty count is missing in one project.** That repo's own git config names a filter or an include, so the bar doesn't read its files. Why, and how to get the count back: [SECURITY.md](SECURITY.md#security-in-detail).
- **The moving bars don't move.** In the terminal's classic layout (the usual one inside tmux, or after `/tui classic`) they hold still, though `/bars demo` moves. `/tui fullscreen` switches to the layout where they move. They also hold still when your computer asks for less motion, and in the VS Code panel.
- **Claude Code can't find the add-on.** Type `/plugin marketplace update claude-code-status-bar` and try the install again. A marketplace you added earlier does not update by itself.

More answers: [docs/troubleshooting.md](docs/troubleshooting.md).

## Security

For a tool that runs on every response and can read your OAuth token:

- **Nothing is downloaded or run when the bar renders.** It is a local script, not an `npx` call. The few network calls (update check, usage API, opt-in status check and self-update) run in background jobs.
- **A project's own git settings are not trusted.** git runs read-only and never fetches, and the bar doesn't read the project's files when the repo's config names a filter or points outside the project.
- **Known limit:** a prepared project can still make git look at a network address it names, which on Windows can offer your login to that server. Don't open a project from somebody you don't trust.
- **Updates are checked** against the release's `SHA256SUMS` before any file is swapped in. That catches a broken download, not a taken-over GitHub account.
- **Your token is never put on a command line**, caches are readable only by you, and text from paths, branch names or transcripts can't turn into terminal control codes.
- **`statusline.conf` is sourced as bash**, so treat it like your `.bashrc` and only put your own settings in it.

All of it, and how to report a problem: [SECURITY.md](SECURITY.md). What is stored and sent: [PRIVACY.md](PRIVACY.md). The moving bars: [what they read and change](mods/moving-bars/README.md#what-it-reads-and-changes).

## More

- [docs/install.md](docs/install.md): what the installer does, Windows notes, manual install, updating, removing by hand
- [docs/configuration.md](docs/configuration.md): layouts, icons, segments, the activity line, usage labels, option notes, CLI flags
- [docs/themes.md](docs/themes.md): previews of all eight themes
- [docs/how-it-works.md](docs/how-it-works.md): how the bar renders, the files it keeps in `~/.claude/`, where the usage data comes from
- [docs/troubleshooting.md](docs/troubleshooting.md): every problem we know an answer to
- [mods/moving-bars/README.md](mods/moving-bars/README.md) and [mods/agent-rows/README.md](mods/agent-rows/README.md): the two add-ons
- [CONTRIBUTING.md](CONTRIBUTING.md) and [tests/README.md](tests/README.md): the project's layout, its design rules and how to run the tests

## Changelog

Full release history lives in [CHANGELOG.md](CHANGELOG.md). Recent highlights:

- **2.32.0**: the [moving bars](#moving-bars), an optional add-on: context and limits as bars that move above the message box, with a side panel, a settings tab and an update button. The end of the status bar is no longer cut at some window widths, and finished tools no longer show as running.
- **2.31.1**: the context bar counts right again. Since Claude Code 2.1.336 it could say `27% of 1M` where it was 27% of 400k, with the compact line in the wrong place and, for many, no warning before a compact.
- **2.31.0**: while Claude runs a usage promotion, the bar shows it with the time left, for example `2x usage (9d4h)`, and hides it when it ends. With your own `line1`/`line2`/`line3`, add the `usage_promo` token (#81, thanks @ArtMin96).

## License

MIT, see [LICENSE](LICENSE).
