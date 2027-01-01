---
description: Install and configure claude-code-status-bar as your statusline
allowed-tools: Bash, Read, Edit, Write, AskUserQuestion
---

# claude-code-status-bar Setup

You are setting up the claude-code-status-bar plugin. Follow these steps exactly.

## Steps 1 and 2: Find and install the plugin files

Run this block together. Stop on failure. Keep the printed absolute profile path for every later read, edit and command. In fresh shells set CLAUDE_CONFIG_DIR to that same quoted path if the environment changes. If the installed version is newer, tell the user and continue with Step 3.

```bash
set -e
target_dir=$(CDPATH= cd "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" && pwd -P)
printf 'Profile: %s\n' "$target_dir"
plugin_dir="" plugin_ver=""
for d in "$target_dir"/plugins/cache/claude-code-status-bar/claude-code-status-bar/*/; do
  [ -f "${d}statusline-command.sh" ] && [ -s "${d}VERSION" ] || continue
  v=$(cat "${d}VERSION" 2>/dev/null)
  # Several versions can sit side by side: keep the newest, by number, not by name.
  if [ -z "$plugin_dir" ] || [ "$(printf '%s\n%s\n' "$plugin_ver" "$v" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" = "$v" ]; then
    plugin_dir="$d" plugin_ver="$v"
  fi
done
[ -n "$plugin_dir" ] && [ -n "$plugin_ver" ] || { echo "Plugin files missing" >&2; exit 1; }
echo "Plugin: $plugin_dir ($plugin_ver)"
have_ver=$(cat "$target_dir/.statusline-version" 2>/dev/null || true)
if [ -n "$have_ver" ] && [ "$have_ver" != "$plugin_ver" ] &&
   [ "$(printf '%s\n%s\n' "$plugin_ver" "$have_ver" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" = "$have_ver" ]; then
  echo "Keeping newer version $have_ver"
  exit 0
fi
cp "${plugin_dir}statusline-command.sh" "${target_dir}/statusline-command.sh"
chmod +x "${target_dir}/statusline-command.sh"

# Copy the Node.js helper for the live activity line (optional but recommended).
# statusline-subagent.js is kept only for Claude Code before 2.1.326.
if [ -f "${plugin_dir}statusline-helper.js" ]; then
  cp "${plugin_dir}statusline-helper.js" "${target_dir}/statusline-helper.js"
fi
if [ -f "${plugin_dir}statusline-subagent.js" ]; then
  cp "${plugin_dir}statusline-subagent.js" "${target_dir}/statusline-subagent.js"
fi

# Commented config template: always refresh the reference, and create the live
# statusline.conf from it on first install only — never overwrite an existing one.
if [ -f "${plugin_dir}statusline.conf.example" ]; then
  cp "${plugin_dir}statusline.conf.example" "${target_dir}/statusline.conf.example"
  [ -f "${target_dir}/statusline.conf" ] || cp "${plugin_dir}statusline.conf.example" "${target_dir}/statusline.conf"
fi

cp "${plugin_dir}VERSION" "$target_dir/.statusline-version"
echo "Files installed to ${target_dir}"
```

## Step 3: Configure Settings

Read the current settings.json and merge in the statusLine configuration:

```bash
target_dir=$(CDPATH= cd "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" && pwd -P) || exit 1
script="$target_dir/statusline-command.sh"
if command -v cygpath >/dev/null; then script=$(cygpath -m "$script") || exit 1; fi
printf 'Settings: %s\nCommand: bash "%s"\n' "$target_dir/settings.json" "$script"
```

Use Node or Python to merge a top-level `statusLine` object into the printed settings file, creating it if absent. Ask before replacing an existing entry. Set `type` to `command`, `command` to the exact printed command including the double quotes around the path, and `refreshInterval` to 60. Let the JSON writer escape the quotes.

`refreshInterval` (seconds) controls how often Claude Code re-runs the bar while idle — without it, the countdown labels and live-activity line only update on a new message. Recommended: `2`+ on Windows, `1` on macOS/Linux (a value below the script's runtime blanks the bar). Set a low odd value like `3` if the user enables `activity_pulse`/`activity_scanner` (see Step 5).

Do not add a `subagentStatusLine` entry: Claude Code deprecated that setting in favour of mods and warns about it at startup. The agent panel rows (status icon, elapsed time, tokens and tok/s for each subagent) ship as the `status-bar-agent-rows` mod in this repository instead. If settings.json has a `subagentStatusLine` entry whose command runs `statusline-subagent.js`, ask the user before removing it. Then tell the user to add the rows with (Claude Code 2.1.326 or later):

```
/plugin install status-bar-agent-rows@claude-code-status-bar
```

## Step 4: Test

Run a quick test to verify the status bar works:

```bash
echo '{"cwd":"/tmp","model":{"display_name":"Sonnet"},"context_window":{"used_percentage":42},"total_cost_usd":0.25}' | bash "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline-command.sh"
```

If the output shows a formatted status line with colors, the installation is successful.

## Step 5: Optional Configuration

Ask the user if they want to customize their status bar. Available options:

- **Theme**: default, nord, dracula, solarized, tokyo-night, catppuccin, matrix, mono (preview them all first with `bash "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline-command.sh" --demo`)
- **Layout**: `layout=three-line` or `stacked` spreads the bar across up to three lines (default `classic` is the single metrics line + activity line); or hand-build `line1`/`line2`/`line3` from segment tokens (quote values with spaces). `icon_set=modern` switches to the refreshed icon set.
- **Live activity line**: Shows running tools, agents, and todo progress (enabled by default, requires Node.js)
- **Usage pacing markers**: Shows where usage should be for even consumption (enabled by default)
- **Toggle segments**: Each segment can be turned on/off
- **Animated effects** (`activity_pulse`, `activity_scanner`): opt-in motion on line 2, off by default. If the user enables either, also set `refreshInterval: 3` on the `statusLine` block in `settings.json` (they only animate when the bar re-renders often; on the default interval they sit static). Merge it in without touching the rest of the block.

If the user wants customization, create or update `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline.conf` with their preferences.

## Step 6: Done

Tell the user:
- The status bar will appear after the next Claude Code response
- To customize, edit `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline.conf`
- To update, run `bash "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline-command.sh" --update`
- Full documentation at https://github.com/briansmith80/claude-code-status-bar

## Last step: Offer the moving bars (only where they can run)

Skip this step without a word when Claude Code is older than 2.1.358 (`claude --version`), or when `ls "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/plugins/store/usage-bars_*.json` finds a file (they use it already), or when the last `show_mod_hint=` line in `statusline.conf` there says `false` (they asked not to hear of it).

The moving bars are an add-on of the same project: the context and the limits as bars above the message box that fill while Claude works, with a side panel for usage, agents and settings. Ask one AskUserQuestion: "Add the moving bars too?" with the options **Yes, add them (Recommended)** and **Not now**.

- **Yes, add them**: run this, and nothing else, for them:

  ```bash
  claude plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
  ```

  If it says it can't find the plugin, run `claude plugin marketplace update claude-code-status-bar` and then the same line once more. When it worked, say: "Start Claude Code again, then type `/bars demo` to see them move. `/bars settings` picks what you see, `/bars off` hides them." When it did not, give them this line to type in Claude Code:

  ```
  /plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
  ```

- **Not now**: say that the line above adds them later. With the `status-bar-agent-rows` add-on too, the moving bars write the agent rows while they are on.
