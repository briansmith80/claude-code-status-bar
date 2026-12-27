# usage-pulse

A moving usage bar that sits just above Claude Code's message box. It shows your 5-hour and weekly limits, and it moves when there is something to see.

- **It fills smoothly** instead of jumping to a new number.
- **A shine runs along it** while Claude works.
- **It pulses when you are over an even pace.** The upright line is where an even spend would be. Go past it and the time changes: no longer when the limit resets, but `▲` and when you will run out.
- **It pulses faster from 90%.**
- **It rests when nothing happens.** Once Claude is done it pulses for a few seconds more and then stands still.

The numbers come from Claude Code itself, so there is no extra login and nothing is sent anywhere. The maths is the status bar's own. It follows `colour_theme` and `bar_gradient` in `statusline.conf`, and works without the status bar too. An open session that has been idle picks up newer numbers from your other sessions within a minute.

## Where it shows

| Where | What you get |
|---|---|
| Terminal, fullscreen layout | The moving bar |
| Terminal, classic layout | The same bar, held still |
| Desktop app, Code tab | The moving bar, drawn finer |
| VS Code panel | A still bar, updated every minute |
| Desktop Chat and Cowork tabs, claude.ai, phones | Nothing: mods can't draw there |

It shows nothing until Claude Code knows your limits, and nothing at all with an API key, which has none.

## Commands

| Type | What happens |
|---|---|
| `/pulse on` | Shows the bar |
| `/pulse still` | Shows it without the shine and the pulse |
| `/pulse off` | Hides it, also in your next sessions |
| `/pulse demo` | Plays 24 seconds of made-up numbers, in the terminal and the desktop app |

If less motion is asked for on your computer or in Claude Code, the bar holds still by itself. It also rests while its window is not in front, if your terminal says so.

## What it doesn't do

- Some plans have a weekly limit for one model. The status bar shows that one when it runs out first. This bar only knows the weekly limit for all models, so there the two can differ.
- `usage_label` and `usage_forecast` in `statusline.conf` have no effect here.

## Try a copy from disk

```
claude plugin validate mods/usage-pulse
claude plugin test mods/usage-pulse
claude --plugin-dir mods/usage-pulse
```
