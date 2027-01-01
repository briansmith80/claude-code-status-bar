# Changelog

All notable changes to this project will be documented in this file.

## [2.33.1] - 2027-01-01

The moving bars tell an open chat that a new version is ready. The status bar itself has not changed.

### Added

- The moving bars say when a new version is installed and only needs a restart: `↑ <version> ready, restart Claude Code`, at the right, on top of the bars. Before, a chat that was open during an update said nothing and went on with the old version. You will see it from the update after this one, as a chat that runs an older version does not know it yet.

## [2.33.0] - 2027-01-01

Keep warm: a new setting in the moving bars. The status bar itself has not changed.

### Added

- **Keep warm** in the moving bars' `Settings` tab (`bars_keep_warm`, off by default): `2`, `4` or `8` hours. Claude's servers keep a chat ready for about an hour. After that your next message has to read all of it again, which costs more. With this on, the add-on asks Claude a hidden one-word question about five minutes before the hour is over, and the chat stays warm. The row says until when (`● Warm 54m, kept till 18:10`).

  In a test with a chat of 84k tokens, the first message after the break wrote 57k tokens anew without it and 73 tokens with it.

  It uses a little of your limits, in each open chat. It pauses at 90% of a limit you have, and stops by itself when a question didn't help. What it costs and when it does nothing: [Keep warm](mods/moving-bars/README.md#keep-warm).

## [2.32.0] - 2027-01-01

Moving bars, an optional add-on for Claude Code. The status bar itself has fixes too: its end is no longer cut at some window widths, and tools that had finished no longer show as running.

### Added

- **Moving bars** (`usage-bars`), an optional add-on for Claude Code. Context, 5-hour limit and weekly limit as bars above the message box, which fill smoothly while Claude works and pulse when you go too fast or a compact is close. In the terminal and in the desktop app's Code tab, and as still bars in VS Code. It is a separate install:

  ```
  /plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
  ```

  From a shell: `claude plugin install usage-bars --marketplace briansmith80/claude-code-status-bar`. In the desktop app `/plugin` does not run: click `+` next to the message box, then **Plugins**, **Add marketplace** with `briansmith80/claude-code-status-bar`, then **Add plugin**.

  Then type `/bars demo`. If nothing shows, start Claude Code again.

  Point at a bar for a small card with more: when the limit resets, where an even pace would be and whether it lasts, or how much room is left before a compact. The card of one model's weekly limit says that it also counts in your weekly limit.

  Click a bar, or type `/bars panel`, for a panel beside the chat: all of that at once, what fills your context, what the chat cost so far, and a button to compact it, which asks first.

  The panel has a `Settings` tab, also with `/bars settings`: pick a look (**Usual**, **Simple** or **Full**), a theme, how limit times are written and the colours of the bars. **More settings** opens the rest: a switch for each part of the bars and the status bar, the folder, the icons, the run-out warning and updates. It writes a few lines of its own at the end of `statusline.conf` and makes a copy first. **Put my old settings back** takes those lines out again.

  The bars follow your `usage_label`, `usage_forecast` and `context_warn_threshold`, as the status bar does. The tab also has switches for Claude status, the worktree, the agent's name and the vim mode. Claude status stays off until you switch it on yourself.

  When a bar moves, a shine runs along that bar once, so you see which one went up. **Shine on change** in the `Settings` tab (`bars_shine=false`) switches it off.

  Once Claude is done, the row tells how long the chat stays warm (`◔ Warm 9m`), and when it is cold how much the next message has to read again (`❄ Cold: your next message re-reads 170k`). **Warm or cold** in the `Settings` tab (`bars_warm=false`) switches it off.

  **Emojis** in the same tab (`bars_emoji=true`) puts a small picture beside the row's words (`💭 Thinking`, `🔥 Warm 54m`, `📁 4 files changed`). Off as it comes, as not every terminal draws them well.

  At 90% of a limit you get one message in the corner: when it runs out at this speed and when it resets.

  If you have the status bar too, the bars that show above the message box are left out of it, so you don't see them twice. Its other words (model, effort, folder, branch, time, cost) stand beside and under the bars, and a row under them tells what Claude does: what runs and how far it is, going by how long the same command took last time (`npm test ▰▰▱▱▱ 12s of about 30s`), what keeps failing, a mark for each step (point at one to see which it was), and what came of them (`4 files changed · 27 commands · 1 failed`). Once Claude is done it tells where the time went (`✓ Done in 4m12s: tests 2m5s, thinking 1m40s, commands 27s`). The `2x usage` badge moves to the card of the two limits where there is room for it.

  When there is a new version, `↑ <version> update` stands at the right, on top of the bars. Click it for the panel, where **Update now** updates the status bar and the moving bars in one go. Both have the same version number from here on.

  You pick where it all goes, with `/bars above`, `/bars split` or `/bars under`, or with **Where** in the settings tab:

  - **Split**, which is what you start with: the bars above the message box, the folder and the chat's numbers under it, in the status bar's own row.
  - **Above**: everything above the message box.
  - **Under**: the status bar stays where it always was, and its bars move there. No card and no click in that place, as Claude Code gives an add-on plain text there. `/bars split` or `/bars above` brings the bars back above the message box.

  With the moving bars on, they also write the rows of Claude Code's agent list, under the message box, in their own look: the name, the model, how long it has run, how much is in its context and what it cost (`Count files slowly  Haiku  25s  75k ctx  $0.03`). These rows have no tok/s and no sparkline. The row above the message box counts them (`⚒ 2 agents`), and says when they are done until your next message. **Agent list** off in the settings tab (`bars_agent_list=false`) hides the list under the message box. Point there for a card with what each one is doing, or click for the panel's `Agents` tab (`/bars agents`), which also opens an agent's own chat. `/bars off` gives the rows back to the `status-bar-agent-rows` add-on if you have it, and **Agent list in my colours** off in the settings tab gives them back to Claude Code. Both add-ons can be installed together.

  `/bars off` hides the bars in every open chat, within a minute, and `/bars on` brings them back. Claude Code's own `[-]` beside the bars only puts them out of sight.

- **A pointer to the moving bars** (`show_mod_hint`, on by default). People who have the status bar and not the add-on see `✦ new: moving bars` at the end of the bar or on the row below it, a link to the notes on how to try it. It is made to stay out of the way:

  - It shows for one week. The week starts with the first time it was really printed, and the pointer is gone for good after your first chat with the add-on.
  - It shows only on Claude Code 2.1.358 or newer, which can run the add-on.
  - It never costs you another part of the bar. It is the first part to go in a narrow window, before the update notice. It never shortens the folder path either: it stands beside the bar only where it fits there as the bar would have been without it.
  - Where it doesn't fit, it goes behind the activity line if that stays whole, or on a second row of its own while the bar has only one. It never makes a third.
  - In the `classic` and `three-line` layouts it stands at the end of line 1, in `stacked` at the end of line 2 (or of the other line, where that one would hold nothing else). With a `line1`, `line2` or `line3` of your own it shows only if you add the `mod_hint` token. On such a line that also holds `activity`, it shows only where the whole activity line fits beside it.
  - `show_mod_hint=false` switches it off.

- **The installers ask whether to add the moving bars too**, at their end, and add them on yes. They only ask on Claude Code 2.1.358 or newer, where a person can answer, and not when you have the add-on or set `show_mod_hint=false`. Otherwise they print the install line. `STATUSLINE_MOVING_BARS=yes` or `=no` answers beforehand. `/claude-code-status-bar:setup` and `/claude-code-status-bar:configure` ask the same, until you pick **Don't mention it again**.

- **Already use the status bar?** Updating the status bar adds one thing: `✦ new: moving bars` for a week, at the end of the bar or on the row below it. `show_mod_hint=false` in `statusline.conf` hides it. The moving bars themselves are a separate install. To try them, type the install line above in Claude Code. If Claude Code says it can't find the add-on, type `/plugin marketplace update claude-code-status-bar` and try again. Then type `/bars demo` and pick a place. To go back, type `/bars off`, or remove the add-on in `/plugin`. What you picked in its Settings tab stays in `statusline.conf`: press **Put my old settings back** there first.

### Fixed

- **At some window widths Claude Code cut the end of the bar with `…`.** Claude Code tells the bar the window's whole width, and its row is 4 cells narrower. The bar now counts with that. It does so in each of its lines, and a `max_width` of your own still counts as you wrote it.
- **With `use_groups=true` a line could run a few cells past the window's width**, as the brackets were not counted.
- **A line of your own that holds the activity next to other parts** printed the whole activity line, far past the window's width, when the other parts filled the row. The activity is now left out of that line there.
- **A `max_width` smaller than the row now makes the activity line narrower too.** It used to bound lines 1 to 3 only. A larger one never makes the activity line wider than the row.
- **On a line of your own with a part between `dir` and `branch`**, a part could be dropped two cells too early.
- **`/claude-code-status-bar:setup` could put an older version back.** It copies the plugin's own copy of the script, which is older than a status bar that was updated with `--update`. It now takes the newest copy, leaves a newer install alone, and names `--update` as the way to update.
- **The agent rows add-on (0.1.1) read `statusline.conf` from the wrong folder on a second profile** (`CLAUDE_CONFIG_DIR` set, the status bar installed in `~/.claude`), so `subagent_rows=false` did not reach it there. It now uses the status bar's own rule for that folder.
- **The activity line showed tools that had long finished as still running**, with a timer that kept counting (`Bash … 46m57s`), and counted too few finished ones. Claude Code now also writes copies of earlier messages into the transcript, and the activity helper took those for new work. It reads only the conversation itself now, and forgets what it had wrongly remembered. After an update it runs again at once, so an old line does not stay on screen.
- **An update that was cut off could leave the new version number on old files.** The number is now written last. When it can't be written the update says so, and the notice stays.
- **Two updates at the same time could get in each other's way.** `--update`, `auto_update` and `--uninstall` now wait their turn: the second one stops and says why.
- **Cleaning up after a broken update could delete files that are not ours.** It took anything in `~/.claude` with `.update.` in its name that was older than an hour. It now takes only its own files, by their exact names.
- **`shopt -s failglob` or `set -f` in `statusline.conf` could break the bar.** Both are switched off again after your file is read.
- **The installers could leave an old helper beside a new script** when one download failed. They now stop before anything is changed. They also no longer make a `statusline.conf` from an old template when the new one could not be fetched.
- **`install.sh` skipped the setup when `"statusLine"` stood anywhere in `settings.json`**, for example inside another setting. It now looks at the right place (with Node or Python).
- **The setup and configure commands used `~/.claude` in some steps** when `CLAUDE_CONFIG_DIR` points elsewhere.

### Changed

- **The README and the website show the moving bars first**, with a picture of the side panel.
- **The README is shorter.** The details moved to `docs/install.md`, `docs/configuration.md`, `docs/themes.md`, `docs/how-it-works.md` and `docs/troubleshooting.md`.

### Good to know

- The moving bars hold still in the terminal's classic layout (the usual one inside tmux, or after `/tui classic`). `/tui fullscreen` switches to the layout where they move. Nothing shows in the desktop app's Chat and Cowork tabs or on claude.ai, and phone apps show no bars.
- They need Claude Code 2.1.358 or newer. That is the version they were tried on by hand, in the terminal, the desktop app's Code tab and VS Code, on Windows.
- If you added this repository as a marketplace before, Claude Code may still hold an older list without the moving bars. `/plugin marketplace update claude-code-status-bar` fetches the new one.
- The add-ons update through Claude Code, not through `--update`. From a shell: `claude plugin marketplace update claude-code-status-bar`, then `claude plugin update usage-bars` (or `status-bar-agent-rows`), and start Claude Code again.
- With the moving bars on, the status bar asks Anthropic for the weekly limit of one model even when both usage bars are switched off, as the add-on has a bar of its own for it. `usage_scoped=false` stops that.
- A `padding` of your own in the `statusLine` setting makes Claude Code's row two cells narrower for each step. The bar can't see that setting: set `max_width` (the window's width, less 4, less twice the padding).
- `--uninstall` now takes the copy of your settings that the moving bars made (`statusline.conf.before-settings`) along with `statusline.conf`, or keeps both.
- One small new file in `~/.claude`, removed by `--uninstall`: `.statusline-mod-hint`, which holds when the pointer was first shown.

### Internal

- The suite now has 268 tests, down from 341 in 2.31.1: tests that drew the same bar again and again to check one word each are now one test with all of those checks. The update tests run on Windows too, and checks that old bash skipped now count.
- `scripts/test.sh` runs the tests four files at once and shows only what failed. `scripts/test.sh quick` leaves out the slow ones. CI uses it as well. A test program that stops with an error now counts as failed, also when its last lines look fine.
- The moving bars have 281 tests of their own and the agent rows 18, run with `claude plugin test mods/moving-bars` and `claude plugin test mods/agent-rows`.
- Each add-on folder carries its own copy of the licence.

## [2.31.1] - 2026-12-27

The context bar counts right again with current Claude Code.

### Fixed

- **The context bar showed the wrong size, and for many people never warned.** Since 2.1.336, Claude Code gives the context percentage against the auto-compact window. The bar still set it beside the model's whole window: `27% of 1M` where it was 27% of 400k. The `│` line then stood too far left or too far right, and with no size of your own set, the `▲` warning never came before a compact. Claude Code is moving most current 1M models to a window near 400k without any setting, so this can hit many people. The bar now works out the real size from the tokens, and the size, the line and the warning follow it.
- Once Claude has answered, a window size saved for one model no longer moves the line and the warning for another model (on Claude Code 2.1.336 or later).
- `compact_at` in the opt-in session file follows the same size.

### Good to know

- Before Claude's first answer the context bar can still say `0% of 1M`: there is nothing to work the size out from yet. In the first few percent the size is a best guess.

### Internal

- 8 new tests, so the suite now has 341.

## [2.31.0] - 2026-12-25

The bar shows when Claude runs a usage promotion, such as 2x usage. Thanks to @ArtMin96 (#81).

### Added

- **Usage promotion badge** (`show_usage_promo`, on by default). While Anthropic runs a usage promotion for your account, the bar shows it after the usage bars with the time left, for example `2x usage (9d4h)`. It starts and ends on time by itself, and the rest of the time nothing shows. Sessions without usage limits (API key, Bedrock) don't show it.
- It is a layout token too: `usage_promo`. **If you set your own `line1`/`line2`/`line3`, add it to the line where you want it.** The presets have it already, and so does the web configurator.

### Good to know

- The bar finds the promotion in Claude Code's own `~/.claude.json`, in the background and without any request. It keeps only the two dates and the label, in `~/.claude/.statusline-promo-cache`, which `--uninstall` removes.
- The entry in that file is not documented. If Claude Code renames it, the badge stops showing until the bar is updated. It also needs Claude Code to fetch its feature flags, which some privacy settings turn off.
- The label is Anthropic's own. How much extra you get is up to the terms of the promotion.

### Internal

- 12 new tests. The suite now has 333.

## [2.30.1] - 2026-12-25

Speed fixes, most of all for projects with many changed files. Thanks to @ArtMin96 (#77).

### Fixed

- **Many changed files could keep a processor core busy for a very long time.** Counting them got much slower with every extra file, worst on bash 3.2, the default on macOS: 30 changed files took 6.9 s there and now take 0.06 s. On bash 5, 500 files went from 3.2 s to 0.08 s.
- **A slow git no longer piles up background jobs.** A git refresh that took longer than a minute was joined by another one every minute. A job now notes its process ID, and no second one starts beside it while it runs. After 10 minutes a new one may start anyway, so a job that hangs can't block a folder for good.
- **`install.sh` no longer needs `cmp`.** On a small system without it, every install left an extra copy of `settings.json` and printed a "command not found" line.

### Changed

- The activity helper starts the Node.js program it last ran as, instead of the version manager's stand-in (mise, asdf, volta, nodenv) that works out the version each time. If that program is gone or fails, `node` from `PATH` runs as before. A copy inside a project's `node_modules` is never remembered. On Windows the bar still starts `node` from `PATH`.
- `autoCompactWindow` is read from `settings.json` only when that file has changed, not on every render.
- Two small new files in `~/.claude`, both removed by `--uninstall`: `.statusline-node-path` and `.statusline-compact-cache`.

### Internal

- The Mac tests run on `macos-26-intel`, because GitHub is short of Apple chip machines.
- 18 new tests. The suite now has 321.

## [2.30.0] - 2026-12-23

A security update. The bar no longer trusts the git settings that come with a project, and the Windows installer keeps accented letters in `settings.json`. A few kinds of repo stop showing the dirty count: see "Changed".

### Security

- **A project's own git settings can't start a program through the bar's git calls, in any way we know of.** git can be told by a repo's config to run a program when it reads files or fetches. The bar now runs git without fetching, ignores bare repos inside a clone (git 2.38+), doesn't look inside submodules, and doesn't read the project's files when the repo's own config sets up a filter, an include or a git-lfs extension.
- **A project that brings its own `.git` folder can't have the bar read or copy files from outside the project.** Such a folder (from a zip or a copied folder) could name files elsewhere on the PC, and your own git-lfs filter then made a copy of them, in a place the project chose. The bar now reads files only when they belong to the folder the `.git` is in, checks every name in git's file list, and keeps git-lfs copies in the repo's own `.git/lfs`.
- The bar doesn't read a project's files when a value in its git config starts like a network address, or when a project on this PC keeps its repo on a network share. This does not keep git away from such an address in every case, not in a plain `git clone` either: see "Security" in the README for what a prepared project can still do.
- `statusline.conf.example` is in `SHA256SUMS` and is checked before it is installed. The installers and `--update` say so when there was no list to check against.

### Changed

- In a repo whose own config has a `[filter]` or `[include]` section (git-crypt, nbstripout, `git lfs install --local`), the branch, ahead/behind and stashes show and the dirty count doesn't. Moving the `[filter]` section to `~/.gitconfig` brings it back. A normal git-lfs install is not affected.
- A `[filter]` or `[include]` line that is commented out counts too.
- The dirty count is also left out when the work tree is not the folder that holds `.git` (`core.worktree` set by hand; opened outside that work tree, the branch doesn't show either), or when the repo's own config has a value that starts with `//`, `\\` or `%(prefix)` (a remote's `url` is fine). Submodules and linked worktrees are not affected.
- The background check runs one more short git command per folder.
- Edits inside a submodule no longer count as dirty. A submodule on another commit still does.

### Fixed

- **`install.ps1` garbled accented letters in `settings.json` under Windows PowerShell 5.1**, which could stop a permission rule from matching. `install.sh` did the same on Windows when only Python was available. If you installed on Windows and have such letters in `settings.json`, check them once.
- **`install.sh` damaged a `settings.json` that is not UTF-8** (each accented letter became a "?" sign). It now leaves a file it can't read exactly as it is, says what to add by hand and finishes the install, where a comment or an extra comma in the file used to stop it half way.
- **An install that stopped at a bad download still recorded the new version.** The old script stayed, but the bar showed the new number and `--update` answered "already up to date". Both installers now record the version last. If an install ever stopped with a checksum or download error, run it again.
- Under PowerShell 7.5+, `install.ps1` no longer rewrites text that looks like a date.
- Both installers keep a copy (`settings.json.backup-<date>-<time>`) whenever they change `settings.json`.
- `PRIVACY.md` and `SECURITY.md` now say when current Claude Code versions use the usage API, and how to turn that off.

### Internal

- New tests in `tests/git_untrusted.bats` and `tests/install_settings.bats`. Each guard has a test that fails without it; some of them need Windows, Linux or a newer git and are skipped elsewhere. The suite now has 303 tests.

## [2.29.1] - 2026-12-11

Two rendering fixes for macOS and non-English locales. Thanks to @ded703 (#75).

### Fixed

- **The folder showed `\~/proj` instead of `~/proj` on macOS.** bash 3.2, the default `/bin/bash` on macOS, keeps the backslash of a literal `\~` in a substitution. The tilde now goes through a variable, which works the same on bash 3.2, 4 and 5.
- **The cost was unrounded or missing under comma-decimal locales** such as `fr_FR`, `fr_CH` and `de_DE`. bash's `printf` reads numbers with the locale's decimal mark, so it rejected `0.3072045`. The script now pins `LC_NUMERIC=C` (and moves any `LC_ALL` value into `LC_CTYPE`, which would otherwise override it), so the cost shows as `$0.31`. The `LC_NUMERIC=C` workaround in `settings.json` is no longer needed.

### Internal

- 3 new tests in `tests/segments.bats` (the locale tests skip where no comma-decimal locale is installed). Suite 259.

## [2.29.0] - 2026-12-05

The agent panel rows move to a Claude Code mod, and an expired usage window no longer shows an old number. Thanks to @ArtMin96 (#74).

### Added

- **`status-bar-agent-rows` mod.** Claude Code 2.1.326 deprecated the `subagentStatusLine` setting in favour of mods and warns at startup while it is set. The agent panel rows (status icon, elapsed time, tokens and a live tok/s rate per subagent) now ship as a mod in `mods/agent-rows`, listed in this repo's marketplace. Install it with `/plugin install status-bar-agent-rows@claude-code-status-bar`. It reads `subagent_rows` from `statusline.conf` like before. `statusline-subagent.js` stays for Claude Code older than 2.1.326.

### Changed

- **The installers no longer write `subagentStatusLine`.** On Claude Code 2.1.326+ they remove the entry they wrote earlier (only their own; a custom one is left alone), so the startup warning goes away.

### Fixed

- **An expired usage window is dropped.** A usage cache that outlived its window (failed fetches, a machine off for days, or a plan whose 5h limit was removed) showed the old number at the next session start, before Claude Code sends its own `rate_limits`. A window whose reset time has passed is now hidden.
- **Agent rows (in the mod):** zero readings before an agent's first request no longer count as burn (they inflated tok/s and flattened the sparkline), and a narrow row gives the description the whole width once the numbers are dropped.

### Internal

- New `tests/usage_expired.bats` (4) and mod tests in `mods/agent-rows/hooks/agent-rows.test.ts`. Suite 256.

## [2.28.0] - 2026-12-04

An opt-in session file so other local tools can see each session's real context window. Off by default; the bar itself is unchanged either way.

### Added

- **`session_file` (opt-in, default `false`).** Claude Code tells only the status line the real context window size (1M vs 200k or 400k); hooks never see it, so a terminal panel showing context use had no way to know it. With `session_file=true` the script keeps `~/.claude/.statusline-sessions/<session_id>.json` up to date as one line of JSON: `{"session_id":"…","context_window_size":1000000,"total_input_tokens":257000,"used_percentage":26,"compact_at":967000,"cwd":"C:\\laragon\\www\\loadout","at":<epoch seconds>}`. `total_input_tokens` is the tokens in context now (Claude Code 2.1.132+); `compact_at` is the token count where auto-compact fires, worked out exactly as for the context bar's `│` marker (`CLAUDE_CODE_AUTO_COMPACT_WINDOW`, then `autoCompactWindow` in settings.json, then the full window, minus 33,000) and `null` when `DISABLE_AUTO_COMPACT` or `DISABLE_COMPACT` is set. Any value Claude Code didn't send is `null`, never a guess, and Windows paths are JSON-escaped.
- The file is written only when a value changes (`at` is the time of that change), so an idle render reads the old file with a shell builtin and starts no program. A change writes a temp file and renames it over the old one, so a reader never sees half a file. It is written after the bar has printed, and any failure is ignored, so the output can't change. Files untouched for 7 days are swept by the existing background cache sweep, and `--uninstall` removes the folder. `--dump-config` lists the key.

### Internal

- The auto-compact point is now worked out by one helper (`calc_compact_tokens`) shared by the context bar and the session file; the bar's output is byte-identical.
- 9 new tests in `tests/session_file.bats` (off by default, the exact JSON written, the bar's output unchanged with it on, no rewrite when nothing changed, a Windows path as valid JSON, nulls for a missing `context_window`, `compact_at` under the env override, with compaction off and with the context bar hidden, no file without a `session_id`, `--uninstall`). Suite 252.

## [2.27.1] - 2026-12-01

Two bug fixes from community reports.

### Fixed

- **The usage fetch sends your Claude login token, not an MCP server's token.** Claude Code keeps OAuth tokens for MCP servers (`mcpOAuth`) in the same Keychain item and credentials file as its own login (`claudeAiOauth`), and they can come first. The script took the first `accessToken` it found, so once any MCP server was authorised it sent that (often long expired) token, got a 401 and stayed in backoff: the OAuth 5h/7d fallback and the model-scoped weekly swap stopped updating. The token is now read from the `claudeAiOauth` entry; files without one keep the old read. Thanks to @m1sk9 (#71).
- **`CLAUDE_CONFIG_DIR` is honoured.** The script always used `~/.claude`, while Claude Code and the `/setup` and `/configure` commands use `CLAUDE_CONFIG_DIR` when set, so settings saved by `/configure` never applied. The script and both installers now use `CLAUDE_CONFIG_DIR` when set, else `~/.claude` (#72, reported by @atarutin). If you point `CLAUDE_CONFIG_DIR` at a second profile but the bar is installed only in `~/.claude`, the script keeps using `~/.claude`, so that setup is unchanged.
- **The `/configure` preview shows your pending settings.** It wrote them to a randomly named temp file the script never looked for, so the preview always showed the defaults. It now writes `statusline.conf` into a temp folder passed as `CLAUDE_CONFIG_DIR`, and sets `COLUMNS` so segments are not cut.

### Internal

- New `tests/oauth_token.bats` (3) and `tests/config_dir.bats` (7). The test sandbox unsets `CLAUDE_CONFIG_DIR`. Suite 243.

## [2.27.0] - 2026-11-06

Closes the four performance items left over from the November audit: no program at all runs inside the render any more, a cold start on a long transcript is cheap, cache files can never be read half-written, and a busy render starts its background work with one spawn instead of several.

### Changed

- **The first render in a folder no longer runs git inside the render.** It was the last native program started in the render's process tree, so a cancelled render at the wrong instant could still strand one `git.exe` on Windows, and a cold probe slower than the refresh interval was cancelled and restarted every tick. The probe now runs detached under the folder's lock and the render waits up to two seconds for its result, so the branch still shows at once in the normal case; a slower probe (huge or network repo) finishes in the background and shows on the next render. A render that finds another render's probe already running waits for that result instead of starting a second git. `git_cache_seconds=0` keeps the old per-render git.
- **A cold start parses only the tail of the transcript.** The first helper run on a transcript with no parse cache (or one that grew by more than the cap since the last run) reads only the last 4 MB instead of the whole file; a 68 MB transcript used to take several seconds and 363 MB. The line only ever shows the last 30 tools, running items and the last five minutes, so nothing visible is lost; a todo list begun before the cut can show short until the next TodoWrite.
- **Background jobs due in the same render start with one spawn.** The git refresh, the activity helper and the update, usage and status fetches are queued during the render and started together, in parallel, by a single detached spawn just before the bar prints (git refresh and the helper are both due in about half of busy renders, each costing a fork pair on Windows).

### Fixed

- **The activity cache and the parsed-transcript cache are written through a temp file and a rename**, so a render can no longer read a half-written cache and drop line 2 for one refresh. If Windows refuses the rename (a reader holding the file open) the helper falls back to a direct write, so nothing is lost either way.

### Internal

- 3 new tests in `tests/git_cache.bats` (a slow cold probe does not block the render and shows next time; a cold render waits for another render's probe instead of starting git; git refresh and the helper due together both run) and 4 in `tests/activity.bats` (cold tail parse under the cap, a small transcript parsed whole, re-parse from the tail after growing past the cap, no temp leftovers). Suite 233. `STATUSLINE_GIT_COLD_WAIT_TICKS` and `STATUSLINE_COLD_PARSE_BYTES` are test-only env overrides.

## [2.26.0] - 2026-11-06

The activity helper no longer restarts every refresh while a tool or subagent is running. With many sessions open that was the largest remaining load after 2.25.0.

### Changed

- **Live elapsed timers are now rendered by the bash script, not the helper.** The helper used to write a fixed "12s" into the activity line and ask to be re-run one second later, so while anything was running every render of every session started Node (100 to 350 ms of CPU and about 100 MB each). The bash script now passes `--live`, the helper leaves a small slot (`{T<start>}` for a tool, `{A<start>}` for a subagent) and the script fills it from its own clock on every render: the timer, its heat colour and the "..." to "12s" switch all advance with no helper run. The helper now runs only when the transcript changes. The line looks the same; the only visible difference is that two tools both under 5 seconds each get their own "..." instead of one at the end. An older helper ignores the flag and ticks itself as before; an older script never passes it, so the helper's output is unchanged for it.
- Slot lookalikes in untrusted text (a command containing `{T123}`) are defused like the colour tokens.

### Fixed

- **The token segment no longer reads `0k out` all day.** Claude Code fills `total_output_tokens` from the most recent API response (the size of one reply, typically a few hundred tokens), and the segment rounded to whole thousands. Counts under 1k are now shown exactly and 1k to 9.9k with one decimal (`348k in 820 out`, `1.2k out`); the README says what the two numbers mean.

### Internal

- 6 new tests in `tests/activity.bats` (slot emitted, old output unchanged without the flag, the bash fill with "..." under 5 s, no re-spawn while a tool runs, heat colour from the computed elapsed, defused lookalike) and 1 in `tests/segments.bats` (token formatting). Suite 226.

## [2.25.0] - 2026-11-06

Fixes a Windows process leak that could fill a PC with stuck `git.exe`, `curl.exe` and `node.exe` processes, and makes the bar much lighter with many sessions open.

### Fixed

- **Windows: no more stuck suspended processes after a cancelled render.** Claude Code cancels an in-flight status line run whenever the next one starts, and on Windows it kills the whole process tree (`taskkill /T /F`). Git Bash starts a native program (git, curl, node) suspended and resumes it a moment later; a tree kill in between left the child suspended forever, holding memory with no parent. One PC collected 416 `git.exe` (~2.5 GB) in a day with eight sessions on a 3-second refresh, plus `curl.exe` from the Claude status fetch and `node.exe` from the activity helper (~83 MB each). Every background job now starts through a double fork in its own process group (`spawn_detached`), so neither the Windows tree kill nor the Linux/macOS process-group kill can reach it, and git normally runs only in the background (below). A repro harness that cancels renders exactly like Claude Code went from 3 stuck processes per 400 cancels to 0. Details and the full audit: `docs/performance-audit-2026-11.md`.
- **A failing background fetch is no longer retried on every render.** When the update check, the usage API or the Claude status page failed (offline, blocked), nothing was cached, so every render of every session started another `curl`. Each fetch now runs at most once per 30 seconds across all sessions (a small claim file, fork-free). In a 4-session test the Claude status fetch dropped from 22 `curl` runs a minute to 3.
- **The parsed-transcript cache no longer grows forever.** Files for transcripts untouched for 7 days are swept (one install had 269 files from five months).
- **A claim file stamped in the future can no longer pin a fetch or the helper.** After a clock step backwards (NTP correction, VM restore) a claim written just before the step was treated as fresh until the clock caught up, silently suppressing the update check, the status fetch and the activity helper. A future stamp now reads as expired (found in the pre-release audit).
- `--uninstall` now also removes `statusline.conf.example` and the `.statusline-autoupdate.lock` directory, and lists the cache and claim files it deletes.

### Added

- **Git result cache (`git_cache_seconds`, default 5).** Each folder's branch, dirty count and ahead/behind are cached in `~/.claude/.statusline-git-cache.<hash>` and shared by every session. A fresh result is used as is; an older one is still shown while a background job refreshes it (one per folder at a time). The render itself only runs git with no result at all: the first render in a folder, or after a git setting changes. A branch switch or new file can show up a few seconds late; `git_cache_seconds=0` runs git on every render as before. A warm render now starts no outside program at all (stdin is read with bash's `mapfile`; bash 3.2 keeps `cat`) instead of four.
- `--dump-config` now also lists `git_untracked` and `git_timeout` (they were missing).

### Changed

- The activity helper runs once per session at a time: while a run is in flight, a render neither starts another nor overwrites the cache with the old line.
- `NOW_EPOCH` comes from bash's `$EPOCHSECONDS` when available (bash 5, including Git Bash), saving a `date` process per render. Stock macOS bash 3.2 still uses `date`.
- `--uninstall` also removes the git caches and claim files.
- The git cache and claim files are stamped with the time they are written, not the render's start time, so on a loaded PC (where a render can take seconds) a fresh result no longer looks stale on the very next render with a refresh permanently in flight.
- An old result is shown however old it is (for one render, while a background refresh runs) instead of the render running git itself after 5 minutes idle. On a loaded PC a cold in-render probe could take over 3 seconds, be cancelled by the next tick before it wrote the cache, and repeat every tick; it also meant 16 `git.exe` at once when eight sessions woke in the same folder. The in-render probe now only happens with no result at all (first render in a folder, or after a git setting change) and takes the folder's lock. A git cache path that is a directory is left alone instead of collecting temp files.
- A background job releases only the claim it took (a token in the claim file), so a hung job that outlived its claim can't free a newer holder's lock, and jobs run with `set +e` so cleanup is always reached.

### Docs

- README: config note on the git cache, troubleshooting entries (git lag, and a PowerShell one-liner to clear leftover suspended processes from older versions), updated files table, "How it works" diagram and security note. `statusline.conf.example`, the `/configure` wizard appendix and the web configurator (Behaviour panel) document `git_cache_seconds`. New `docs/performance-audit-2026-11.md`.

### Internal

- New `tests/git_cache.bats` (18 tests: cache write and reuse, stale-while-refresh, a result hours old still shown, one refresh in flight, `git_cache_seconds=0`, settings-change invalidation, non-repo folders, `--dump-config`, fetch claim and its expiry, a future-stamped claim, the update-check throttle, a hash collision, a stale result shown while another render holds the lock, helper in flight, a stale helper lock, and `--uninstall`). Suite 219.
- `tests/test_helper.bash` pins a UTF-8 locale when the shell has none (Git Bash with `LANG` unset counted `…` as 3 bytes and failed the line-2 width test locally; CI runners were unaffected).
- Pre-release audit by four independent reviewers (bash correctness and races under bash 3.2 and 5, render performance, security of the new cache and claim files, docs and release consistency); the fixes above came from it.

## [2.24.0] - 2026-07-13

Makes the weekly bar honest for accounts with per-model weekly limits: it now shows whichever weekly limit will actually throttle you.

### Added

- **Model-scoped weekly limit swap (`usage_scoped`, on by default).** Some plans carry a per-model weekly cap alongside the all-models one — the "Fable" or "Opus" row on claude.ai's usage page. When that scoped cap is running **higher** than the all-models weekly (i.e. it binds first), the `wk` bar swaps to it and names the model: `wk:Fable (3d17h) ███░│░░ 36%`. The pacing marker, countdown label, and burn-rate forecast all compute on the swapped numbers, so the `▲time-to-limit` warning tracks the limit you'll actually hit. At or below the all-models level the plain `wk` bar stays; the segment keeps its name/slot so layouts and truncation are unaffected.
  - **Data source.** Claude Code (through 2.1.177) does not forward scoped limits on stdin; they only exist in the OAuth usage API's `limits[]` array. The existing background OAuth fetch (10-min cache, exponential backoff, fully detached, zero hot-path forks) now also runs on stdin-native Claude Code to read that entry. The stdin 5h/7d numbers are never overwritten — the cache is read solely for the `weekly_scoped` entry.
  - **Fail-silent everywhere.** No usable token (API-key sessions, `setup-token` CI tokens), a failed fetch, or a missing `limits[]` entry simply leaves the plain all-models bar — no prompt, no error, no render delay. A staleness ceiling (6× `usage_cache_seconds`, ≈1h default) keeps a dead cache from swapping the bar onto ancient numbers, and a `~` suffix marks a swapped value that's more than two refresh intervals old. The model name is `sanitize()`d and capped at 12 chars. Set `usage_scoped=false` for the plain all-models bar always (this also skips the background fetch when stdin covers the numbers).
  - **Fewer wasted forks.** A token-less machine now writes the same exponential backoff marker as a failed fetch, so it stops re-spawning a doomed fetch subshell on every render (at most one attempt per 30 min).

### Docs

- README: Highlights entry, usage-section explainer, updated "Where the usage data comes from" (the OAuth path is now fallback + scoped-limit source), Segments-table row, and the fail-silent note. `statusline.conf.example` and the `/configure` wizard document the new key. The web configurator gains a "Model-scoped weekly swap" toggle plus a "Scoped weekly %" sample slider so the swap previews live (`wk:` prefix follows the sample model).

### Internal

- New `tests/usage_scoped.bats` (11 tests: default-on registration, swap/no-swap policy including the equal case, `usage_scoped=false`, staleness ceiling, OAuth-fallback path, stdin numbers untouched, missing display_name, control-byte sanitization, no-cache no-op). `--demo` pins `usage_scoped=false` so theme previews stay deterministic regardless of the machine's real account state. Suite 201.

### Fixed

- **Windows paths no longer render with doubled backslashes** (e.g. `C:\\laragon\\www\\project` instead of `C:\laragon\www\project`). Claude Code feeds the status bar its data as JSON, which escapes every backslash in a Windows path as `\\`. The bar parses JSON with bash regex (no `jq`, by design) and was emitting the captured string verbatim, so the JSON `\\` separators showed through as literal doubled backslashes. The string extractor (`extract_from`) now decodes JSON string escapes (`\\`→`\`, `\/`→`/`, `\"`→`"`, plus `\n \t \r \b \f`) via a new single-pass, fork-free `json_unescape` helper. A fast-path returns the value untouched when it contains no backslash, so macOS/Linux paths and every other field pay nothing. The decode is a left-to-right scan (not a naive global replace) so adjacent escapes — consecutive separators and UNC `\\\\server` prefixes — decode correctly. macOS/Linux were never affected (forward-slash paths aren't escaped in JSON). 2 new tests in `tests/segments.bats`. Suite 190.

## [2.23.1] - 2026-06-24

### Fixed

- **Claude API status no longer shows a persistent false "critical outage" for a mitigated incident.** v2.23.0 polled `summary.json` and took the worst-of (page indicator, any open incident's `impact`) to catch incidents the page-wide indicator under-reports. In practice that over-reported: a long-lived `monitoring`-state incident (components already recovered, e.g. a multi-day model/feature suspension) kept the badge pinned to `● Claude: critical outage` even though every component was operational and requests worked. The segment now polls `status.json` and trusts the page's current overall `indicator` (which Statuspage derives from live component health), and deliberately does NOT escalate on open incidents. The badge now reflects whether Claude is degraded *right now*, the actionable early-warning, and a mitigated/monitoring incident correctly reads as healthy. The fetch is smaller too (~190 B vs ~5 KB). `tests/claude_status.bats` updated (the under-report fixture now asserts the incident is intentionally not surfaced); suite 188.

## [2.23.0] - 2026-06-24

Adds an opt-in early-warning for Claude API degradation, built on the same never-block background-fetch pattern as the update check, so it costs nothing on the render path.

### Added

- **Claude API status segment (`show_claude_status`, off by default).** A degraded-only badge fed by the public `status.claude.com` Atlassian Statuspage. It shows `● Claude: major outage` / `critical`, `▲ Claude: degraded`, or `◷ Claude: maintenance` **only when Claude is degraded**, and nothing when healthy (like the update notice). It polls `summary.json` in a fully-detached background subshell on a configurable interval (`claude_status_cache_seconds`, default 300s) and caches a single token, so the render only ever reads a tiny cache: zero forks on the hot path, never blocks. The tier floor `claude_status_min` (default `major`) keeps it quiet for everything but request-breaking outages; set `minor` to also surface minor degradation and maintenance windows. The badge links to the status page when `pr_link=true` (the shared hyperlink toggle).
  - **Catches the under-report case.** The page-wide indicator can read "All Systems Operational" while an incident is still in `monitoring` (its components have already recovered). Because we poll `summary.json`, the worst-of (page indicator, any active incident's `impact`) drives the badge, so a still-tracked major/critical incident is not missed.
  - **Fail-silent by design.** The background fetch writes the cache only for a well-formed body, so a network blip, a blocked host, or the status page itself being down never flashes a false "down": the last-good value (or silence) stands. A staleness ceiling (6x the poll interval, ~30 min) drops a phantom outage after a long sleep. It's an early warning, not ground truth: a status page is reactive and can lag a live incident.
  - **Hardened source (S2).** The endpoint is a fixed constant, not a config key, so a sourced `statusline.conf` cannot repoint the fetch; only an env var (`STATUSLINE_CLAUDE_STATUS_URL`, used by the tests) can. No auth header is ever sent to the public endpoint.

### Docs

- README "How it compares" gains an upstream-status-early-warning row (no surveyed statusline ships one); the Segments table, Configuration notes, and Uninstall list document the new segment. The web configurator (`docs/index.html`) gains an "Claude status" control group (enable + tier floor + poll interval) and a sample-state selector so the live preview can show the degraded badge.

### Internal

- New `tests/claude_status.bats` (16 tests: display policy, tier floor, glyph/colour, staleness ceiling, fail-silent guard, OSC 8 link, and the `summary.json` parser + under-report escalation via a `file://` fixture). `show_claude_status`/`claude_status_min`/`claude_status_cache_seconds` added to `--dump-config` and `statusline.conf.example`; `.statusline-claude-status-cache` added to `--uninstall`. Suite 187.

## [2.22.1] - 2026-06-21

### Fixed

- **Stale todos no longer linger forever on the activity line.** The todo segment (e.g. `░ 0/1`) had no age-out, so a single abandoned or never-completed todo — for example a `TaskCreate` task that never gets a matching completion — would show as a perpetual `░ 0/1`. Todos now age out after 5 minutes of no todo activity, exactly like the tool and agent segments: the helper stamps a "last todo activity" time (on `TodoWrite`/`TaskCreate`/`TaskUpdate`) and only renders the todo bar while that's recent. Counts and the bar reappear the moment real todo activity resumes. The change is backward-compatible (an old cache without the timestamp simply reads as "not recent" and the stale bar drops on the next render). 2 new tests in `tests/activity.bats`. Suite 171.

## [2.22.0] - 2026-06-21

The first release informed by a competitive review of the statusline landscape: it ships the most-requested missing feature (a burn-rate forecast), turns `/configure` into a guided wizard, and sharpens how the README positions the project.

### Added

- **Burn-rate forecast (`usage_forecast`, default on).** When your usage is on track to hit a limit *before* the window resets, the countdown label becomes a `▲time-to-limit` warning (e.g. `▲1h20m`), the more actionable number when you're burning hot. It only appears when you're running over an even pace (it reuses the same window maths as the pacing marker, so it's consistent with the `│` you already see), and reverts to the plain countdown otherwise. Pure-bash and fork-free. Set `usage_forecast=false` to always show the plain countdown.
- **Guided `/configure` wizard.** The `/claude-code-status-bar:configure` slash command is now a step-by-step wizard: it reads your current config, offers a live `--demo` theme preview, walks you through theme / layout / usage / segments / activity / bar-style choices with `AskUserQuestion` (each defaulting to "keep current"), previews the result, and writes only the diff to `statusline.conf`. Claude Code itself is the interactive layer, so there's no TUI to install. The full key reference is kept as an appendix.

### Docs

- README gains a **"How it compares"** table (vs claude-hud / ccstatusline / claude-powerline) leading with the differentiators that matter day to day: native Windows from one codebase, no required runtime (pure bash, Node optional), nothing run on the render hot path, pacing + burn-rate forecast, warns *before* auto-compact, checksum-verified self-update, and automated tests across three platforms. The Security section now states explicitly that nothing is downloaded or executed on the render path (no `npx` in the hot path), the supply-chain property reviewers increasingly look for.

### Internal

- 3 new forecast tests in `tests/cc21.bats`; `usage_forecast` added to `--dump-config` and `statusline.conf.example`. Suite 169.

## [2.21.0] - 2026-06-20

A performance release for the live-activity line. Every activity visual is unchanged: the spinner, the bold green completion flash, the elapsed-time heat colours, the brighten-then-settle, and the staleness fade all behave exactly as before.

### Performance

- **The Node activity helper now runs only when the activity line could actually change, instead of on every render.** Re-running the helper on an unchanged transcript cost about as much as a fresh parse (Node process startup dominates), so an idle session paid that cost on every refresh for nothing. The helper now publishes a "next change" hint, the earliest moment the line could change with no new transcript activity (a running tool's per-second elapsed tick, a completion-flash expiry, or an item ageing out of the recent window), and the bash side re-runs it only on a transcript change (detected fork-free with `-nt` against a marker touched only on spawn) or once that moment arrives. During active work it behaves exactly as before, so elapsed time and the flash still animate; the savings land in the idle stretches between turns. The displayed line is byte-identical, and an idle line stays lit exactly as before: its cache timestamp is refreshed with a fork-free write instead of a Node spawn, so the staleness fade and `activity_ttl_seconds` are unchanged. The spinner, `activity_pulse`, and `activity_scanner` were already animated bash-side and are unaffected.

### Internal

- The helper writes a `next` field into the activity-cache JSON (`{"activity":...,"next":<epoch>}`); a `.seen` marker beside the cache, touched only when the helper is spawned, drives the fork-free transcript-change check. Both are backward/forward compatible across a `--update` swap (a missing `next` simply falls back toward the previous spawn-every-render behaviour). 4 new BATS tests in `tests/activity.bats` (the `next` hint for time-sensitive vs idle state, the idle-skip, and the spawn-on-change). Suite 166.

## [2.20.2] - 2026-06-20

Opt-in git-segment controls for large / slow / network-mounted repositories. Both default to the current behaviour, so a normal render is unchanged.

### Performance

- **`git_untracked` (default `true`).** Setting it to `false` adds `--untracked-files=no` to the `git status` call, skipping the untracked-file scan, which is the only part of `git status` that scales with working-tree size. This noticeably speeds up the git segment on huge / monorepo / network-mounted checkouts. Trade-off: untracked files no longer count toward the dirty total (tracked modifications and staged changes still do).
- **`git_timeout` (default `0` = off).** Setting it to a positive number wraps the two git calls in a best-effort `timeout N` (or macOS `gtimeout`) so a hung NFS/SMB mount or a slow filesystem hook can't stall the render. Where no timeout command exists (e.g. stock macOS without coreutils) the raw call is used regardless.

A general git result cache was evaluated and **deliberately not added**: an unstaged working-tree edit does not change `.git/index`'s mtime (verified), so any cheap mtime/HEAD-based cache key would show a stale dirty count until the next `git add`. Correct invalidation would cost as much as just running `git status`, so the render stays authoritative by default.

### Internal

- 2 new BATS tests in `tests/git_states.bats` (untracked exclusion, timeout render). Suite 162.

## [2.20.1] - 2026-06-20

A follow-up security and correctness release. It closes a terminal control-sequence injection on the main status line, extends the v2.20.0 checksum verification to the installers (the documented update path), and removes the last "never block the render" violations. Found by a security + performance gap audit of v2.20.0.

### Security

- **Line 1 no longer decodes escape text from untrusted fields (high).** The main status line was printed with `printf "%b"`, which decodes backslash escapes (`\033`, `\e`, `\x1b`, ...) anywhere in the string, including in untrusted fields. So a directory or git-branch name carrying the printable text `\033]0;...\007` could inject a real OSC/ANSI control sequence (a window-title spoof, an arbitrary colour) on every render, slipping past `sanitize()` (which strips control *bytes*, not the 4-character text `\033`) and the OSC 8 allowlist. The script's own colours and hyperlinks now carry real ESC bytes set at their source, and line 1 is printed with `%s`, so untrusted escape *text* can never decode into a control sequence. Stdout is byte-identical for all legitimate input (line 2 already used this approach).
- **`model` and `vim.mode` are now sanitized (medium).** Every other displayed field passed through `sanitize()` to strip raw ANSI/control bytes; these two did not. They now do, closing the matching raw-ESC-byte vector and making line-1 field handling uniform.
- **The installers now verify `SHA256SUMS` before installing (high).** `install.sh` and `install.ps1` double as the documented update path, yet they downloaded the script + helpers and marked them executable with no integrity check, bypassing the v2.20.0 self-update verification (G1) through the front door. Both now stage downloads to a temp location, verify each against the release's `SHA256SUMS`, and only then move them into `~/.claude`. A mismatch aborts leaving the install untouched; a missing manifest or sha256 tool skips the check gracefully, exactly like `--update`.

### Performance

- **Background jobs no longer hold the render's stdout pipe open (P1).** The update check, the OAuth usage fetch, and the Node activity helper were spawned without detaching stdout, so Claude Code (which reads the status line until EOF) waited for their network/parse work to finish before drawing the bar, even though the visible text had already flushed. All three are now fully detached (`>/dev/null 2>&1 </dev/null &`), matching the auto-update spawn, which restores the never-block-the-render guarantee.
- **The default cost segment is now fork-free.** It used a `printf` subshell plus a nested `awk` subshell (3 forks per render) to format the cost and derive integer cents for the colour threshold. It now uses `printf -v` (a builtin) and pure-bash integer arithmetic via a shared `to_cents` helper, dropping to zero forks on the default render path. Formatting is byte-identical (the same applies to the opt-in `cost_rate` segment).

### Added

- `STATUSLINE_REPO_RAW` now also overrides the download source for `install.sh` (forks, CI, offline mirrors); the integrity check still verifies every download against that source's `SHA256SUMS`.

### Internal

- New `tests/security.bats` (control-sequence-injection regressions for line 1 plus the `model`/`vim.mode` sanitize holes) and a `to_cents` pure-bash helper shared by the cost and cost-rate segments. Suite 160.

## [2.20.0] - 2026-06-18

A security-hardening release for the self-updater — the path that downloads and runs bash, unattended when `auto_update=true` — plus a convenience flag for editing your config.

### Added

- **`--open-config` flag.** Opens `~/.claude/statusline.conf` in your editor, seeding it from the commented example template first if it doesn't exist yet, so there's always something to edit. Editor preference: `$STATUSLINE_EDITOR`, then VS Code (`code`), then `$VISUAL`/`$EDITOR`, then the platform's default opener (`open`/`xdg-open`/`cygstart`/`start`, with the Windows path translated for `cmd start`).

### Security

- **Self-update now verifies a `SHA256SUMS` manifest before installing (G1).** `perform_self_update` (shared by `--update` and the background `auto_update`) downloads the script + both helpers to staging files, then verifies each against a per-release `SHA256SUMS` fetched from the same source. A mismatch — or a truncated / tampered / man-in-the-middled download — aborts the update with nothing swapped in. Previously the only gate was "the download is non-empty," so unattended `auto_update` would execute whatever it received. If the manifest can't be fetched (an older fork) or no `sha256sum`/`shasum` tool is available, the check is skipped gracefully so those installs can still update — checksums harden the canonical path, they don't gate every environment. CI (`tests.yml` and `release.yml`) runs `sha256sum -c SHA256SUMS` so the committed manifest can never drift from the runtime files; regenerate it with `scripts/update-sha256sums.sh`.
- **`statusline.conf` can no longer repoint the update source (S2).** The conf is sourced as bash, so a malicious line could set `REPO_RAW`/`STATUSLINE_REPO_RAW` to an attacker's host *and* flip `auto_update=true`, turning a one-time file write into ongoing remote code execution on every render. The update source is now captured from the real environment **before** the conf loads and re-pinned **after** it, so only a genuine environment variable (a fork, CI, or `file://` for tests) can change it — never the config file.
- **The wget OAuth fallback no longer leaks the bearer token via `ps` (S1).** `http_get`'s wget path passed `--header="Authorization: Bearer …"` on argv, visible in `ps aux` to any local user. The secret header now goes through a `0600` temp wgetrc passed via `--config`; if that file can't be created, the authenticated fetch is skipped rather than leaking the token. (curl, the preferred path, already used `--config -`.)

### Internal

- New `sha256_of` / `have_sha256` helpers; a committed `SHA256SUMS` manifest with the `scripts/update-sha256sums.sh` generator; CI drift guards in `tests.yml` and `release.yml`. 4 new self-update BATS tests (matching-manifest install, tamper abort, no-manifest graceful skip, conf-cannot-repoint-the-updater) and 5 new `--open-config` tests; suite 155.

## [2.19.1] - 2026-06-16

### Fixed

- **Phantom "update available" notice showing an OLDER version.** The update-cache check fired whenever the cached remote version *differed* from the running version, not only when it was *newer*. So right after a release — while `raw.githubusercontent.com` still served the previous `VERSION` for a few minutes — a user already on the new version could see a stale `↑ <older>` downgrade notice until the next background check. The notice now uses a strict dotted-numeric `version_gt` comparison and fires only for a genuinely newer version (the `auto_update` trigger inherits the same guard, so it can never try to "update" to an older cached version). 2 new regression tests; suite 146.

## [2.19.0] - 2026-06-16

Put any segment on any of up to three lines, and refresh the icon set — both opt-in, with a byte-identical default.

### Added

- **Customizable multi-line layout** (`layout`, `line1`/`line2`/`line3`). Pick a preset — `classic` (the unchanged default), `three-line`, or `stacked` — or hand-assign individual segment tokens to each of up to three lines, in any order. The live activity line is now a placeable `activity` token, so it can sit on any line (or none). Full token vocabulary in `statusline.conf.example`. A token still obeys its `show_*` toggle; unknown tokens are ignored; a segment lives on the first line that lists it; an empty line is hidden (no blank row). **Quote any `lineN` value with spaces** (the conf is sourced as shell), e.g. `line2="dir branch lines_changed"`.
- **Refreshed icon set** (`icon_set=modern`). A more coherent set: directory ↱, branch ⑂, lines-changed ⇄, and a duration ⏱ that fills the previously-empty slot; model ◆ unchanged. `icon_set=classic` (the default) keeps today's exact icons, and `use_icons=false` still disables all icons.

### Changed

- The directory and branch segments are now separately addressable (`dir`, `branch`) but still render as the combined "path on <branch>" when adjacent (the default), so the out-of-the-box bar is byte-identical to v2.18.1.
- **Both installers now back-fill `statusLine.refreshInterval` on an existing block that lacks one** (default `60`; a value you already set is never touched). Previously the default was written only when the block was first created, so anyone who installed before v2.10.1 had no refresh timer — their countdown labels and live-activity line only updated on a new message. The config template (`statusline.conf.example`) also gained a "Refresh rate" note explaining that `refreshInterval` lives in `settings.json`, not the conf, since that's the file users open to configure the bar.

### Internal

- The single-line assembler became a per-line engine: dir auto-collapse, priority truncation, and group bracketing now run scoped to each line. The forking `calc_total_width` was replaced with inline, REPLY-convention width sums (a small fork reduction). 20 new BATS tests (`tests/layout.bats`, `tests/icons.bats`); suite 144.

## [2.18.1] - 2026-06-14

### Changed

- **`--update` and `auto_update` now also deliver the commented config.** When they install a new version they refresh `statusline.conf.example` and create `statusline.conf` from it **only if absent** (never overwriting an existing one) — best-effort, so a failed template fetch never affects the update. Previously only fresh installs and installer re-runs seeded the starter config; now users who only ever self-update get it too, with their tweaks always taking precedence (the template is all-commented, so it pins nothing). 1 new BATS test (suite 123).

## [2.18.0] - 2026-06-14

Better defaults out of the box (gradient bars, responsive layout), a commented config users can edit, a tidier model name, and the Nerd Font/Powerline experiment removed.

### Added

- **`dir_style` config** (`auto` default, `full`, or `basename`): `basename` shows just the last folder; `auto` is **responsive** — the full path when the line fits the terminal width, collapsing to the basename when it would overflow. The collapse happens *before* truncation drops any segments, so on a narrow terminal the path shrinks first and your model/usage/context survive longer. Handles both `/` and `\` separators. 4 new BATS tests.
- **A commented `statusline.conf.example`**, and the installers now create `~/.claude/statusline.conf` from it **on first install only** (never overwriting an existing one). Every line is commented and shows its default, so a fresh copy changes nothing — it just makes every option discoverable and editable in place. The `.example` is always refreshed so new options show up after an update.

### Changed

- **`bar_gradient` is now on by default** (`true`). Set `bar_gradient=false` for the classic flat single-colour bars. (`heat` forces a fixed green→yellow→orange→red ramp on any theme.) Measured with `--benchmark`: no perceptible cost vs flat (pure-bash integer lerp, no forks).
- **`dir_style` defaults to `auto`** and **`enable_truncation` defaults to `true`** — together they make narrow terminals graceful: the path collapses to its basename first, then low-priority segments drop only if it's still too tight, instead of the line wrapping. Both rely on `COLUMNS` (set by Claude Code 2.1.153+); set `dir_style=full` / `enable_truncation=false` to opt out.
- **The `default` theme's gradient is now a green→yellow→orange→red "heat" ramp**, so out of the box the bars read green→red by usage. Other themes keep their own gradient ramps.
- **The model name drops the redundant " context"**: `Opus 4.8 (1M context)` → `Opus 4.8 (1M)`. Saves ~8 chars; only touches that exact suffix.

### Removed

- **`nerd_font` and `powerline`** (added in v2.15.0) are removed — they required a patched Nerd Font in the terminal and added noise for little benefit. The scattered glyph overrides, the `printf -v` glyph block, the separator logic, the `--dump-config` entries, the tests, and all docs references are gone. Segment icons are back to plain Unicode (`use_icons`). Any `nerd_font`/`powerline` lines left in a `statusline.conf` are harmless no-ops.

## [2.17.0] - 2026-06-13

### Added

- **`bar_gradient=heat`**: a third value for `bar_gradient` that paints the progress bars with a fixed **green→yellow→orange→red** ramp regardless of the colour theme. `bar_gradient=true` still uses the theme's own green→accent ramp; `heat` is for keeping a theme's look (e.g. `matrix`'s all-green palette) while still getting classic usage-heat bars. Reuses the existing per-cell interpolation engine (so it's smooth and truecolour/256-aware) and stays a no-op under `mono`/`NO_COLOR`. New BATS test (suite 121).

## [2.16.1] - 2026-06-13

### Changed

- **`--demo` now fills the bars to ~92%** (context, plus the 5h/7d usage bars) instead of 65%, so the full progress-bar gradient is visible across the whole bar when previewing themes. Demo-only; no change to live rendering.

## [2.16.0] - 2026-06-13

### Changed

- **`bar_gradient` now renders a smooth per-cell gradient instead of four colour bands.** Each filled cell gets its own colour, linearly interpolated (in RGB) across the theme's four ramp stops, so a 10-wide bar shows ten distinct shades rather than the old `3 + 2 + …` banding. Truecolour per cell, with a nearest-256 fallback. Still theme-aware (e.g. `matrix` stays a smooth dark→bright green) and still a no-op under `mono`/`NO_COLOR`. The ramp hexes are stashed in `RAMP_HEX` by `apply_palette()` (and the `default` theme); interpolation is pure-bash integer math (no forks). Test tightened to assert a smooth spread.

## [2.15.1] - 2026-06-13

### Fixed

- **`--demo` (and the `STATUSLINE_THEME` env override) could be defeated by a config line.** The override was applied *after* `statusline.conf` was sourced, so a `STATUSLINE_THEME=...` line in the conf (an easy mistake — it looks like a config key) clobbered the per-theme value `--demo` passes, making every previewed theme render identically (and pinning the live bar to that theme). The env value is now captured *before* the conf is sourced and applied after, so it always wins and a `STATUSLINE_THEME` line in the conf is a harmless no-op (use `colour_theme` to set the theme in the conf). 2 new BATS tests (suite 120).

## [2.15.0] - 2026-06-13

Opt-in styling: gradient bars, a theme preview flag, and Nerd Font / Powerline glyphs (ideas adapted from kcchien/claude-code-statusline).

### Added

- **`bar_gradient` (opt-in, default false):** colour the progress bars along the active theme's green→accent gradient instead of one flat colour, reusing the existing per-theme `CLR_RAMP0-3` stops (and the truecolour engine). No-op under `mono`/`NO_COLOR`; the dim track and pacing marker are unchanged.
- **`--demo [theme]` flag:** preview a theme with a realistic canned payload without faking stdin or touching `statusline.conf`. `--demo tokyo-night` renders one; `--demo` / `--demo all` cycles all eight, labelled. Uses a new `STATUSLINE_THEME` env override (applied after the conf) to force the theme per render.
- **`nerd_font` and `powerline` (opt-in, default false):** `nerd_font` swaps the Unicode segment icons for Nerd Font glyphs (encoded as UTF-8 bytes via `printf -v`, so still Bash 3.2-safe and fork-free); `powerline` adds an arrow () separator between segments. Both need a patched Nerd Font installed and degrade to the Unicode/space defaults otherwise.
- **8 new BATS tests** (`tests/styling.bats`; suite 118): gradient on/off, `--demo` single/all, nerd-font on/off, powerline on/off.

All three are off by default, so existing output is unchanged. Not adopted from kcchien: its `jq` requirement, macOS-only `stat`, and 5s git cache (we're jq-free and already lean via porcelain-v2).

## [2.14.0] - 2026-06-13

Truecolour theme palettes, redesigned to be distinct.

### Changed

- **The six named themes were re-palette'd to official, distinct colours and rendered in 24-bit truecolour.** They're now spread across a deliberate saturation/temperature ladder so no two read alike: **dracula** neon, **default** bold primary, **tokyo-night** deep midnight blue + neon accents, **catppuccin** soft warm pastel, **solarized** earthy, **nord** muted cool steel, **matrix** monochrome green, **mono** greyscale. This fixes themes (notably nord vs catppuccin, and tokyo-night vs catppuccin) reading as near-identical, which happened because the old 256-colour codes quantized distinct palettes onto the same cells.
- **Truecolour with a 256-colour fallback.** `apply_theme()` now stores hex palettes and emits `38;2;r;g;b` when truecolour is available (detected via `$COLORTERM`, overridable with `STATUSLINE_TRUECOLOR=1`/`0`), falling back to the nearest xterm-256 colour so Terminal.app and older terminals still get sensible, distinct colours. `default` still tracks your terminal's own ANSI palette; `mono` is unchanged.
- README theme gallery regenerated with the new palettes and a "vibe" column; swatch generator updated. **3 new BATS tests** (truecolour/256/override paths; suite 110).

## [2.13.0] - 2026-06-13

A *Matrix* theme.

### Added

- **`matrix` colour theme**: a digital-rain phosphor-green palette (the eighth theme). It's monochrome by design, like a green CRT, so segments are separated by brightness rather than hue: bright `#00ff5f` directory, the palest "lead" green for the Opus accent and the pacing marker, chartreuse for warnings/cost, and a dim `#008700` for removals (no red). Respects `NO_COLOR`/mono like every theme. Added to `apply_theme()`, the swatch generator (new `docs/assets/themes/matrix.svg`), the README theme gallery, and the `setup`/`configure` commands. New BATS test in `tests/themes.bats`.

## [2.12.0] - 2026-06-13

Opt-in automatic updates.

### Added

- **`auto_update` config (opt-in, default `false`)**: when the background check flags a newer version, the bar installs it for you in a detached background process that never blocks rendering. It reuses the v2.11.0 atomic self-update (staged downloads swapped in only once all succeed; a failed or interrupted fetch changes nothing; `statusline.conf`/`settings.json` untouched) and serialises with a lock dir so parallel sessions don't all download at once. Stays off by default so the tool never replaces its own executable without you asking. The manual `--update` flag and the auto path now share one `perform_self_update` core.
- **4 new BATS tests** (`tests/update.bats`; suite now 106): `auto_update` default-off + `--dump-config`, install-on-pending, leave-alone-when-off, and no-op-when-current. A `STATUSLINE_AUTOUPDATE_SYNC` seam runs the otherwise-detached update inline so the tests are deterministic.

## [2.11.0] - 2026-06-13

One-command self-update, and an update notice that tells you the version and links the release notes.

### Added

- **`--update` flag**: `bash ~/.claude/statusline-command.sh --update` downloads the latest `statusline-command.sh` and both Node helpers, bumps `.statusline-version`, and clears the update cache. Each file is staged beside its target and only swapped in once **every** download succeeds, so a failed or interrupted fetch leaves the install untouched; `statusline-command.sh` moves first (it is the running file) so a Windows in-use rename can't leave a version mismatch. Never touches `statusline.conf` or `settings.json`. The download source is overridable with `STATUSLINE_REPO_RAW` (a fork, or a `file://` path for testing).
- **9 new BATS tests** (`tests/update.bats`; suite now 102): the `--update` happy path, no-op-when-current, config preservation, and the notice's version + OSC 8 hyperlink behaviour.

### Changed

- **The update notice now shows the new version and links to its release notes.** `↑ update available` became `↑ <version>` (e.g. `↑ 2.11.0`), wrapped in an OSC 8 hyperlink to that release's GitHub page so it click-opens the changelog (honours `pr_link`; falls back to plain text when the version string isn't clean or links are off). `--check-update` now points at `--update` instead of the install one-liner.

## [2.10.2] - 2026-06-13

Documented the `refreshInterval` the animated activity effects need.

### Changed

- **Docs: `activity_pulse` and `activity_scanner` now explain their `refreshInterval` dependency.** The spinner, the scanner sweep, and the pulse breath are all driven by the wall clock, so they only animate when the bar re-renders often. The README and the `/configure` command now recommend a low **odd** `refreshInterval` such as `3` when either effect is enabled, and call out that an even value like `2` can leave the pulse stuck (its breath toggles each whole second, so an even interval keeps sampling the same beat). No behaviour change; defaults remain `activity_pulse=false`, `activity_scanner=false`, `refreshInterval` written as `60`, which is why both effects ship off.

## [2.10.1] - 2026-06-13

Installers set a default `refreshInterval` so the new countdown label stays fresh.

### Changed

- **Both installers now write `"refreshInterval": 60` into the `statusLine` block** (`install.sh` and `install.ps1`). With the v2.10.0 countdown default, the label would otherwise only update when Claude Code re-rendered the bar (after each response); a 60-second timer keeps it current and keeps the live activity line's elapsed times moving. The value is written **only when the installer first creates the `statusLine` entry** (new install, or `statusLine` absent on update), so an existing `refreshInterval` is never overwritten. The Python no-node fallback preserves any existing value and defaults to 60. Tune or remove it in `settings.json`; keep it at `2`+ on Windows.

## [2.10.0] - 2026-06-13

The usage-bar label now counts down by default.

### Changed

- **`usage_label` now defaults to `countdown`** (was `clock`): the 5hr and weekly usage bars show the time remaining until reset (`5hr (2h20m)`, `wk (3d4h)`) out of the box, instead of the reset moment (`5hr (2pm)`, `wk (fri,3am)`). Set `usage_label=clock` in `statusline.conf` to keep the old reset-moment label. Because a countdown sits stale between renders, pairing it with a `refreshInterval` on the `statusLine` setting is recommended (see the README). BATS coverage updated: the default case now asserts countdown, and a new test covers the `usage_label=clock` opt-out.

## [2.9.0] - 2026-06-12

Clickable PR links, two opt-in activity effects, and tag-driven release automation.

### Added

- **Clickable PR segment** (`pr_link=true`, default on): the `PR #1234` segment now wraps in an OSC 8 hyperlink to `pr.url` from stdin, so it click-opens the pull request in terminals with hyperlink support (Claude Code converts OSC 8 into real links; unsupported terminals degrade to plain text). URLs pass a strict allowlist (https only, no characters that could escape the OSC payload); anything else renders the plain segment. The truncation width maths is OSC 8 aware.
- **`activity_pulse=false`** (opt-in): the running tool/agent label on line 2 breathes, alternating bold and faint each re-render. Intensity is cleared with SGR 22 at segment boundaries so it never bleeds.
- **`activity_scanner=false`** (opt-in): while something has been running long enough to earn a heat tier (30s+), a small 8-cell tracker with a theme-accent cell sweeps left-right-left at the end of line 2, one step per re-render. Both effects are pure bash-side, so there is no helper version skew, and both are no-ops under `NO_COLOR`/mono defaults.
- **Tag-driven release automation** (`.github/workflows/release.yml`): pushing a `v*` tag verifies that `VERSION`, `plugin.json`, and `CHANGELOG.md` agree, extracts the matching changelog section, and publishes the GitHub release. Retires the manual `gh release create` step and the drift class of release mistakes.
- **6 new BATS tests** (`tests/pr_link.bats` plus pulse/scanner/defaults coverage in `tests/activity_colour.bats`; suite now 93).

## [2.8.0] - 2026-06-12

4.5x faster on Windows: the script now renders in ~285ms there (down from ~1286ms), making `refreshInterval: 2` comfortable on Windows and keeping macOS/Linux well under 100ms.

### Added

- **`--benchmark [N]` CLI flag**: times N end-to-end runs (default 5) against a realistic canned payload (current directory as cwd, stdin rate limits, a tiny transcript) and reports min/avg/max. Requires GNU date `%N`; degrades with a clear message elsewhere.
- **`STATUSLINE_PROFILE=1`**: per-phase wall-clock breakdown (startup+config, stdin+fields, git, activity, usage, segments+render) to stderr on any run, for finding where time goes on a given machine.
- **6 new BATS tests** (`tests/git_states.bats`, suite now 87): the first direct coverage of the git segments — branch/dirty/ahead-behind from the porcelain parser, stash reflog counting, detached HEAD, no-upstream repos — plus `--help`/`--benchmark` checks.

### Changed

- **Fork-count overhaul** (the entire speedup; output is byte-identical across all documented stdin schemas):
  - Internal helpers return via a `REPLY` global instead of `$(fn)` command substitution — every substitution forks a subshell, which costs 15-25ms under MSYS process emulation, and ~50 of them ran per render.
  - **Git work consolidated**: one `rev-parse --git-dir --git-common-dir` plus one `status --porcelain=v2 --branch` now provide the branch name, ahead/behind, and dirty count (parsed in pure bash, entry count via line arithmetic so huge dirty trees stay cheap). The stash count reads the stash reflog (`logs/refs/stash` in the common dir, correct in linked worktrees) instead of forking `git stash list | wc -l`. Five git forks and six pipeline forks became two git forks.
  - **`sanitize()` and `visible_width()` are pure bash** (no sed/tr/printf pipelines).
  - **Stdin `resets_at` epochs stay epochs**: previously they were converted epoch→ISO with a date fork only for `iso_to_epoch` to convert them straight back with another. Pacing targets and countdown labels are now fork-free; clock/day labels cost one date fork instead of 3-6 (bash-native lowercasing of day/AM-PM vocab).
  - The stale activity-cache sweep (`find`) runs on ~1 in 37 refreshes instead of every run, and the `autoCompactWindow` settings probe reads the file without a `$(cat ...)` fork.
- **Windows `refreshInterval` guidance relaxed**: with ~285ms runs, `2` is comfortable on Windows (was "5 or higher"); `1` is fine on macOS/Linux.

## [2.7.0] - 2026-06-12

The activity line gets colour: active work pops in theme colours while history stays dim.

### Added

- **Colourful activity line** (`activity_colour=true`, default on): line 2 graduates from all-dim grey to per-segment theme colours. Running tools and agents render in the theme's warning colour behind a clock-driven spinner (`⠋⠙⠸⠴`, advances on every re-render; pair with a `refreshInterval` statusLine setting comfortably above the script's runtime, e.g. `1` on macOS/Linux, `5`+ on Windows where MSYS bash runs take 1-3s and a too-low interval makes Claude Code abort every run and blank the bar); elapsed times are heat-coloured (green under 30s, yellow under 2m, red beyond); failures are red; a just-finished tool flashes bright green with a `✓` for ~5 seconds; the todo bar's filled cells shade through a per-theme 4-step gradient (new `CLR_RAMP0`-`CLR_RAMP3` in every theme). When the cached data is older than `activity_fresh_seconds` (default 45) the colours drop back to all-dim, so stale data reads as stale. All seven themes, `NO_COLOR`, and mono degrade cleanly. Architecture: the helper emits zero-width plain-text tokens that survive both sanitize layers; bash maps them to theme constants after sanitization and prints line 2 with `%s`, so transcript-derived text is never `%b`-decoded.
- **12 new BATS tests** (`tests/activity_colour.bats`, suite now 81) covering token emission, back-compat plain output, token-lookalike defusing, theme mapping, flash/gradient, stale fade, the `activity_colour` toggle, `NO_COLOR`, quote unescaping, decode-injection safety, the colour-aware trim, and `--dump-config`.

### Fixed

- **Line 2 width trim is now ANSI-aware**: it drops whole `  │  ` parts until the line fits instead of hard-cutting by byte count (which over-counted escape bytes and could slice mid-sequence).
- **A double quote in displayed content no longer truncates line 2**: the cache extraction now tolerates JSON-escaped quotes and unescapes them for display.
- **`NO_COLOR` leak in the `Starting...` placeholder**: it emitted a hardcoded `\033[2m` fallback even under `NO_COLOR`/mono.
- **`sanitize`/`strip_ansi` now work on BSD sed (stock macOS)**: the patterns interpolate real ESC/BEL bytes instead of `\x1b` hex escapes that only GNU sed understands.
- **Non-UTF-8 locales no longer over-trim line 2**: the script probes `${#}` character semantics at startup and adopts a UTF-8 locale when the active one counts bytes, so multibyte glyphs aren't sliced by the width trim.
- **A corrupted activity cache timestamp with leading zeroes (e.g. `0089`) no longer prints a bash arithmetic error** to stderr.

## [2.6.1] - 2026-06-10

Scope honesty for the subagent renderer, and Windows installs that survive every spawn shell.

### Fixed

- **`install.sh` on Windows (MSYS2/Git Bash) now writes Windows-native paths into `settings.json`** (via `cygpath -m`, e.g. `node "C:/Users/name/.claude/statusline-subagent.js"` instead of `node /c/Users/...`). Claude Code prefers Git Bash to spawn `statusLine`/`subagentStatusLine` commands but falls back to PowerShell or cmd when Git Bash is missing, and native node resolves an MSYS `/c/...` path to the nonexistent `C:\c\...`, so the subagent renderer died silently on such machines. Native paths work under the Git Bash, PowerShell, and cmd spawn paths alike. `/setup` carries the same guidance.
- **Both installers migrate the commands they previously wrote.** Re-running `install.sh` or `install.ps1` on Windows upgrades an existing `statusLine`/`subagentStatusLine` entry in place when its command exactly matches one of this project's own older formats (MSYS-style or unquoted native paths). Customised entries are still never touched.
- **Script paths in the written commands are now quoted**, so installs survive profile directories with spaces (e.g. `C:/Users/John Smith`) under every spawn shell. Previously such a path split at the space and the command died with exit 127.
- **Docs no longer claim the subagent renderer styles workflow and background-task rows.** Claude Code (verified against 2.1.170) only delegates Task-tool subagent rows (task type `local_agent`) to `subagentStatusLine`; workflow and background-task rows are drawn by a separate panel path that ignores custom renderers. README, CLAUDE.md, and the script header now state the real scope. The renderer keeps its handling for the other task shapes in case a later Claude Code starts sending them.

## [2.6.0] - 2026-06-10

Context warnings rebuilt around how Claude Code actually compacts, plus a first-class Windows install experience.

### Added

- **Auto-compact awareness on the context bar**: Claude Code auto-compacts at a fixed token reserve below the window (window minus 33000 tokens, constants extracted from CC 2.1.170), which lands at roughly 83% of a 200k window but almost 97% of a 1M window. The context bar now carries a `│` marker at that point, and the new default `context_warn_threshold=auto` fires the `▲` warning within 20000 tokens of it, matching Claude Code's own context-low timing on any window size. The maths honours `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, the `autoCompactWindow` setting from `/autocompact`, and `DISABLE_AUTO_COMPACT`/`DISABLE_COMPACT` (marker off, raw 80% fallback). A numeric `context_warn_threshold` keeps the legacy fixed-percentage rule. No other status line reads Claude Code's real compaction config.
- **`install.ps1`**: native Windows PowerShell installer/updater. One-liner: `irm https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.ps1 | iex`. Merges `settings.json` natively (no node/python needed), writes BOM-free JSON with forward-slash paths, checks for Git Bash, wires `subagentStatusLine` when Node.js is present, never touches existing entries, and is idempotent. Supports `-SourceDir`/`-TargetDir` for offline installs and CI.
- **CI**: the Windows job now parse-checks and smoke-tests `install.ps1` (fresh install plus idempotent re-run against a sandbox).
- **7 new BATS tests** for compaction awareness (suite now 69).

### Removed

- **The `▲ 200k+` segment**: it signalled long-context premium pricing, which Anthropic abolished on March 13, 2026 (1M context is GA at flat standard pricing). On 1M models the warning just nagged permanently from 200k onwards while signalling nothing actionable. The `exceeds_200k_tokens` stdin field is now ignored.

### Changed

- **README**: install section restructured with separate macOS/Linux and Windows (PowerShell) one-liners; the previous advice to pipe `curl.exe` into `bash` from PowerShell was replaced (PowerShell 5.1 re-encodes pipeline data between native programs and can corrupt the script); PowerShell examples added for updating; doc refresh for current test counts, the v2.5.0 installer behaviour, the Node.js requirements row, the manual uninstall list (per-session activity caches), and `tests/README.md`.

### Fixed

- **Config docs consistency**: `subagent_rows` is now declared in the script's defaults block so it shows up in `--dump-config` (it is consumed by `statusline-subagent.js`); `colour_theme` and `usage_cache_seconds` are now documented in the `/configure` command; the README config example includes `subagent_rows`.

## [2.5.0] - 2026-06-10

### Added

- **Subagent panel renderer** (`statusline-subagent.js`): implements Claude Code's `subagentStatusLine` protocol to restyle the agent panel rows shown while subagents, workflows, and background tasks run. *(Correction: Claude Code only delegates Task-tool subagent rows to custom renderers; workflow and background-task rows keep its built-in style. See 2.6.1.)* Each row gets a theme-aware status icon (`⚒` running, `✓` done, `✗` failed, `◌` queued), elapsed time, compact token cost, and a live `tok/s` burn rate with sparkline computed from Claude Code's per-tick token samples. Descriptions align into a column across rows; rows trim to the panel width. Any error makes the script print nothing, so Claude Code falls back to its default rows. Disable with `subagent_rows=false` in `statusline.conf`.
- **Installer wiring**: `install.sh` downloads the renderer and adds a `subagentStatusLine` entry to `settings.json` when Node.js is available, never touching an existing entry. The `/setup` slash command does the same from the plugin cache. `--uninstall` removes the new file.
- **8 new BATS tests** (`tests/subagent.bats`, suite now 62) covering rendering, status icons, NO_COLOR, width fitting, malformed input, default-row passthrough, the `subagent_rows` toggle, and output validity.

## [2.4.0] - 2026-06-10

Live activity line overhaul, driven by measurements against a real long-running session.

### Added

- **Incremental transcript parsing**: the per-transcript cache now stores the parse state plus a byte offset, so each helper run parses only the lines appended since the last run instead of re-reading the whole transcript. Long sessions stay constant-cost; old-format caches upgrade transparently via a one-time full parse.
- **Failed-tool indicator**: the most recent tool failure shows as `✗ Bash npm test` for five minutes. Errors were already tracked internally but never displayed.
- **Elapsed time on running tools**: a tool running longer than 5 seconds shows its duration, e.g. `▶ Bash npm run build 1m20s` (previously only subagents had elapsed time).
- **`activity_ttl_seconds` config** (default 120): how old the activity cache may be before line 2 hides. The old hardcoded 30 seconds meant idle timer refreshes (`refreshInterval: 60`) hid line 2 exactly when you were idle-watching a long subagent run.
- **Terminal-width trimming**: line 2 is trimmed to `$COLUMNS` so it never wraps and pushes line 1 out of view.
- **8 new BATS tests** (`tests/activity.bats`, suite now 54), exercising the helper directly plus the bash-side TTL and trimming.

### Fixed

- **Completed items no longer linger forever**: the last completed tool, failures, and finished subagents (`⚒ desc ✓`) age out of the display five minutes after finishing. Previously a subagent that completed hours earlier stayed on line 2 for the rest of the session. Tool counts still cover the whole session.
- **Stale helper header comment**: the usage comment described a cache format (including a token-speed feature) that never existed; it now documents the real format.

## [2.3.0] - 2026-06-10

Leverages Claude Code capabilities surfaced during the 2.2.0 audit: countdown labels, the stdin `pr` block, broader worktree detection, and session IDs for cache keying.

### Added

- **Countdown usage labels** (`usage_label=countdown`): the usage bars can show time remaining until reset (`5hr (2h20m)`, `wk (3d4h)`) instead of the reset moment (`5hr (2pm)`, default `clock`). Pairs well with Claude Code's `refreshInterval` statusLine setting (documented in the README) so the countdown stays fresh while idle.
- **Pull request segment** (`show_pr`, on by default): shows `PR #N` for the current branch from the stdin `pr` block (Claude Code 2.1.145+), no `gh` calls. Coloured by review state: green approved, yellow pending, red changes requested, dim draft. Disappears when the PR merges or closes.
- **Worktree fallback**: the worktree segment now also reads `workspace.git_worktree`, so it works in any linked git worktree, not only `--worktree` sessions.
- **8 new BATS tests** (suite now 46) covering countdown labels, the clock default, the PR segment and its toggle, and worktree fallback precedence.

### Fixed

- **Per-session activity cache**: line 2 was read from a single global cache, so two Claude Code sessions running in parallel overwrote each other and could show the other session's activity. The cache is now keyed by the stdin `session_id` (`.statusline-activity-cache.<id>`); stale per-session caches are swept after 24 hours and `--uninstall` removes them.

## [2.2.0] - 2026-06-10

Audited against Claude Code 2.1.170 (the Fable 5 release) using a live captured stdin payload, the current statusline docs, and the Claude Code changelog. Rate limits, the nested `cost` block, `context_window.current_usage`, and 1M context all verified working; the items below are what needed fixing or was newly possible.

### Added

- **Fable/Mythos tier colour**: the new flagship model family now gets a theme-aware purple in all 7 themes (default/dracula/tokyo-night 141, nord 139, solarized 61, catppuccin 183), matching how Opus gets theme-aware orange. Previously Fable 5 rendered in the generic blue used for unknown models.
- **Effort level segment** (`show_effort`, on by default): shows the live reasoning effort as `eff:low|medium|high|xhigh|max` from the `effort.level` stdin field (Claude Code 2.1.133+). Closes the roadmap item that was blocked on anthropics/claude-code#31415.
- **Fast mode indicator** (`show_fast_mode`, on by default): `⚡ fast` in yellow while `fast_mode` is true, since fast mode bills at a higher rate.
- **11 new BATS tests** (`tests/cc21.bats`, suite now 39) covering the CC 2.1.x schema: nested `cost` block, `current_usage`, Fable/Mythos colours, `model.id` `[1m]` suffix containment, effort and fast-mode segments, rate-limits scoping, and ISO `resets_at`.

### Fixed

- **Rate-limit extraction scoped to the `rate_limits` block**: previously a `five_hour`/`seven_day` object anywhere in the stdin JSON was honoured as rate-limit data as long as a `rate_limits` key existed somewhere. Schema additions elsewhere in the payload can no longer corrupt the usage bars.
- **ISO-8601 `resets_at` tolerated**: a quoted timestamp now keeps the reset label and pacing marker instead of silently dropping both. Claude Code currently sends epoch seconds; this is future-proofing against a format change.
- **Truncation width prefers `$COLUMNS`**: Claude Code 2.1.153+ sets `COLUMNS` for statusline commands, and `tput cols` is unreliable when output is captured, so the detection order is now `max_width`, then `$COLUMNS`, then `tput cols`, then 120.

### Changed

- Token-count segment documentation now reflects Claude Code 2.1.132 semantics: `total_input_tokens`/`total_output_tokens` are tokens currently in context, not cumulative session totals, on CC >= 2.1.132.
- ROADMAP: marked the effort-level idea shipped and catalogued newly available stdin fields (`pr.*`, `workspace.repo.*`, `session_name`, `thinking.enabled`) as candidate segments.

## [2.1.1] - 2026-06-10

### Added

- **`.claude-plugin/marketplace.json`**: marketplace catalog so `/plugin marketplace add briansmith80/claude-code-status-bar` works as documented. The command requires a `marketplace.json`; `plugin.json` alone is not enough.
- **README banner and terminal demo images** (`docs/assets/`): dark/light banner SVGs and a colour terminal demo. `docs/` was removed from `.gitignore` so the images actually ship.

### Changed

- **README rewritten**: banner with dark/light variants, CI badges, table of contents, requirements table, line-2 symbol legend, truncation and grouping documentation, expanded troubleshooting, security notes, and a how-it-works diagram. Every example and default was verified against real script output.

### Fixed

- **Progress bars rendered twice under `NO_COLOR` and the mono theme**: `build_progress_bar()` returned `bar\ncolour`, and with an empty colour string the command substitution stripped the trailing newline, so callers extracted the whole bar again in place of the colour and printed it twice. The function now returns `colour\nbar` so the separator survives. Coloured output is byte-identical to before.

## [2.1.0] - 2026-04-30

### Added

- **BATS test scaffold** (`tests/`) — 28 tests across 5 files covering schema parsing (old flat + new nested + stdin `rate_limits`), segment rendering, all 7 themes, config overrides, and context-window formatting (200k / 1M / 1.5M, 0% / 100% bar fill). Run locally with `bats tests/`.
- **CI matrix on three platforms** (`.github/workflows/tests.yml`) — runs the BATS suite on `ubuntu-latest`, `macos-latest`, and `windows-latest` (MSYS2). Existing ShellCheck workflow is unchanged.
- **`--dump-config` flag** — prints the resolved configuration (defaults overridden by `~/.claude/statusline.conf`) as alphabetised `key=value` lines. Useful for debugging "why isn't my override taking effect?"
- **`--uninstall` flag** — interactive removal of installed files. Prompts before deleting; prompts separately before removing `statusline.conf` so users can keep their config; reminds users to remove the `"statusLine"` block from `settings.json` manually (does not auto-edit JSON).
- **`--version` flag** — prints the installed version and exits.
- **`--help` flag** — prints usage info for all CLI flags.
- **README "Testing" and "CLI Flags" sections** documenting the new tooling.

### Changed

- Update-check background subshell is now skipped when `--dump-config` or `--uninstall` is invoked, so diagnostic flags never make network calls.

## [2.0.4] - 2026-04-30

### Removed

- **Dead `.statusline-usage-log` writer** — `fetch_usage_data()` was appending `200`/`429`/`bad_response` lines to a log file that was never read by anything. Pure debug residue from old rate-limit work; removing it eliminates ~6 lines of code and two extra `tail`+`mv` disk operations per OAuth fetch. Existing log files at `~/.claude/.statusline-usage-log` are now orphaned and can be deleted manually.

### Changed

- **Opus orange is now theme-aware** — previously hardcoded as `\033[38;5;208m` (default-theme orange) in every theme. Each of the 7 themes now defines its own `CLR_MODEL_OPUS` so the Opus tier colour fits the palette: nord aurora orange, dracula `#ffb86c`, solarized `#cb4b16`, tokyo-night `#ff9e64`, catppuccin peach `#fab387`. Default theme keeps `208` (visually identical to before).

## [2.0.3] - 2026-04-30

### Fixed

- **`.claude-plugin/plugin.json` version drift** — manifest was stuck at `2.0.0` despite v2.0.1 and v2.0.2 shipping. Now matches `VERSION`.
- **README typos** — "18 segments" → 17 (actual count); `5hr(2pm)` → `5hr (2pm)` and `wk(fri,3am)` → `wk (fri,3am)` to match real script output.
- **Stray Chinese character** in `statusline-command.sh` cwd-sanitize comment (autocomplete artefact).

### Changed

- **Release checklist in `CLAUDE.md`** now includes a step to bump `.claude-plugin/plugin.json` (root cause of past drift).
- **`SPRINTS.md`** now acknowledges v2.0.x patch releases shipped between v2.0.0 and the upcoming v2.1.0.

## [2.0.2] - 2026-04-30

### Changed

- **Context window suffix uses `M` for million-token windows** — previously displayed as `of 1000k`, now shows `of 1M` (or `of 1.5M`, etc.). Sub-1M windows continue to display in `k`.

## [2.0.1] - 2026-04-09

### Fixed

- **Context window 0% on 1M context models** — `extract_block()` regex stopped at the first `}` inside nested JSON objects, causing `used_percentage` to be missed when `context_window` contains sub-objects (affects Opus 4.6 with 1M context)

## [2.0.0] - 2026-03-26

### Added

- **Stdin-native rate limits** — reads `rate_limits.five_hour` and `rate_limits.seven_day` directly from Claude Code's stdin JSON (CC >= 2.1). Zero network requests, real-time data. Falls back to OAuth API for older versions.
- **Live activity line** (`show_activity`) — optional second line showing running tools, completed tool counts, subagent status, and todo progress. Parses Claude Code's JSONL transcript via a Node.js helper. Enabled by default; disable with `show_activity=false`.
- **`statusline-helper.js`** — Node.js transcript parser with SHA256-keyed disk cache. Runs in background, never blocks the status bar. Only invoked when `transcript_path` is available and Node.js is installed.
- **Plugin marketplace support** — `.claude-plugin/plugin.json` manifest, `/claude-code-status-bar:setup` and `/claude-code-status-bar:configure` slash commands. Install via `/plugin install` or submit to the Anthropic plugin directory.
- **Updated stdin schema** — handles both legacy flat format (`display_name`, `used_percentage` at top level) and new nested format (`model.display_name`, `context_window.used_percentage`, `rate_limits`).

### Changed

- **Usage limits architecture** — stdin is now the primary data source; OAuth API is a fallback. This eliminates credential extraction, background HTTP requests, and cache management for users on current Claude Code versions.
- **Git commands** now use `--no-optional-locks` to prevent index lock contention.
- **Installer** now downloads `statusline-helper.js` alongside the main script (optional, failure does not block installation).

## [1.5.1] - 2026-03-12

### Changed

- **Safe Unicode icons** — replaced 6 problematic icons with universally compatible alternatives: `⚙`→`◆`, `⚡`→`▸`, `⚠`→`▲`, `⎇`→`⊞`, `⬆`→`↑`, dropped `◷` (duration needs no icon)
- **Dim progress bar shading** — empty `░` slots now use `CLR_DIM` for better contrast against filled `█` blocks
- **Coloured percentage text** — progress bar percentages now match the bar colour (green/yellow/red)
- **Cost colour tiers** — cost displays green under $1, yellow $1–$5, red $5+
- **Warning icon coloured** — context warning `▲` now uses `CLR_WARN` colour
- **Update notification** — changed from yellow to green
- **Usage cache interval** — reduced default from 30 minutes to 10 minutes for more accurate 5-hour readings

### Added

- **`CLR_DIM` theme variable** — new colour variable across all 7 themes for dimmed/secondary elements

## [1.5.0] - 2026-03-12

### Added

- **Model tier coloring** — model name colour varies by tier: Haiku=green, Sonnet=yellow, Opus=orange. Uses a case statement on the model name. Respects NO_COLOR and mono theme.
- **tokyo-night theme** — new colour theme inspired by the Tokyo Night colour palette
- **catppuccin theme** — new colour theme inspired by the Catppuccin colour palette

## [1.4.0] - 2026-03-12

### Added

- **`extract_block()` helper** — new function for extracting nested JSON object blocks by key, enabling access to `vim`, `agent`, `workspace`, and `context_window` sub-objects
- **Vim mode segment** (`show_vim_mode`) — shows NORMAL/INSERT from `vim.mode` in the JSON input (default: true)
- **Agent name segment** (`show_agent`) — shows the agent name from `agent.name` when running with `--agent` (default: true)
- **Token count segment** (`show_tokens`) — shows cumulative input/output tokens as `Xk in Yk out` from the `context_window` block (default: false, opt-in)
- **200k token warning** — automatic `⚠ 200k+` warning when `exceeds_200k_tokens` is true in the JSON input (no config toggle — always active)
- **`bar_width` config option** — configurable progress bar width in characters (default: 10), replaces previously hardcoded value
- **`branch_max_length` config option** — truncates long branch names with an ellipsis when set (default: empty = no limit)

### Changed

- **Directory segment** now prefers `workspace.current_dir` (extracted via `extract_block`) with fallback to top-level `cwd`
- `build_progress_bar()` now uses `bar_width` config instead of hardcoded width

## [1.3.0] - 2026-03-10

### Added

- **5-hour usage limit segment** (`show_usage_5h`) — shows rolling 5-hour utilization from the Anthropic API with a colour-coded progress bar and reset time label
- **7-day usage limit segment** (`show_usage_7d`) — shows rolling 7-day utilization with reset day and time
- **Pacing markers** — a `│` marker on usage bars shows where you *should* be for even consumption across the window; helps avoid hitting limits early
- **Usage cache** (`usage_cache_seconds`) — API responses cached to `~/.claude/.statusline-usage-cache`, refreshes every 60 seconds by default
- **Cross-platform credential reading** — macOS Keychain, Linux `~/.claude/.credentials.json`, Windows/MSYS2 `~/.claude/.credentials.json`
- **`CLR_PACE` theme variable** — pacing marker colour added to all themes (default, nord, dracula, solarized, mono)
- `http_get()` shared helper — consolidates curl/wget fallback pattern (was duplicated 3 times)
- `iso_to_epoch()` shared helper — consolidates cross-platform ISO timestamp parsing
- `umask 077` — cache and temp files are no longer world-readable
- Segment priority table documented in config section comments
- CHANGELOG.md

### Changed

- `build_progress_bar()` now accepts an optional second argument for a pacing target percentage
- `extract()` / `extract_num()` are now thin wrappers around `extract_from()` / `extract_num_from()` (consolidated from 4 independent functions to 2 + 2 wrappers)
- Usage API fetch runs in background subshell (never blocks the statusline)
- Usage cache uses embedded timestamp format (portable, no platform-specific `stat` needed)
- `input=$(cat)` kept for MSYS2 compatibility (`read -r -d ''` silently fails on Windows bash)
- Version reading uses `read -r` instead of `tr` (avoids fork)
- `NOW_EPOCH` cached once at startup (eliminates 5-9 repeated `date +%s` forks)
- Cost formatting uses `printf` builtin instead of `awk` subprocess

### Fixed

- **Security:** AWK code injection via cost values — now uses `-v` variable passing
- **Security:** OAuth token was visible in `ps aux` — curl now uses `--config -` to pass auth headers via stdin
- **Security:** wget followed redirects with Bearer token — added `--max-redirect=0`
- **Security:** `cwd` from JSON input was not sanitized before `git -C` — now passes through `sanitize()` and `[ -d ]` guard
- **Security:** ANSI sanitization now handles ST-terminated OSC sequences and DCS/APC escapes
- Cache file race condition when reading old-format or partially-written files
- `show_usage_weekly` renamed to `show_usage_7d` for naming consistency (old name still accepted via backwards compat shim)

## [1.2.0] - 2026-03-07

### Added

- Ahead/behind remote segment (`show_ahead_behind`)
- Stash count segment (`show_stash`)
- Context window size display (e.g., "45% of 200k")
- Context warning threshold (`context_warn_threshold`)
- Cost rate segment (`show_cost_rate`) — burn rate in $/hr
- Priority-based truncation for narrow terminals (`enable_truncation`, `max_width`)
- Segment grouping with configurable brackets (`use_groups`, `group_open`, `group_close`)
- Colour themes: nord, dracula, solarized, mono
- `NO_COLOR` environment variable support

## [1.1.0] - 2026-03-05

### Added

- Configurable segments with `show_*` toggles
- `auto_hide` — hide segments with zero/empty values
- `use_icons` — toggle unicode icons
- External config via `~/.claude/statusline.conf`
- Background update check with `⬆ update available` notification
- CLI flags: `--help`, `--version`, `--check-update`

## [1.0.0] - 2026-03-04

### Added

- Initial release
- Directory, branch, model, context bar, lines changed, dirty count, duration, worktree, cost segments
- Pure bash JSON parsing (no jq dependency)
- Cross-platform support (macOS, Linux, Windows/MSYS2)
- One-line installer
