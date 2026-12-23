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
  turns it off) and the opt-in Claude status check. All run in detached
  background subshells.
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
  installer says so.
- **No injection from untrusted fields:** paths, branch names, model/vim labels,
  and transcript-derived text are stripped of ANSI/control bytes and both render
  lines are printed with `printf '%s'` (never `%b`), so field text cannot decode
  into live terminal control sequences.
- **Token handling:** the OAuth token (when the usage API is called) is passed
  to curl via stdin, never on the command line; caches and temp files are created
  with `umask 077`. No telemetry, no analytics.

See the **Security** section of the [README](README.md) and [PRIVACY.md](PRIVACY.md)
for more detail.
