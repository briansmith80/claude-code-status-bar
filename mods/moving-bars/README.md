# status-bar-moving-bars

Three moving bars just above Claude Code's message box: how full the conversation is (`ctx`), your 5-hour limit (`5h`) and your weekly limit (`wk`). They move when there is something to see.

- **They fill smoothly** instead of jumping to a new number. The context goes up while Claude works, not only when it is done.
- **A shine runs along them** while Claude works.
- **They pulse when it is time to look.** The upright line on a limit is where an even spend would be. Go past it and the time changes: no longer when the limit resets, but `▲` and when you will run out. From 90% it pulses faster.
- **The line on `ctx` is where Claude Code compacts the conversation.** From 20k tokens before it you see `▲` and how much is left. After a compact or a `/clear` the bar drains, and shows `–` until Claude's next answer.
- **Point at a bar and a small card tells you more:** when the limit resets, where an even pace would be and whether it lasts at this speed, or how much room is left before the conversation is compacted. While Claude gives you extra usage, the card of a limit says so too (`2x usage, 6d12h left`). In the terminal the card shows in the bottom right corner of the chat, and the name of its bar lights up. Move away and it is gone.
- **While Claude gives you extra usage, a green frame stands round the two limits** with what you get and for how long. Two lights run round it for ten seconds, and then only while Claude works. It takes one more row and a little room at the sides. Where that would cost a bar you get the bars without it, as in a window of 80 columns with all three. `/bars still` stops the lights, and `show_usage_promo=false` in `statusline.conf` takes the frame away. For now it only shows in the terminal's fullscreen layout.
- **Click a bar and a panel opens beside the chat** with all of it at once, plus what fills your context, what this chat cost so far at API prices, and a button to compact the chat. The button asks first. Another click closes the panel.
- **One message when a limit gets close.** At 90% a small box in the top right corner says when the limit runs out at this speed and when it resets. You get it once for each 5 hours and once for each week, not in every window you have open. If your terminal says which window is in front, it waits until you look.
- **They rest when nothing happens.** Once Claude is done a warning pulses for a few seconds more and then stands still.

## Install

In Claude Code:

```
/plugin install status-bar-moving-bars --marketplace briansmith80/claude-code-status-bar
```

In the desktop app: `+` next to the message box, **Plugins**, **Add marketplace**, type `briansmith80/claude-code-status-bar`, then add `status-bar-moving-bars`.

It works with or without the status bar. If you have both, you don't see the same bars twice: a bar that shows above the message box is left out of the status bar below it. Hide the moving bars and the others come back. Nothing changes in your `statusline.conf`. Three things to know:

- The `2x usage` badge moves to the card of the two limits, and to the panel. In a small window, in the classic layout or with Claude Code's mouse switched off there is no card for it, so there it stays in the status bar.
- A weekly limit for one model (`wk:Opus`) stays in the status bar, because the moving bars don't have that one.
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

All three fit in a terminal of 80 columns. In less room the weekly bar goes first, then the context. With an API key there are no limits, so you see the context alone, from Claude's first answer on.

## Commands

| Type | What happens |
|---|---|
| `/bars on` | Shows the bars |
| `/bars still` | Shows them without the shine, the pulse and the lights |
| `/bars off` | Hides them and stops the message, here and in your next sessions |
| `/bars panel` | Opens the panel, or closes it. In a window under 144 columns a click can't open it, but this can |
| `/bars demo` | Plays 24 seconds of made-up numbers with the message near the end, in the terminal and the desktop app |

The `[-]` beside the bars is Claude Code's own button to hide them. Press `Ctrl+X` and then `Ctrl+A` to get them back. `/bars` tells you so too when they are hidden.

If less motion is asked for on your computer or in Claude Code, the bars hold still by themselves. They also rest while their window is not in front, if your terminal says so.

## Where the numbers come from

From Claude Code itself, so there is no extra login and nothing is sent anywhere. The mod keeps your last limits, which of them it told you about and your `/bars` choice in its own file on your computer, so that all your sessions show the same. The context counts against the size where Claude Code compacts, as `/context` does, which is often smaller than the full window of the model. The maths for the limits is the status bar's own. The colours follow `colour_theme` and `bar_gradient` in `statusline.conf`. An open session that has been idle picks up newer limits from your other sessions within a minute.

## What it doesn't do

- Some plans have a weekly limit for one model. The status bar shows that one when it runs out first. This one only knows the weekly limit for all models, so there the two can differ.
- It knows of extra usage from the status bar, so without that installed it can't tell you. `show_usage_promo=false` turns it off in both.
- `usage_label`, `usage_forecast` and `context_warn_threshold` in `statusline.conf` have no effect here.

## Try a copy from disk

```
claude plugin validate mods/moving-bars
claude plugin test mods/moving-bars
claude --plugin-dir mods/moving-bars
```
