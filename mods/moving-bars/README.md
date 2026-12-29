# status-bar-moving-bars

Moving bars just above Claude Code's message box: how full the conversation is (`ctx`), your 5-hour limit (`5h`) and your weekly limit (`wk`). If your plan has a weekly limit for one model, that one gets a bar too (`fable`, `opus`), where there is room for four. They move when there is something to see.

Needs Claude Code 2.1.358 or newer. The status bar is not needed, but the two work together.

- **They fill smoothly** instead of jumping to a new number. The context goes up while Claude works, not only when it is done.
- **A shine runs along them** while Claude works.
- **They pulse when it is time to look.** The upright line on a limit is where an even spend would be. Go past it and the time changes: no longer when the limit resets, but `▲` and when you will run out. From 90% it pulses faster.
- **The line on `ctx` is where Claude Code compacts the conversation.** From 20k tokens before it you see `▲` and how much is left. After a compact or a `/clear` the bar drains, and shows `–` until Claude's next answer.
- **The status bar's words sit around them**, if you have the status bar: the model and its effort beside the bars, the folder, branch and changes under them, and what the chat used on the right.
- **A row for what Claude is doing:** the tool it is using now and for how long, a mark for each of its last steps, and how often it used each tool.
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

## What you need

- **Claude Code 2.1.358 or newer.** That is the version the mod is built and tested on. An older one may refuse the whole mod, and then you see nothing of it.
- **The status bar is optional.** Without it you get the bars, the row of what Claude is doing, the card and the panel. With it you also get its words around the bars, the weekly limit of one model, the `2x usage` note, the place under the message box and most of the settings tab.

## Above or under the message box

There are three places. Pick one with `/bars split`, `/bars above` or `/bars under`, or with **Where** in the settings tab.

**Split is the usual one** when you have the status bar: the bars are above the message box, and the folder, the branch and the chat's numbers stand under it, in the status bar's row. Claude Code keeps that row in the fullscreen layout even when it is empty, so split uses it and the bars take one row less. Without the status bar there are only the bars, above the box.

The other two put everything in one place:

| | Above the box (new mod) | Under the box (legacy bar) |
|---|---|---|
| What you see | The mod's own rows above the message box | The status bar where it always was, with its bars moving |
| Smooth fill, shine and pulse | Yes | Yes |
| Card when you point at a bar | Yes | No |
| Click a bar to open the panel | Yes | No, type `/bars panel` |
| Message when a limit gets close | Yes | Yes |
| Settings tab | Yes | Yes |
| Where it works | Terminal and desktop app | Terminal, with the status bar installed. In the classic layout the bars hold still |

Under the box every word is the status bar's own, in its own place. Only the cells of each bar are drawn again, so a bar always says what the number next to it says. Claude Code gives a mod plain text there and nothing else, which is why there is no card and no click.

## Where it shows

| Where | What you get |
|---|---|
| Terminal, fullscreen layout | The moving bars, the card when you point at one, and the panel |
| Terminal, classic layout | The same bars, held still |
| Desktop app, Code tab | The moving bars, drawn finer, the card and the panel |
| VS Code panel | Still bars, kept up to date, and the panel with `/bars panel` |
| Desktop Chat and Cowork tabs, claude.ai, phones | Nothing: mods can't draw there |

The first three fit in a terminal of 80 columns, a fourth from about 105. In less room the weekly bar goes first, then the context. With an API key there are no limits, so you see the context alone, from Claude's first answer on.

## The agent list

When Claude starts agents, Claude Code lists them under the message box, one row each. The moving bars write those rows in their own colours:

```
◯ Count files slowly      Haiku  25s  75k ctx  $0.03
◯ Read the changelog top  Haiku  25s  170k ctx  $0.41
```

- The name, the model, how long it has run, how much is in its context, and what it cost so far. The context takes the colour of a bar that fills up: from half full, and again from four fifths.
- The cost follows the status bar's own switch for the cost.
- In a narrow row the cost goes first, then the model, the context and the time. The name is cut last.
- An agent that has a row there is not told a second time in the line above the message box.
- The list, its bullets and its keys stay Claude Code's own. So does the row when you switch **Agent rows** off in the settings tab, or set `subagent_rows=false`.
- If you also have the `status-bar-agent-rows` add-on, the moving bars write the rows while they are on. With `/bars off` that add-on writes them again.

## Commands

| Type | What happens |
|---|---|
| `/bars on` | Shows the bars |
| `/bars still` | Shows them without the shine and the pulse |
| `/bars off` | Hides them and stops the message: here, in your other open chats within a minute, and in your next sessions |
| `/bars under` | Legacy place: the bars move inside the status bar, under the message box. Nothing is drawn above it, and there are no cards or clicks. Needs the status bar |
| `/bars above` | New mod: the bars go back above the message box |
| `/bars split` | The bars above the message box, the folder and the numbers under it |
| `/bars panel` | Opens the panel, or closes it. In a window under 144 columns a click can't open it, but this can |
| `/bars settings` | Opens the panel on its `Settings` tab |
| `/bars demo` | Plays 24 seconds of made-up numbers with the message near the end, in the terminal and the desktop app |

The `[-]` beside the bars is Claude Code's own button to hide them. Press `Ctrl+X` and then `Ctrl+A` to get them back. `/bars` tells you so too when they are hidden. While they are hidden the status bar stays as short as it was: its own bars do not come back. For bars under the message box, use `/bars under`.

If less motion is asked for on your computer or in Claude Code, the bars hold still by themselves. They also rest while their window is not in front, if your terminal says so.

## Settings

Click a bar and then `Settings`, or type `/bars settings`. In a low window, scroll down in the panel for the rest.

- These are the settings of the status bar itself, so they count for the bars above, for the status bar below and in all your chats. The bars above follow at once. A part of the status bar that you switch on shows the next time the status bar runs, within a minute with the usual settings.
- `Simple` is one row: the model, its effort and the bars. News still shows below it when there is any, such as an outage at Claude or an update of the status bar. `Full` shows everything in the list.
- The tokens, time and cost of the chat stand on the right, next to the folder, and in the panel. Switch each of them on or off, or switch off **Also next to the folder** to have them in the panel only. `Simple` does just that. With the bars under the message box that switch is called **Also in the status bar** and does the same there.
- What you pick goes into a few lines of its own at the end of `statusline.conf`. Your own lines stay as they are, and the ones at the end win. Before the first change you get a copy next to it, `statusline.conf.before-settings`.
- **Undo** takes back your last change, unless another chat has changed something since, and **Put my old settings back** takes those lines out again.
- Four settings are only known to the moving bars: `show_tool_counts`, for the list of how often each tool was used, `show_chat_above`, for the numbers next to the folder, `bars_under`, for the place under the message box, and `words_under`, for `/bars split`. The status bar itself takes no notice of them.
- The parts and their order in a line can't be moved here. `/claude-code-status-bar:configure` and `line1`, `line2` and `line3` in `statusline.conf` do that.
- You only get a switch for the limits that your account has, once Claude has answered for the first time.
- **Agent rows** is for the rows of the agent list under the message box. It is no part of a look: `Simple` and `Full` leave it as it is.
- Without the status bar, in the desktop app and in VS Code you only see the switches that change something there.

## Turning it off

| To do this | Do that |
|---|---|
| Hide the bars for now | `/bars off`. The status bar gets all its parts back. `/bars on` shows them again |
| Switch the mod off | `/plugin`, pick `status-bar-moving-bars`, then disable or uninstall. The status bar gets its parts back |

`/bars off` counts in every chat: here at once, in your other open chats within a minute, and in the ones you open later. `/bars on` and `/bars still` travel the same way.

What stays behind after an uninstall:

- **The lines you picked in the settings tab.** They are the status bar's own settings, in a marked block at the end of `statusline.conf`, so they keep counting. Press **Put my old settings back** before you uninstall, or delete the lines from `# >>> Picked in the settings tab` to `# <<< Without these lines` yourself.
- **`statusline.conf.before-settings`**, the copy of your settings from before the first change. Delete it when you don't need it.
- **The mod's own small file** with your last limits and your `/bars` choice, which Claude Code keeps for it.

## What it reads and changes

Nothing is sent anywhere, and it never reads your login.

- **It reads** what Claude Code tells every mod about the chat: the limits, the context and the cost. From the status bar's folder it reads `statusline.conf` and three small files the status bar writes there: its version, the extra usage note and the limits it asked for.
- **It hears each tool call** to show what Claude is doing: the name of the tool and a few words about it, such as a file's name. It keeps them for this chat only and writes them nowhere. Of a shell command it shows 30 letters at most, and what looks like a password or a token in it is shown as `***`. That catches the usual ways to write one, not every way.
- **It writes `statusline.conf`**, and only when you pick something in the settings tab or type `/bars under`, `/bars above` or `/bars split`. Your own lines are never touched.
- **It tells the status bar which parts stand above the message box**, so the status bar leaves them out. That is one word passed along inside Claude Code, and it is gone when the chat ends.
- **It can compact the chat**, only when you press the button in the panel and say yes.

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
