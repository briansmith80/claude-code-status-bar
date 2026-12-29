# status-bar-moving-bars

Moving bars just above Claude Code's message box: how full the conversation is (`ctx`), your 5-hour limit (`5h`) and your weekly limit (`wk`). If your plan has a weekly limit for one model, that one gets a bar too (`fable`, `opus`), where there is room for four. They move when there is something to see.

- **They fill smoothly** instead of jumping to a new number. The context goes up while Claude works, not only when it is done.
- **A shine runs along them** while Claude works.
- **They pulse when it is time to look.** The upright line on a limit is where an even spend would be. Go past it and the time changes: no longer when the limit resets, but `▲` and when you will run out. From 90% it pulses faster.
- **The line on `ctx` is where Claude Code compacts the conversation.** From 20k tokens before it you see `▲` and how much is left. After a compact or a `/clear` the bar drains, and shows `–` until Claude's next answer.
- **Point at a bar and a small card tells you more:** when the limit resets, where an even pace would be and whether it lasts at this speed, or how much room is left before the conversation is compacted. While Claude gives you extra usage, the card of a limit says so too (`2x usage, 6d12h left`). In the terminal the card shows in the bottom right corner of the chat, and the name of its bar lights up. Move away and it is gone.
- **Click a bar and a panel opens beside the chat** with all of it at once, plus what fills your context, what this chat cost so far at API prices, and a button to compact the chat. The button asks first. Another click closes the panel.
- **Choose what you see in the panel's `Settings` tab.** Pick a look (`Simple` or `Full`) and a theme, or switch each part on and off yourself. The bars follow at once. See [Settings](#settings).
- **One message when a limit gets close.** At 90% a small box in the top right corner says when the limit runs out at this speed and when it resets. You get it once for each limit until that limit resets, not in every window you have open. If your terminal says which window is in front, it waits until you look.
- **They rest when nothing happens.** Once Claude is done a warning pulses for a few seconds more and then stands still.

## Install

In Claude Code:

```
/plugin install status-bar-moving-bars --marketplace briansmith80/claude-code-status-bar
```

In the desktop app: `+` next to the message box, **Plugins**, **Add marketplace**, type `briansmith80/claude-code-status-bar`, then add `status-bar-moving-bars`.

It works with or without the status bar. If you have both, you don't see the same bars twice: a bar that shows above the message box is left out of the status bar below it. Hide the moving bars and the others come back. Nothing changes in your `statusline.conf` unless you pick something in the [Settings](#settings) tab. Three things to know:

- The `2x usage` badge moves to the card of the two limits, and to the panel. In a small window, in the classic layout or with Claude Code's mouse switched off there is no card for it, so there it stays below the bars or in the status bar.
- A weekly limit for one model (`wk:Opus`) stays in the status bar in a window that is too narrow for a fourth bar.
- With `use_groups=true` the bars below stay too.

The room they leave goes to the other parts of the status bar, such as the cost. That needs a status bar newer than 2.31.1.

## Where it shows

| Where | What you get |
|---|---|
| Terminal, fullscreen layout | The moving bars, the card when you point at one, and the panel |
| Terminal, classic layout | The same bars, held still |
| Desktop app, Code tab | The moving bars, drawn finer, the card and the panel |
| VS Code panel | Still bars, kept up to date, and the panel with `/bars panel` |
| Desktop Chat and Cowork tabs, claude.ai, phones | Nothing: mods can't draw there |

The first three fit in a terminal of 80 columns, a fourth from about 105. In less room the weekly bar goes first, then the context. With an API key there are no limits, so you see the context alone, from Claude's first answer on.

## Commands

| Type | What happens |
|---|---|
| `/bars on` | Shows the bars |
| `/bars still` | Shows them without the shine and the pulse |
| `/bars off` | Hides them and stops the message, here and in your next sessions |
| `/bars under` | Legacy place: the bars move inside the status bar, under the message box. Nothing is drawn above it, and there are no cards or clicks. Needs the status bar |
| `/bars above` | New mod: the bars go back above the message box |
| `/bars panel` | Opens the panel, or closes it. In a window under 144 columns a click can't open it, but this can |
| `/bars settings` | Opens the panel on its `Settings` tab |
| `/bars demo` | Plays 24 seconds of made-up numbers with the message near the end, in the terminal and the desktop app |

The `[-]` beside the bars is Claude Code's own button to hide them. Press `Ctrl+X` and then `Ctrl+A` to get them back. `/bars` tells you so too when they are hidden.

If less motion is asked for on your computer or in Claude Code, the bars hold still by themselves. They also rest while their window is not in front, if your terminal says so.

## Settings

Click a bar and then `Settings`, or type `/bars settings`. In a low window, scroll down in the panel for the rest.

- These are the settings of the status bar itself, so they count for the bars above, for the status bar below and in all your chats. The bars above follow at once. A part of the status bar that you switch on shows the next time the status bar runs, within a minute with the usual settings.
- `Simple` is one row: the model, its effort and the bars. News still shows below it when there is any, such as an outage at Claude or an update of the status bar. `Full` shows everything in the list.
- The tokens, time and cost of the chat stand on the right, next to the folder, and in the panel. Switch each of them on or off, or switch off **Also next to the folder** to have them in the panel only. `Simple` does just that.
- What you pick goes into a few lines of its own at the end of `statusline.conf`. Your own lines stay as they are, and the ones at the end win. Before the first change you get a copy next to it, `statusline.conf.before-settings`.
- **Undo** takes back your last change, unless another chat has changed something since, and **Put my old settings back** takes those lines out again.
- Two settings are only known to the moving bars: `show_tool_counts`, for the list of how often each tool was used, and `show_chat_above`, for the numbers next to the folder.
- The parts and their order in a line can't be moved here. `/claude-code-status-bar:configure` and `line1`, `line2` and `line3` in `statusline.conf` do that.
- You only get a switch for the limits that your account has, once Claude has answered for the first time.
- Without the status bar, in the desktop app and in VS Code you only see the switches that change something there.

## Where the numbers come from

From Claude Code itself, so there is no extra login and nothing is sent anywhere. Only the weekly limit of one model comes from the status bar, as Claude Code doesn't tell a mod about it. The mod keeps your last limits, which of them it told you about and your `/bars` choice in its own file on your computer, so that all your sessions show the same. The context counts against the size where Claude Code compacts, as `/context` does, which is often smaller than the full window of the model. The maths for the limits is the status bar's own. The colours follow `colour_theme` and `bar_gradient` in `statusline.conf`. An open session that has been idle picks up newer limits from your other sessions within a minute.

## What it doesn't do

- It knows of extra usage and of the weekly limit of one model from the status bar, so without that installed it can't tell you. `show_usage_promo=false` turns it off in both.
- `usage_label`, `usage_forecast` and `context_warn_threshold` in `statusline.conf` have no effect here.

## Try a copy from disk

```
claude plugin validate mods/moving-bars
claude plugin test mods/moving-bars
claude --plugin-dir mods/moving-bars
```
