# status-bar-agent-rows

An add-on for Claude Code that restyles the rows of its agent list and adds live numbers to them. This page holds the install lines and how the rows work. It belongs to [claude-code-status-bar](../../README.md#subagent-status-line), and works with or without the status bar.

```
⚒ Audit the usage parsing code  1m24s · 12.4k tok · 354 tok/s ▄▅▆▇▇▆█
✓ Verify the rate-limit fix     3m2s · 48.1k tok
✗ security review               41s · 2k tok
```

## Install

In Claude Code 2.1.326 or later:

```
/plugin marketplace add briansmith80/claude-code-status-bar
/plugin install status-bar-agent-rows@claude-code-status-bar
```

To update it later, from a shell: `claude plugin marketplace update claude-code-status-bar`, then `claude plugin update status-bar-agent-rows`, and start Claude Code again.

## With the moving bars

With the [moving bars](../moving-bars/README.md) on, they write the rows of Claude Code's agent list in their own look: name, model, time, context and cost (no tok/s, no sparkline). `/bars off` gives the rows back to this add-on. **Agent rows** off in the moving bars' Settings tab, or `subagent_rows=false` in `statusline.conf`, gives them back to Claude Code: that switch counts for both add-ons. Both add-ons can be installed together.

## How the subagent rows work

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

## Try a copy from disk

```
claude plugin validate mods/agent-rows
claude plugin test mods/agent-rows
```
