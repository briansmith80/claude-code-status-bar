# usage-bars

<img src="../../docs/assets/moving-bars-demo.svg" alt="The moving bars above the message box in a terminal, filling while Claude works." width="880">

Moving bars just above Claude Code's message box: how full the conversation is (`ctx`), your 5-hour limit (`5h`) and your weekly limit (`wk`). If your plan has a weekly limit for one model, that one gets a bar too (`fable`, `opus`), where there is room for four. They move when there is something to see.

Needs Claude Code 2.1.358 or newer. **Just the bars:** install this alone. **Everything:** have the status bar too, as the model, the folder, the git branch, pull requests and trouble at Claude come from there, in the terminal.

- **They fill smoothly** instead of jumping to a new number. The context goes up while Claude works, not only when it is done.
- **A shine runs along a bar when it moves**, once and only on that bar, so you see which one went up. `ctx` does it most. Switch it off with **Shine on change** in the settings tab.
- **They pulse when it is time to look.** The upright line on a limit is where an even spend would be. Go past it and the time changes: no longer when the limit resets, but `▲` and when you will run out. From 90% it pulses faster.
- **The line on `ctx` is where Claude Code compacts the conversation.** From 20k tokens before it you see `▲` and how much is left. After a compact or a `/clear` the bar drains, and shows `–` until Claude's next answer.
- **The status bar's words sit around them**, if you have the status bar: the model and its effort beside the bars, the folder, the branch and the changes under the message box, and what the chat used at the right end of that row. What the chat used stands there in grey, without the status bar's cost colours.
- **A row for what Claude is doing.** On the left what runs now and for how long. A command that ran before in this chat gets a small bar, going by how long it took the last time (`npm test ▰▰▱▱▱ 12s of about 30s`), and turns yellow when it takes clearly longer. What fails three times in a row stands there too.
- **Where the time went**, once Claude is done: `✓ Done in 4m12s: tests 2m5s, thinking 1m40s, commands 27s`. Thinking is all the time in which no tool ran, so also the writing of an answer. Turns under 10 seconds get no such list.
- **A mark for each step**, at the right end of that row (`▁▂▅✗▃`): the higher the mark, the longer the step took, and `✗` is one that failed. Point at one to see which step it was. Beside them stands what came of them since your last message: `4 files changed · 27 commands · 1 failed`. It knows of files that Claude edits with its own tools, not of those a command changes, and what failed and then went well is not counted. In a narrow window you get the names on the left instead, where they fit.
- **Warm or cold.** Claude's servers keep a chat ready for a while after each request, mostly an hour. Once Claude is done, a small clock shows how much of that is left (`◔ Warm 9m`). After that the next message has to read the whole chat again, which costs more, and the row says how much that is (`❄ Cold: your next message re-reads 170k`). A small chat, under 20k tokens, gets no such note. Switch it off with **Warm or cold** in the settings tab.
- **Keep warm, if you want it.** Off as it comes. It keeps the chat warm while you are away, for 2, 4 or 8 hours, and the clock says so (`● Warm 54m, kept till 18:10`). [How it works and what it costs](#keep-warm).
- **Emojis, if you like them.** Off as it comes. Switch on **Emojis** in the settings tab and the row gets a small picture beside its words: `💭 Thinking`, `🔬 npm test`, `🔥 Warm 54m`, `📁 4 files changed`. They look different on each computer, and an old Windows console may show empty boxes. The words stay either way.
- **Point at a bar and a small card tells you more:** when the limit resets, where an even pace would be and whether it lasts at this speed, or how much room is left before the conversation is compacted. While Claude gives you extra usage, the card of a limit says so too (`2x usage, 6d12h left`). The card of one model's weekly limit adds that what it uses also counts in your weekly limit. In the terminal the card shows in the bottom right corner of the chat, and the name of its bar lights up. Move away and it is gone, and it goes by itself once the pointer has rested for 15 seconds.
- **Click a bar and a panel opens beside the chat** with all of it at once, plus what fills your context, what this chat cost so far at API prices, and a button to compact the chat. The button asks first. Another click closes the panel.

  <img src="../../docs/assets/moving-bars-panel.svg" alt="The side panel with its three tabs: Usage, Agents and Settings." width="720">

- **Choose what you see in the panel's `Settings` tab.** Pick a look (`Usual`, `Simple` or `Full`) and a theme, or switch each part on and off yourself. The bars follow at once. See [Settings](#settings).
- **One message when a limit gets close.** At 90% a small box in the top right corner says when the limit runs out at this speed and when it resets. You get it once for each limit until that limit resets, not in every window you have open. If your terminal says which window is in front, it waits until you look.
- **They rest when nothing happens.** Once Claude is done a warning pulses for a few seconds more and then stands still.

## Install

In Claude Code:

```
/plugin install usage-bars --marketplace briansmith80/claude-code-status-bar
```

If Claude Code says it can't find the add-on, type `/plugin marketplace update claude-code-status-bar` and try again.

Then type `/bars demo`. If nothing shows, start Claude Code again.

From a shell: `claude plugin install usage-bars --marketplace briansmith80/claude-code-status-bar`

In the desktop app `/plugin` does not run: click `+` next to the message box, then **Plugins**, **Add marketplace** with `briansmith80/claude-code-status-bar`, then **Add plugin**. An install from a terminal or a shell shows in the desktop app too.

When there is a new version, `↑ 2.33.0 update` stands at the right, on top of the bars. Click it for the panel, where **Update now** updates the status bar and the moving bars. Then start Claude Code again. A chat that was open before that says so in the same place: `↑ 2.33.0 ready, restart Claude Code`. The status bar is what looks for new versions, so without it there is no notice of a new one, and in a low window the status bar tells of its own as before.

To update by hand, from a shell: `claude plugin marketplace update claude-code-status-bar`, then `claude plugin update usage-bars`, and start Claude Code again. The status bar's own `--update` does not update the add-on.

It works with or without the status bar. If you have both, you don't see the same bars twice: a bar that shows above the message box is left out of the status bar below it. Type `/bars off` and the others come back. Claude Code's own `[-]` only puts the moving bars out of sight, see [Commands](#commands). Nothing changes in your `statusline.conf` unless you pick something in the [Settings](#settings) tab or pick a place with `/bars under`, `/bars above` or `/bars split`. Three things to know:

- The `2x usage` badge moves to the card of the two limits, and to the panel. In a small window, in the classic layout or with Claude Code's mouse switched off there is no card for it, so there it stays below the bars or in the status bar.
- A weekly limit for one model (`wk:Opus`) stays in the status bar in a window that is too narrow for a fourth bar.
- With `use_groups=true` the bars below stay too.

The room they leave goes to the other parts of the status bar, such as the cost. That needs a status bar newer than 2.31.1. `bash ~/.claude/statusline-command.sh --version` tells you yours, and `--update` in its place brings it up to date.

## What you need

- **Claude Code 2.1.358 or newer.** That is the version the mod is built and tested on. An older one may refuse the whole mod, and then you see nothing of it.
- **The status bar is optional.** Without it you get the bars, the row of what Claude is doing, the card, the panel and the rows of the agent list. With it you also get its words around the bars, the weekly limit of one model, the `2x usage` note, the place under the message box and most of the settings tab.

## Above or under the message box

There are three places. Pick one with `/bars split`, `/bars above` or `/bars under`, or with **Where** in the settings tab. The choice is for a terminal with the status bar installed: only there is a status bar's row under the message box. Everywhere else the bars stand above the box.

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
| Where it works | Terminal and the desktop app's Code tab, and as still bars in VS Code | Terminal, with the status bar installed. In the classic layout the bars hold still |

Under the box every word is the status bar's own, in its own place. Only the cells of each bar are drawn again, so a bar always says what the number next to it says. Claude Code gives a mod plain text there and nothing else, which is why there is no card and no click.

## Where it shows

| Where | What you get |
|---|---|
| Terminal, fullscreen layout | The moving bars, the card when you point at one, and the panel |
| Terminal, classic layout (the usual one inside tmux, or after `/tui classic`) | The same bars, held still. `/tui fullscreen` switches to the layout where they move |
| Desktop app, Code tab | The moving bars, drawn finer, the card and the panel |
| VS Code panel | Still bars, kept up to date, and the panel with `/bars panel` |
| Desktop app's Chat and Cowork tabs, claude.ai | Nothing |
| Phone apps | No bars |

It was tried by hand on Windows, in the terminal, in the desktop app's Code tab and in VS Code.

Three bars fit in a terminal of 80 columns, a fourth from about 105. In less room the weekly bar goes first, then the context. With an API key there are no limits, so you see the context alone, from Claude's first answer on.

## Keep warm

Off as it comes. Pick 2, 4 or 8 hours with **Keep warm** in the settings tab, and a chat you leave open stays warm for at least that long after you last used it. Your next message is then cheap, also after lunch.

**How:** about five minutes before the chat goes cold, the add-on asks Claude a hidden question over the same chat: reply with the single word ok. That makes the chat warm for another hour. You don't see it in the chat, and it can't use any tools.

**What it costs:** each question normally reads your chat once at the cheap rate, about a tenth of the normal price at Anthropic's API prices, and that is about once an hour. Coming back to a cold chat costs about twice the normal price for all of it. So if you do come back, it is nearly always cheaper. If you don't, you spent a little for nothing. How much of a plan's limits it takes is not published.

Good to know:

- It counts in every chat you have open, so ten open chats are about ten questions an hour. Close what you don't need.
- A question while you are away can start a new 5-hour window.
- Each message of yours starts the hours anew. When they are over, the chat goes cold as usual.
- It pauses while a limit stands at 90% or more, and with `/bars off`.
- It does nothing for a small chat (under 20k tokens), or where Claude's servers keep a chat for five minutes only, as so many questions would cost more than they save.
- It does nothing while Claude waits for your answer to a question or a permission: in the middle of a turn such a question costs nearly the full price. So answer that first.
- It does not ask after you picked another model, as the new one has nothing kept yet.
- A question can still cost the full price once, for example after you changed the effort. Then it stops until your next message. One that fails is tried three times.
- When the computer sleeps past the hour, the chat goes cold. It is not warmed up again, as that would cost the full price.

## The agent list

When Claude starts agents, Claude Code lists them under the message box, one row each. While the moving bars are on, they write those rows in their own look:

```
◯ Count files slowly      Haiku  25s  75k ctx  $0.03
◯ Read the changelog top  Haiku  25s  170k ctx  $0.41
```

- The name, the model, how long it has run, how much is in its context, and what it cost so far. There is no tok/s and no sparkline. The context takes the colour of a bar that fills up: from half full, and again from four fifths.
- An agent that is done gets a `✓`, one that failed or was stopped a `✗`. Its row no longer tells a time.
- The cost follows the status bar's own switch for the cost.
- In a narrow row the cost goes first, then the model, the context and the time. The name is cut last.
- The line above the message box only counts agents that have a row there (`⚒ 2 agents`). Where there is no list, it also names them. Once they are all over it says so (`⚒ 2 agents done`) until your next message.
- **Point at the agents in that line** for a small card: what each one is doing, its model, how full its context is and what it cost.
- **Click them**, or type `/bars agents`, for the panel's `Agents` tab. It has the same for each agent, the ones that are done too, and a button to open an agent's own chat. What you type while you are there goes to that agent. The tab has a button to go back.
- **Don't want the list twice?** Switch **Agent list** off in the settings tab (`bars_agent_list=false`) and it no longer shows under the message box. Its keys go with it. The panel's `Agents` tab still has them all. The list stays while the line above the box is off, put away or has no room, and while the bars are under the box, so your agents always show somewhere.
- The list, its bullets and its keys stay Claude Code's own. So does the row when you switch **Agent list in my colours** off in the settings tab, or set `subagent_rows=false`.
- You can have the `status-bar-agent-rows` add-on too: both can be installed together. While the moving bars are on, they write the rows, so that add-on's rows with tok/s can't show at the same time. `/bars off` gives the rows back to that add-on. **Agent list in my colours** off, or `subagent_rows=false`, gives them back to Claude Code, as that switch counts for both add-ons.

## Commands

| Type | What happens |
|---|---|
| `/bars on` | Shows the bars |
| `/bars still` | Shows them without the shine and the pulse |
| `/bars off` | Hides them and stops the message: here, in your other open chats within a minute, and in your next sessions |
| `/bars under` | Legacy place: the bars move inside the status bar, under the message box. Nothing is drawn above it, and there are no cards or clicks. Needs the status bar |
| `/bars above` | New mod: everything above the message box, the bars, the status bar's words and what Claude is doing. Needs the status bar |
| `/bars split` | What you start with: the bars above the message box, the folder and the numbers under it. Needs the status bar |
| `/bars panel` | Opens the panel, or closes it. In a window under 144 columns a click can't open it, but this can |
| `/bars agents` | Opens the panel on its `Agents` tab |
| `/bars settings` | Opens the panel on its `Settings` tab |
| `/bars demo` | Plays 24 seconds of made-up numbers with the message near the end, in the terminal and the desktop app's Code tab |

`/bars` by itself tells you whether the bars are on, still or off. It lists these words too, or says how to get the bars back when the `[-]` has hidden them.

`/bars under` answers with the way back: "The bars now move in the legacy status bar, under the message box. /bars split or /bars above brings the new mod back."

Without the status bar there is one place only, above the message box. `/bars under`, `/bars above` and `/bars split` then tell you that the status bar is not installed, and change nothing.

The `[-]` beside the bars is Claude Code's own button to hide them. Press `Ctrl+X` and then `Ctrl+A` to get them back. `/bars` tells you so too when they are hidden. While they are hidden the status bar stays as short as it was: its own bars do not come back. For bars under the message box, use `/bars under`.

If less motion is asked for on your computer or in Claude Code, the bars hold still by themselves. They also rest while their window is not in front, if your terminal says so.

## Settings

Click a bar and then `Settings`, or type `/bars settings`. The first page has what most people change:

- **Look**, **Theme** and **Where** the bars are.
- **Limit times**: the time left (`2h20m`) or when it resets (`2pm`).
- **Bar colours**: those of the theme, green to red, or one colour.
- **Keep warm**: off, or for 2, 4 or 8 hours. [What it does and costs](#keep-warm).
- A switch each for the three bars, the folder and the git branch, the row of Claude's work, warm or cold, the emojis, the agent list, the time and the cost of the chat, and Claude status.

**More settings** opens the rest below that: a switch for every other part, how the folder is written, the icons, the run-out warning (`▲1h20m`), how much trouble at Claude you want to hear of, and whether the status bar updates by itself. In a low window, scroll down in the panel.

Good to know:

- These are the settings of the status bar itself, so they count for the bars above, for the status bar below and in all your chats. The bars above follow at once. A part of the status bar that you switch on shows the next time the status bar runs, within a minute with the usual settings.
- `Usual` is how it comes. `Simple` is one row: the model, its effort and the bars. News still shows below it when there is any, such as an outage at Claude or an update of the status bar. `Full` shows every part. No look touches **Claude status**, **Emojis**, **Keep warm** or **Update by itself**: those are off until you switch them on yourself.
- **Claude status** warns you of trouble at Claude, and shows nothing while all is well. The status bar then asks the public page `status.claude.com` every few minutes, and sends nothing about you. It is off until you switch it on.
- The tokens, time and cost of the chat stand on the right, next to the folder, and in the panel. Switch each of them on or off, or switch off **Also next to the folder** to have them in the panel only. `Simple` does just that. With the bars under the message box that switch is called **Also in the status bar** and does the same there.
- What you pick goes into a few lines of its own at the end of `statusline.conf`. Your own lines stay as they are, and the ones at the end win. Before the first change you get a copy next to it, `statusline.conf.before-settings`.
- **Undo** takes back your last change, unless another chat has changed something since, and **Put my old settings back** takes those lines out again.
- Nine settings are only known to the moving bars: `bars_shine`, for the shine, `bars_warm`, for the warm or cold note, `bars_keep_warm`, for how many hours a chat is kept warm (`off`, `2`, `4` or `8`), `bars_emoji`, for the emojis, `bars_agent_list`, for the list of agents under the message box, `show_tool_counts`, for the files, commands and failures next to the marks, `show_chat_above`, for the numbers next to the folder, `bars_under`, for the place under the message box, and `words_under`, for `/bars split`. The status bar itself takes no notice of them.
- The parts and their order in a line can't be moved here. `/claude-code-status-bar:configure` and `line1`, `line2` and `line3` in `statusline.conf` do that.
- You only get a switch for the limits that your account has, once Claude has answered for the first time.
- **Agent list in my colours** is for the rows of the agent list under the message box. It is no part of a look: `Simple` and `Full` leave it as it is.
- Without the status bar, in the desktop app and in VS Code you only see the switches that change something there.

## Turning it off

To go back, type `/bars off`, or remove the add-on in `/plugin`. What you picked in its Settings tab stays in `statusline.conf`: press **Put my old settings back** there first.

| To do this | Do that |
|---|---|
| Hide the bars for now | `/bars off`. The status bar gets back the parts that stood above the message box. `/bars on` shows them again |
| Switch the mod off | `/plugin`, pick `usage-bars`, then disable or uninstall. The status bar gets those parts back too |

`/bars off` counts in every chat: here at once, in your other open chats within a minute, and in the ones you open later. `/bars on` and `/bars still` travel the same way.

What can stay behind after an uninstall:

- **The lines you picked in the settings tab.** They are the status bar's own settings, in a marked block at the end of `statusline.conf`, so they keep counting: a part you switched off there stays off. Press **Put my old settings back** before you uninstall, or delete the lines from `# >>> Picked in the settings tab` to `# <<< Without these lines` yourself.
- **`statusline.conf.before-settings`**, the copy of your settings from before the first change. Delete it when you don't need it.
- **The mod's own small file** with your last limits and your `/bars` choice. Claude Code keeps it for the mod, and may leave it where it is. On Claude Code 2.1.358 it is `plugins/store/usage-bars*.json` in Claude Code's folder (`~/.claude`), and it is safe to delete.
- **The marketplace entry.** Once you use no add-on from this repository, `claude plugin marketplace remove claude-code-status-bar` from a shell takes it out.

## What it reads and changes

Nothing about you is sent anywhere, and it never reads your login. The one thing that asks Claude something is **Keep warm**, when you switch it on.

- **It reads** what Claude Code tells every mod about the chat: the limits, the context and the cost. It is also told when you send a message, to take the note about finished agents away, and does nothing with your words. From the status bar's folder it reads `statusline.conf` and four small files the status bar writes there: its version, the newest version it found, the extra usage note and the limits it asked for. It also reads the status bar's own line, to move its words, the list of agents Claude started, to write their rows, and a few variables: your home folder, `CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_GIT_BASH_PATH`, `NO_COLOR` and Claude Code's two mouse switches.
- **It hears each tool call**, and when a shell command starts and ends, to show what Claude is doing: the name of the tool and a few words about it, such as a file's name. It also remembers how long a command took and whether it failed. It keeps all that for this chat only and writes it nowhere. Of a shell command it shows 30 letters at most, and what looks like a password or a token in it is shown as `***`. That catches the usual ways to write one, not every way.
- **It writes `statusline.conf`**, and only when you pick something in the settings tab or type `/bars under`, `/bars above` or `/bars split`. Your own lines are never touched.
- **It tells the status bar which parts stand above the message box**, so the status bar leaves them out. For that it sets one variable, `STATUSLINE_ABOVE`, with the chat's id and the names of those parts. Programs that Claude Code starts in that chat can see it. It is gone when the chat ends.
- **It keeps one small file of its own**, through Claude Code: your last limits, which of them it told you about and your `/bars` choice. The file is there from the first time the mod loads. The status bar looks for it, and stops pointing at the moving bars once it is there.
- **It can ask Claude a hidden question**, only when you switch on **Keep warm**. About once an hour Claude Code then sends this chat to Claude once more, the same way and to the same place as your own messages, with one line after it. The answer is thrown away.
- **It can compact the chat**, only when you press the button in the panel and say yes.
- **It can update**, only when you press **Update now** in the panel. It then runs the status bar's own `--update`, which checks what it downloads against `SHA256SUMS` (and says so when it can't), and Claude Code's `claude plugin marketplace update` and `claude plugin update` for itself, which that list does not cover. Both download from GitHub. On Windows it asks `git` where Git Bash is. It starts no other program.

## Where the numbers come from

From Claude Code itself, so there is no extra login and nothing is sent anywhere for them. Only the weekly limit of one model comes from the status bar, as Claude Code doesn't tell a mod about it. The mod keeps your last limits, which of them it told you about and your `/bars` choice in its own file on your computer, so that all your sessions show the same. The context counts against the size where Claude Code compacts, as `/context` does, which is often smaller than the full window of the model. The maths for the limits is the status bar's own. The colours follow `colour_theme` and `bar_gradient` in `statusline.conf`, and the words after a bar follow `usage_label`, `usage_forecast` and `context_warn_threshold`. With the forecast off, the card and the 90% message still say whether a limit lasts. An open session that has been idle picks up newer limits from your other sessions within a minute.

## What it doesn't do

- It knows of extra usage and of the weekly limit of one model from the status bar, so without that installed it can't tell you. `show_usage_promo=false` turns it off in both.

## Try a copy from disk

```
claude plugin validate mods/moving-bars
claude plugin test mods/moving-bars
claude --plugin-dir mods/moving-bars
```

## Licence

MIT. See [LICENSE](LICENSE).
