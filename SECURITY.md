# Security Policy

## Supported versions

The latest released version is supported. Please update (`bash ~/.claude/statusline-command.sh --update`,
or re-run the installer) and confirm the issue reproduces before reporting.

## Reporting a vulnerability

Please report security issues **privately**, not in a public issue:

- Use GitHub's **"Report a vulnerability"** button under this repository's
  **Security** tab (private security advisories), or
- If you can't use that, open a minimal public issue asking us to make contact,
  without including exploit details.

We aim to acknowledge reports within a few days and will credit reporters who
wish to be credited once a fix ships.

## Security posture

This is a local bash status line (the Node.js helpers are optional). Key points:

- **Nothing is downloaded or executed on the render path** (no `npx`/`npm exec`).
  The only network calls are the update check (to this project's GitHub repo),
  the usage API (to Anthropic's servers, with your Claude login; on current
  Claude Code for the per-model weekly limit, and when the usage numbers are
  missing on stdin; `show_usage_5h=false` together with `show_usage_7d=false`
  turns it off, plus `usage_scoped=false` when the moving bars add-on is on)
  and the opt-in Claude status check. All run in detached
  background subshells. An update downloads files too: `--update`, the opt-in
  `auto_update`, or **Update now** in the moving bars add-on. That add-on's
  **Keep warm** (off by default) has Claude Code send the open chat to Claude
  about once an hour, the same way and to the same place as your own messages.
- **A project's git settings are not trusted:** the bar shows the branch of
  whatever folder Claude Code is in, so git runs read-only, without fetching,
  and the project's files are not read when its own config names a filter, or
  when its `.git` points at files outside the project. Known limit: a prepared
  project can still make git look at a network address, which on Windows can
  offer your login to that server. A `.git` folder that came with it can do
  that, and so can ordinary files in a subfolder of a plain clone, when Claude
  Code is opened in that subfolder or below it.
  On git older than 2.38 a bare repo hidden in a clone is still opened, but its
  files are not read.
- **Checksum-verified updates:** the self-updater (`--update` / opt-in
  `auto_update`) and the installers check the script, its helpers and the config
  template against a per-release `SHA256SUMS`. A mismatch in the script or a
  helper stops the install with nothing changed; a template that doesn't match is
  skipped. The list comes from the
  same place as the files, so it catches a broken download, not a taken-over
  GitHub account; without the list the files are installed unchecked, and the
  installer says so. The add-ons are not on that list: Claude Code's own plugin
  system fetches them from this repository, also when you press **Update now**.
- **No injection from untrusted fields:** paths, branch names, model/vim labels,
  and transcript-derived text are stripped of ANSI/control bytes and both render
  lines are printed with `printf '%s'` (never `%b`), so field text cannot decode
  into live terminal control sequences.
- **Token handling:** the OAuth token (when the usage API is called) is passed
  to curl via stdin, never on the command line; caches and temp files are created
  with `umask 077`. No telemetry, no analytics.

## Security in detail

Points that matter for a tool that runs on every response and can read your OAuth token:

- **Nothing is downloaded or executed on the render path.** This is a copied local script (plus an optional local helper), not an `npx`/`npm exec` that resolves a moving version on every keystroke. The only network calls are the update check, the usage API, the opt-in Claude status check, and the self-update (`--update`, the opt-in `auto_update`, or **Update now** in the moving bars, and only when you press it), which verifies every file against the release's checksums before swapping it in. **Update now** also asks Claude Code to update the add-on itself (`claude plugin marketplace update` and `claude plugin update`), and those files are not on the checksum list. The background checks each run in a detached background job, at most once per 30 seconds across all sessions when it keeps failing, and never on the critical path.
- **The bar guards against a project's own git settings.** A repo's config can name commands for git to run, and a repo can arrive in a zip or inside a clone. The bar runs git read-only, never fetches, skips bare repos hidden in a subfolder (git 2.38+) and doesn't look inside submodules. When the repo's own config sets up a `[filter]`, an `[include]` or a git-lfs extension, the bar doesn't open the project's files at all: branch, ahead/behind and stashes still show, the dirty count doesn't. Filters in your own `~/.gitconfig` (a normal git-lfs install) are your choice and keep working. If you use a tool that writes its filter into the repo (git-crypt, nbstripout, `git lfs install --local`), move that `[filter]` section to `~/.gitconfig` to get the count back.
- **Files outside the project are not read.** A `.git` folder that came with a project can point git at other folders, and your own filters (git-lfs) would then copy what is there. The bar checks that the files belong to the folder the `.git` is in, and that no name in git's file list leaves it. A folder link (junction) somebody made inside the project is followed, as git does on Windows.
- **What a prepared project can still do:** make git look at a network address it names (`//server/share`). On Windows that can offer your login name and a scrambled form of your password to that server. git opens a repo before the bar checks it, and the bar's check of the settings knows the usual ways to write such an address, not every way. The repo can be a `.git` folder that came with the project. It can also be ordinary files in a subfolder of a plain `git clone`, when Claude Code is opened in that subfolder or below it, so a clone is no protection against this. Git itself does the same in those folders. Don't open a project from somebody you don't trust. No setting of the bar turns this off.
- All cache and temp files are created with `umask 077` (owner-readable only).
- The OAuth token is passed to curl via `--config -` on stdin, so it never appears in the process list. The wget fallback writes the bearer header to a `0600` temp file passed via `--config` (never on argv, where `ps aux` could read it) and runs with `--max-redirect=0` to prevent token leakage on redirects; curl is still strongly preferred.
- The self-updater (`--update` and the opt-in `auto_update`) **and the installers** (`install.sh` / `install.ps1`, which double as the update path) check the script, its helpers and the config template against a per-release `SHA256SUMS` before installing them. A mismatch in the script or a helper stops the install with nothing changed; a template that doesn't match is skipped. The list comes from the same place as the files, so it catches a broken or half-finished download, not a taken-over GitHub account. When the list can't be fetched the files are installed unchecked, and the installer says so. The update source can only be set by a real environment variable, never by `statusline.conf`.
- Branch names, paths, worktree names, the model and vim-mode labels, and all transcript-derived text are stripped of ANSI escapes and control characters before being printed. Both status-bar lines are printed with `printf '%s'` (never `%b`), so escape *text* embedded in an untrusted field (for example a maliciously named directory) is shown literally and can never decode into a live terminal control sequence.
- `~/.claude/statusline.conf` is sourced as bash; it has the same trust level as your `.bashrc`. The helper stores activity summaries, not transcript content (tool names, file basenames, and short snippets, 30-50 chars at most).

See [PRIVACY.md](PRIVACY.md) for what is stored and what is sent. For the moving bars
add-on, see [what it reads and changes](mods/moving-bars/README.md#what-it-reads-and-changes).
