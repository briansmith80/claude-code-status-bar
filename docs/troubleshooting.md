# Troubleshooting

Every problem we know an answer to, for the status bar and for the moving bars. The most common ones are also in the [README](../README.md#troubleshooting).

## The status bar

- **The bar doesn't appear at all.** Check that `~/.claude/settings.json` has the `statusLine` entry (the installer skips this step if any `statusLine` entry already exists, including one from a different status line). Then wait for the next Claude Code response; the bar renders after responses, not on launch.
- **The bar disappeared after setting a low `refreshInterval`.** Claude Code aborts an in-flight statusLine run when the next one starts, and an aborted run blanks the bar. If the interval is below the script's runtime, every run is aborted and nothing ever renders. Measure with `--benchmark` (~285ms on Windows under MSYS bash, well under 100ms on macOS/Linux), then pick an interval comfortably above it: `2`+ on Windows, `1` elsewhere.
- **The bar just says `Starting...`** Normal. It means Claude Code hasn't sent model or context data yet, which happens at the start of every session.
- **A segment I enabled isn't showing.** Most segments auto-hide when their value is zero or their data is missing. Run `--dump-config` to confirm your override took effect, and `--dump-stdin` to see which fields your Claude Code version actually sends.
- **Usage segments are missing.** On Claude Code 2.1+ they should appear automatically from stdin. For the OAuth fallback, check credentials exist (see [Where the usage data comes from](how-it-works.md#where-the-usage-data-comes-from)), then clear the caches: `rm -f ~/.claude/.statusline-usage-cache ~/.claude/.statusline-usage-backoff`. After repeated failures the script waits up to 30 minutes before retrying.
- **Usage shows `~` after the percentage.** The OAuth data is stale. Usually transient; if it persists, clear the two cache files above.
- **The activity line never appears.** It needs Node.js on `PATH`, `~/.claude/statusline-helper.js`, and a Claude Code version that sends `transcript_path` (`--dump-stdin` reports this as YES/NO). It also lags one refresh behind and hides when its cache is older than `activity_ttl_seconds` (default 120).
- **`--check-update` shows an old version right after a release.** GitHub's raw CDN caches for a few minutes. Try again shortly.
- **The dirty count is missing in one project.** That repo's own config has a `[filter]` or an `[include]` (even commented out), a git-lfs extension, a `core.worktree` that points to another folder or a value that starts like a network address (`//`, `\\` or `%(prefix)`), so the bar doesn't read its files (see [Security in detail](../SECURITY.md#security-in-detail) for why, and how to get the count back). Edits inside a submodule don't count either; a submodule on another commit does.
- **The end of the bar is cut with `…`.** Claude Code draws the bar in a row 4 cells narrower than the window, and the bar counts with that. With a `padding` of your own in the `statusLine` setting the row can be another width: set `max_width` in `statusline.conf` to the width that fits.
- **The branch or dirty count lags a few seconds.** Expected: git results are cached per folder for `git_cache_seconds` (default 5) and refreshed in the background. Set `git_cache_seconds=0` to run git on every render.
- **Windows: lots of stuck `git.exe`, `curl.exe` or `node.exe` processes (versions before 2.25.0).** Claude Code cancels a slow render by killing its whole process tree, and on Windows that could strand a child it had just started, suspended forever. 2.25.0 keeps that work outside the render. To clear leftovers once, in PowerShell: `Get-Process git,curl,node -ErrorAction SilentlyContinue | Where-Object { $t = @($_.Threads); $t.Count -gt 0 -and -not ($t | Where-Object { $_.ThreadState -ne 'Wait' -or $_.WaitReason -ne 'Suspended' }) } | Stop-Process -Force` (it only matches processes whose every thread is suspended).

## The moving bars

- **The bars don't move.** In the terminal's classic layout, which you get inside tmux, the bars hold still. They move in Claude Code's fullscreen layout and in the desktop app's Code tab. `/bars demo` moves in the classic layout too, so the demo can move where your own bars don't. They also hold still after `/bars still`, when your computer or Claude Code asks for less motion, and in the VS Code panel.
- **Claude Code can't find the add-on.** A marketplace you added earlier does not update by itself, so its list can be older than the add-on. Type `/plugin marketplace update claude-code-status-bar` and try the install again.
- **Nothing shows after the install.** Check `claude --version`: it has to be 2.1.358 or newer. Then type `/bars demo`. If nothing shows, start Claude Code again. Nothing shows in the desktop app's Chat and Cowork tabs or on claude.ai, and phone apps show no bars.
- **The bars are gone after I pressed `[-]`.** That is Claude Code's own button to put them out of sight. Press `Ctrl+X` and then `Ctrl+A` to get them back.
- **My status bar is missing parts after I removed the moving bars.** What you picked in the Settings tab stays in `statusline.conf`, in a block at its end. Delete the lines from `# >>> Picked in the settings tab` to `# <<< Without these lines`. With the add-on still installed, **Put my old settings back** in its Settings tab does the same. `statusline.conf.before-settings` beside it is a copy of the file from before the first change.
- **I don't want the `✦ new: moving bars` note in my bar.** Set `show_mod_hint=false` in `statusline.conf`. It goes away by itself after a week, and once you have used the add-on.

More in [the moving bars' own notes](../mods/moving-bars/README.md).
