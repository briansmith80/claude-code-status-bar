# usage-pulse

A moving usage bar that sits just above Claude Code's message box. It shows your 5-hour and weekly limits, and it moves when there is something to see.

- **It fills smoothly** instead of jumping to a new number.
- **A shine runs along it** while Claude works.
- **It pulses when you are over an even pace.** The pink line is where an even spend would be. Go past it and the time changes from "resets in" to `▲` "runs out in".
- **It pulses faster from 90%.**

The numbers come from Claude Code itself, so there is no extra login and nothing is sent anywhere. The maths is the status bar's own, so the two always agree. It follows `colour_theme` and `bar_gradient` in `statusline.conf`, and works without the status bar too.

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
| `/pulse demo` | Plays 24 seconds of made-up numbers |

If less motion is asked for on your computer or in Claude Code, the bar holds still by itself. It also rests while its window is not in front.

## Try a copy from disk

```
claude plugin validate mods/usage-pulse
claude plugin test mods/usage-pulse
claude --plugin-dir mods/usage-pulse
```
