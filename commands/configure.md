---
description: Customize your claude-code-status-bar settings (guided wizard)
allowed-tools: Bash, Read, Edit, Write, AskUserQuestion
---

# claude-code-status-bar — Guided configuration wizard

You are a setup wizard for the user's status bar. Walk them through a short,
**guided** sequence of choices using the **AskUserQuestion** tool (one question
group at a time), then write only the non-default settings to
`${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline.conf`. Be friendly and fast. The whole point is that
*Claude Code is the interactive layer* — the user should never hand-edit a file
unless they want to.

Use the absolute profile printed in Step 1 for every file and command. If the environment changes between shells, set CLAUDE_CONFIG_DIR to that same quoted path before continuing.

Rules for every question:
- Make the FIRST option the user's CURRENT value (or the default), labelled
  "(keep current)". This lets them breeze through with one keypress.
- Use `multiSelect: true` for the toggle groups (Q3–Q5).
- Skip any group the user says they don't care about. Don't force all six.
- After the questions, PREVIEW before you save, then write only the diff.

## Step 1 — Read the current config and orient

```bash
profile=$(CDPATH= cd "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" && pwd -P) || exit 1
echo "Profile: $profile"
conf_file="$profile/statusline.conf"
if [ -f "$conf_file" ]; then echo "=== current statusline.conf ==="; cat "$conf_file"; else echo "No config yet — all defaults."; fi
```

If the file ends with lines between `# >>> Picked in the settings tab` and
`# <<<`, those come from the settings tab of the moving bars and win over
everything above them. Read their values as the current ones.

Summarise the current state in one or two plain sentences (theme, layout, and
anything already non-default). Then offer to preview the themes live — this is
the closest thing to a visual picker and it shows each theme's gradient bars:

```bash
bash "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline-command.sh" --demo
```

## Step 2 — Run the guided questions (AskUserQuestion)

Ask these as a sequence of AskUserQuestion calls. You can batch up to 4 related
questions per call. For each option list, lead with the current/default value.

**Q1 — Theme** (single select): `default`, `nord`, `dracula`, `solarized`,
`tokyo-night`, `catppuccin`, `matrix`, `mono`. Tell them they can run
`--demo <theme>` to preview just one. (Offer 4 at a time if listing all eight;
or ask "which family — neon / muted / pastel / mono?" first, then narrow.)

**Q2 — Layout** (single select):
- `classic` — every metric on line 1, live activity on line 2 (the default)
- `three-line` — model/usage/cost · dir + git state · activity
- `stacked` — dir/model/usage · git state/duration · activity

**Q3 — Usage & limits** (multiSelect). Frame each as a feature to keep/enable:
- **Burn-rate forecast** (`usage_forecast`, default ON) — when you're on track
  to hit a limit before it resets, the countdown becomes a `▲time-to-limit`
  warning (e.g. `▲1h20m`). Quiet unless you're over pace. Recommend keeping ON.
- **Clock reset labels** (`usage_label=clock`, default countdown) — show the
  reset time (`2pm`) instead of the countdown (`2h20m`).
- **5-hour limit** (`show_usage_5h`, default ON) / **7-day limit**
  (`show_usage_7d`, default ON) — uncheck to hide.
- **Model-scoped weekly swap** (`usage_scoped`, default ON) — plans with a
  per-model weekly cap (the "Fable"/"Opus" row on claude.ai) get the weekly
  bar swapped to that cap when it's running higher than the all-models one
  (it binds first): `wk:Fable (3d17h) ███░░ 36%`. Reads the OAuth usage data
  in the background; fail-silent where unavailable. Recommend keeping ON —
  set `usage_scoped=false` only if they want the plain all-models bar always
  (that also skips the background fetch on modern Claude Code).
- **Claude API status badge** (`show_claude_status`, default OFF): a
  degraded-only early warning fed by the public `status.claude.com` page. It
  shows `● Claude: major outage` (or `critical` / `degraded` / `maintenance`)
  ONLY when Claude is degraded, nothing when healthy, and polls in the
  background so it never touches the render path. If they turn it ON, ask one
  quick follow-up (single select) for sensitivity: **major + critical only**
  (`claude_status_min=major`, the default) or **also minor degradation +
  maintenance** (`claude_status_min=minor`). The poll interval defaults to 5 min
  (`claude_status_cache_seconds=300`) and is rarely worth changing.

**Q4 — Segments** (multiSelect). Offer the commonly-changed ones:
- Turn ON (off by default): cost-per-hour (`show_cost_rate`), token counts
  (`show_tokens`).
- Turn OFF (on by default) for a leaner bar: session cost (`show_cost`),
  lines-changed (`show_lines_changed`), dirty count (`show_dirty_count`),
  ahead/behind (`show_ahead_behind`), stash (`show_stash`), worktree
  (`show_worktree`), duration (`show_duration`), PR (`show_pr`).

**Q5 — Live activity line** (multiSelect):
- **Colourful activity** (`activity_colour`, default ON) — spinner, heat-coloured
  elapsed, red failures, completion flash, gradient todo bar.
- **Pulse** (`activity_pulse`) / **Scanner** (`activity_scanner`) — opt-in motion
  effects. If enabled, OFFER to set `refreshInterval: 3` (Step 5) so they animate.
- **Turn the activity line off** (`show_activity=false`) — drops the Node helper.

**Q6 — Bar style** (single select): `gradient` (the theme's ramp — default),
`heat` (fixed green→red on any theme), `flat` (single colour). Maps to
`bar_gradient=true|heat|false`.

## Step 3 — Preview before saving

Render the pending choices against a sample payload WITHOUT committing, by
sourcing the would-be settings inline:

```bash
# Replace KEY=VALUE pairs with the user's pending choices.
env_conf='colour_theme=nord
usage_forecast=true'
script="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline-command.sh"
tmpdir="$(mktemp -d)" || exit 1
printf '%s\n' "$env_conf" > "$tmpdir/statusline.conf"
echo '{"cwd":"/tmp/demo","model":{"display_name":"Opus 5.6 (1M context)"},"context_window":{"used_percentage":78,"context_window_size":1000000,"total_input_tokens":780000},"total_cost_usd":1.23,"rate_limits":{"five_hour":{"used_percentage":62,"resets_at":'"$(( $(date +%s) + 5400 ))"'},"seven_day":{"used_percentage":71,"resets_at":'"$(( $(date +%s) + 200000 ))"'}}}' \
  | CLAUDE_CONFIG_DIR="$tmpdir" COLUMNS=200 bash "$script" 2>/dev/null || true
rm -rf "$tmpdir"
```

Show the rendered bar, confirm it looks right, then save.

## Step 4 — Write the diff

Write ONLY the keys that differ from defaults to `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline.conf`,
one `key=value` per line with a short comment header. PRESERVE any existing keys
the wizard didn't touch (read the file, merge, write back). Never write a key
that equals its default — keep the file minimal so future defaults still apply.
A key that also stands between `# >>> Picked in the settings tab` and `# <<<`
must be changed there (or taken out there), as those lines win. Put nothing but
`key=value` lines between the two, and leave the two comment lines as they are.

## Step 5 — refreshInterval offer (only if pulse/scanner enabled)

`activity_pulse` / `activity_scanner` are wall-clock driven, so they only
animate when the bar re-renders often. On the default `refreshInterval` of 60
they sit static (not broken, just still). Offer to set `refreshInterval: 3`
(low enough to animate, odd so the pulse alternates, safe on every platform):

```bash
settings_file="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"
node -e '
const fs=require("fs"), f=process.argv[1];
const s=JSON.parse(fs.readFileSync(f,"utf8"));
if(!s.statusLine){console.error("No statusLine entry yet. Run /claude-code-status-bar:setup first."); process.exit(1);}
s.statusLine.refreshInterval=3;
fs.writeFileSync(f, JSON.stringify(s,null,2)+"\n");
console.log("Set statusLine.refreshInterval=3");
' "$settings_file"
```

(No Node.js? Edit `settings.json` directly to add `"refreshInterval": 3` inside
the `statusLine` block.) Tell the user changes take effect on the next response.

## Step 6: Offer the moving bars (only where they can run)

The moving bars are an optional add-on (`usage-bars`): the context
and the limits as bars above the message box that fill while Claude works. Skip
this step without a word when any of these three checks says so:

```bash
claude --version   # older than 2.1.358: skip
ls "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/plugins/store/usage-bars_*.json 2>/dev/null   # a file here: already used, skip
grep -s '^show_mod_hint=' "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline.conf" | tail -n 1   # show_mod_hint=false: they asked not to hear of it again, skip
```

Otherwise ask one AskUserQuestion: "Want to try the moving bars?" with the
options **Yes, add them**, **Not now**, and **Don't mention it again**.

- **Yes, add them**: run this for them:

  ```bash
  claude plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
  ```

  If it says it can't find the plugin, run
  `claude plugin marketplace update claude-code-status-bar` and then the same
  line once more: people who added this marketplace earlier can hold an older
  list without the add-on. If it still fails, give them the line to type in
  Claude Code: `/plugin install usage-bars --marketplace briansmith80/claude-code-status-bar`

  Then tell them the rest, in these words or close to them:
  - "Start Claude Code again, then type `/bars demo` to see them move."
  - `/bars split`, `/bars above` and `/bars under` pick the place, and
    `/bars settings` opens its settings.
  - "To go back, type `/bars off`, or remove the add-on in `/plugin`. What you
    picked in its Settings tab stays in `statusline.conf`: press **Put my old
    settings back** there first."
  - Nothing in `statusline.conf` changes until they pick another place or
    something in its Settings tab.
  - Only if they have the `status-bar-agent-rows` add-on: both can be installed
    together, and while the moving bars are on they write the rows of the
    agent list. `/bars off` gives the rows back to that add-on.
- **Not now**: change nothing. The question comes again at the next run.
- **Don't mention it again**: write `show_mod_hint=false` (Step 4's rules), which
  also takes the one-week `new: moving bars` hint out of the status bar. The
  third check above then skips this step from the next run on.

---

## Appendix — full option reference

For power users who say "show me everything" or want a key the wizard didn't
cover. Every key goes in `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline.conf` as `key=value`.

### Themes & styling
- `colour_theme` — `default`, `nord`, `dracula`, `solarized`, `tokyo-night`, `catppuccin`, `matrix`, `mono`. Preview with `--demo`.
- `bar_gradient` — `true` (theme ramp, default), `false` (flat), `heat` (fixed green→red).
- `use_icons` (default true) · `icon_set` — `classic` (default) or `modern` (dir ↱, branch ⑂, lines ⇄, duration ⏱).

### Layout
- `layout` — `classic` (default), `three-line`, `stacked`.
- `line1` / `line2` / `line3`: space-separated segment tokens (override the preset, per line). **Quote values with spaces.** `""` hides a row. Tokens: `dir`, `branch`, `model`, `context`, `usage_5h`, `usage_7d`, `usage_promo`, `lines_changed`, `dirty`, `ahead_behind`, `stash`, `pr`, `duration`, `worktree`, `cost`, `cost_rate`, `vim`, `agent`, `effort`, `fast_mode`, `tokens`, `claude_status`, `update`, `mod_hint`, `activity`.
- `bar_width` (default 10) · `branch_max_length` (default unlimited) · `dir_style` — `auto` (default) / `full` / `basename` · `enable_truncation` (default true) · `max_width`.
- `use_groups` (default false) · `group_open` / `group_close` (default `[` / `]`).

### Segments (all on unless noted)
`show_directory` · `show_branch` · `show_model` · `show_context_bar` · `show_lines_changed` · `show_dirty_count` · `show_ahead_behind` · `show_stash` · `show_duration` · `show_worktree` · `show_cost` · `show_cost_rate` (off) · `show_usage_5h` · `show_usage_7d` · `show_pr` (CC 2.1.145+) · `show_tokens` (off) · `show_effort` (CC 2.1.133+) · `show_fast_mode` · `show_vim_mode` · `show_agent` · `show_activity`.

### Usage, cost & context
- `usage_label` — `countdown` (default, e.g. 2h20m) or `clock` (e.g. 2pm).
- `usage_forecast` (default true) — ▲time-to-limit warning when on track to hit a limit before reset; quiet otherwise.
- `usage_scoped` (default true) — swap the weekly bar to a per-model weekly cap ("wk:Fable") when that cap is running higher than the all-models one. Reads the OAuth usage data in the background; fail-silent where unavailable.
- `show_usage_promo` (default true) — "2x usage (9d4h)" while Anthropic runs a usage promotion for the account, nothing otherwise. Read from Claude Code's own `~/.claude.json`, no request. With custom `line1`/`line2`/`line3`, add the `usage_promo` token.
- `show_mod_hint` (default true): "new: moving bars", a quiet pointer to the optional moving bars add-on, at the end of the bar or on the row below it. Shows for one week from the first render that really printed it, only on Claude Code 2.1.358 or newer, and never once the add-on was used. It never shortens the folder path or costs another part: without room beside the bar it goes behind the activity line, or on a second row while the bar has only one. End of line 1 in `classic` and `three-line`, end of line 2 in `stacked`. With custom `line1`/`line2`/`line3`, add the `mod_hint` token. `false` = never.
- `usage_cache_seconds` (default 600) — OAuth usage refresh (fallback 5h/7d numbers on old Claude Code; the scoped-weekly data on new ones).
- `context_warn_threshold` — `auto` (within 20k tokens of auto-compact, default) or a raw % like 80.
- `auto_hide` (default true) — hide zero/empty values.

### Claude API status (status.claude.com)
- `show_claude_status` (default false): opt-in, degraded-only early-warning badge fed by the public Claude status page. Polls in the background (never on the render path) and shows nothing when Claude is healthy.
- `claude_status_min` (default `major`): `major` surfaces major + critical outages; `minor` also surfaces minor degradation and maintenance windows.
- `claude_status_cache_seconds` (default 300): background poll interval. The status page's edge cache is about 10s, so a shorter interval rarely helps.
- The badge links to status.claude.com when `pr_link=true` (the shared hyperlink toggle).

### Git performance (large / network repos)
- `git_cache_seconds` (default 5): each folder's git result is reused for N seconds by every session, then refreshed in the background, so most renders run no git. A branch switch or new file can show a few seconds late. `0` runs git on every render.
- `git_untracked` (default true) — `false` skips the untracked-file scan (faster on huge/network repos; untracked then don't count as dirty).
- `git_timeout` (default 0=off) — `N` wraps git in `timeout N` so a hung mount can't stall the render.

### Live activity line
- `activity_colour` (default true) · `activity_ttl_seconds` (default 120) · `activity_fresh_seconds` (default 45) · `activity_pulse` (off) · `activity_scanner` (off, needs `refreshInterval` ~3).
- `pr_link` (default true) — clickable OSC 8 hyperlink on the PR segment.
- `subagent_rows` (default true): false keeps Claude Code's built-in subagent rows. It counts for both add-ons that write those rows, `status-bar-agent-rows` and the moving bars.

### Updates
- `auto_update` (default false) — opt-in: download and install a newer version in the background, checked against the release's SHA256 list. Never changes an existing statusline.conf or settings.json.

## Final test

```bash
echo '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":65},"total_cost_usd":1.50}' | bash "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/statusline-command.sh"
```

Tell the user the changes take effect after the next Claude Code response.
