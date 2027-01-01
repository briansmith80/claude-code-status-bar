# Install, update and remove: the details

What the installers do, the notes for Windows, the plugin's two commands, a manual install, how updates work and how to remove everything by hand. The short version is in the [README](../README.md#install).

This page says `~/.claude` throughout. The installers use `CLAUDE_CONFIG_DIR` in its place when that is set, and so does the script when it is installed there.

## What the installer does

Safe to re-run. It asks one question at most, about the moving bars (step 6).

1. Download `statusline-command.sh`, the optional Node.js helpers (`statusline-helper.js` for the activity line; `statusline-subagent.js`, the agent panel renderer for Claude Code before 2.1.326), and the version file into `~/.claude/`.
2. Create `~/.claude/settings.json` with a `statusLine` entry, or merge it into your existing file **without touching your other settings**. The bash installer merges using node, python3, or python; the PowerShell installer does it natively.
3. An existing status line gets `refreshInterval: 60` if missing, including custom commands. A command this installer itself wrote in an older format (MSYS-style `/c/...` or unquoted paths, which fail under some spawn shells on Windows) is upgraded in place on re-run. On Claude Code 2.1.326+, a `subagentStatusLine` entry this installer wrote earlier is removed (the agent rows are a [mod](../README.md#subagent-status-line) now); a custom one is left alone. Migrating from another status line? Remove your old entry first, then re-run the installer.
4. If the bash installer finds no JSON-capable interpreter, it prints the exact snippets to paste into `settings.json` yourself.
5. Clear the update-check cache so the new version is picked up immediately.
6. Ask `Add the moving bars too?` and on yes run `claude plugin install usage-bars --marketplace briansmith80/claude-code-status-bar` for you. It asks only on Claude Code 2.1.358 or newer and where somebody can answer, so not in CI or when Claude runs the installer, and not when you have them or set `show_mod_hint=false`. In `install.sh` no answer within a minute is a no; the PowerShell one waits for you, with the status bar already in place. Set `STATUSLINE_MOVING_BARS=yes` or `no` before you start to answer beforehand.

## Windows notes

The status bar runs through Git for Windows, which Claude Code on Windows already requires; the PowerShell installer checks for `bash` and tells you what to do if it is missing. Avoid piping `curl.exe` output straight into `bash` from PowerShell: PowerShell 5.1 re-encodes pipeline data between native programs and can corrupt the script. If you prefer the bash installer from PowerShell, run it as one unit instead: `bash -c "curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.sh | bash"`

## The plugin's two commands

The plugin ships two slash commands:

| Command | What it does |
|---------|--------------|
| `/claude-code-status-bar:setup` | Guided install: copies the files from the plugin cache (no network download), configures `settings.json` (asking before replacing an existing `statusLine` entry), runs a smoke test, and offers to set a theme and toggles. |
| `/claude-code-status-bar:configure` | Interactive editor for `~/.claude/statusline.conf`: themes, segment toggles, display options, and grouping, written as a minimal diff against the defaults. |

## Manual install

Without the installer.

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

## Updating

When a new version is available you'll see `↑ <version>` in the bar (e.g. `↑ 2.18.1`), clickable through to that release's notes. The check runs in the background every 6 hours. The simplest way to update is the built-in self-update:

```bash
bash ~/.claude/statusline-command.sh --update
```

It downloads the latest script and helpers, checks SHA256 when both the manifest and a hashing tool are available, replaces the runtime files one at a time after all required downloads and checks succeed, bumps the version, and leaves your `settings.json` entries alone. It also refreshes `statusline.conf.example` and, **only if you don't have a `statusline.conf` yet**, creates one from it; your existing config is never overwritten. Run `--check-update` first to see what's current versus latest. (Too old to have `--update`? Re-running the [installer](../README.md#install) also updates in place.)

The two add-ons (moving bars, agent rows) are plugins, so `--update` does not update them. The moving bars have a button for it: click the notice on top of the bars, then **Update now**. It runs the status bar's own `--update` and the two commands below. A chat that was open before the update says `↑ <version> ready, restart Claude Code` on top of the bars, where the window is high enough. By hand, from a shell: `claude plugin marketplace update claude-code-status-bar`, then `claude plugin update usage-bars` (or `status-bar-agent-rows`), and start Claude Code again.

### Automatic updates (opt-in)

Set `auto_update=true` in `statusline.conf` and the bar installs new versions for you: once the background check flags a newer release, it runs the same self-update in a detached background process (it never blocks rendering), serialised with a lock so parallel sessions don't all download at once. A failed or interrupted download changes nothing, and an existing `statusline.conf` and `settings.json` are never touched. It stays off by default so the tool never replaces its own executable without you asking.

## Uninstall

```bash
bash ~/.claude/statusline-command.sh --uninstall
```

It lists what will be deleted and asks for confirmation, prompts **separately** before removing `statusline.conf` (so you can keep your config for a reinstall), and reminds you to remove the `statusLine` block from `~/.claude/settings.json` yourself.

### Manual removal

```bash
rm -f ~/.claude/statusline-command.sh
rm -f ~/.claude/statusline-helper.js
rm -f ~/.claude/statusline-subagent.js
rm -f ~/.claude/.statusline-version
# Uninstall also removes staging files with a numeric process ID.
for name in statusline-command.sh statusline-helper.js statusline-subagent.js statusline.conf.example SHA256SUMS statusline-version; do
  for f in "$HOME/.claude/.$name.update."[0-9]*; do
    case "${f#"$HOME/.claude/.$name.update."}" in *[!0-9]*) continue ;; esac
    [ -f "$f" ] && [ ! -L "$f" ] && rm -f "$f"
  done
done
rm -f ~/.claude/.statusline-update-cache
rm -f ~/.claude/.statusline-usage-cache
rm -f ~/.claude/.statusline-usage-backoff
rm -f ~/.claude/.statusline-activity-cache
rm -f ~/.claude/.statusline-activity-cache.*
rm -f ~/.claude/.statusline-node-path
rm -f ~/.claude/.statusline-compact-cache
rm -f ~/.claude/.statusline-claude-status-cache
rm -f ~/.claude/.statusline-promo-cache ~/.claude/.statusline-promo-cache.tmp
rm -f ~/.claude/.statusline-mod-hint
rm -f ~/.claude/.statusline-git-cache.*
rm -f ~/.claude/.statusline-*.lock
rm -rf ~/.claude/.statusline-transcript-cache
rm -rf ~/.claude/.statusline-autoupdate.lock
rm -rf ~/.claude/.statusline-sessions
rm -f ~/.claude/statusline.conf.example
rm -f ~/.claude/statusline.conf ~/.claude/statusline.conf.before-settings   # your config, and the copy the moving bars made of it; skip this line to keep them
```

Then remove the `"statusLine"` block from `~/.claude/settings.json`.

### The add-ons

The moving bars and the agent rows are plugins of their own, and `--uninstall` leaves them in place. Remove them in Claude Code with `/plugin`: pick `usage-bars` or `status-bar-agent-rows`, then uninstall. After the last one, `claude plugin marketplace remove claude-code-status-bar` from a shell takes the marketplace entry out too.

If you picked something in the moving bars' Settings tab, press **Put my old settings back** there first. Those lines are the status bar's own settings and stay in `statusline.conf` when the add-on goes. More in [the moving bars' notes](../mods/moving-bars/README.md#turning-it-off).
