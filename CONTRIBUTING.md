# Contributing to claude-code-status-bar

Thanks for your interest. This is a small, focused project with strong design
constraints, so a quick read here will help your contribution land smoothly.

## Project shape

| File | Purpose |
|------|---------|
| `statusline-command.sh` | The bash runtime (the status bar). Installed to `~/.claude/`. |
| `statusline-helper.js` | Optional Node.js transcript parser for the live activity line. |
| `statusline-subagent.js` | Subagent-panel renderer for Claude Code before 2.1.326 (deprecated `subagentStatusLine`). |
| `mods/agent-rows/` | The subagent panel rows as a Claude Code mod (`status-bar-agent-rows`); test with `claude plugin test mods/agent-rows`. |
| `mods/moving-bars/` | The moving context and usage bars as a Claude Code mod (`status-bar-moving-bars`); test with `claude plugin test mods/moving-bars`. |
| `install.sh`, `install.ps1` | One-line installers and updaters (macOS, Linux and Git Bash; Windows PowerShell). |
| `statusline.conf.example` | Every option, commented, with its default. The installers copy it to `statusline.conf` on first install. |
| `commands/` | The plugin's slash commands: `setup.md` (`/claude-code-status-bar:setup`) and `configure.md` (`/claude-code-status-bar:configure`). |
| `.claude-plugin/` | `plugin.json`, the plugin manifest, and `marketplace.json`, the marketplace catalog for `/plugin marketplace add`. |
| `docs/` | The website (`index.html` and the guide pages), the longer notes the README links to, `enhancement-backlog.md` (backlog, parked ideas, competitive landscape, principles), and `assets/` with the README images and their generators. |
| `.github/workflows/` | `shellcheck.yml` (lint on pushes to main and PRs), `tests.yml` (the BATS suite on Linux, macOS and Windows/MSYS2) and `release.yml` (publishes a tagged release). |
| `SHA256SUMS`, `scripts/update-sha256sums.sh` | Checksums of the runtime files, and the script that regenerates them. |
| `tests/*.bats` | The BATS test suite (runs on macOS, Linux, and Windows/MSYS2 in CI). |
| `VERSION` | Single source of truth for the version. |
| `CHANGELOG.md`, `LICENSE` | Release history, and the MIT licence. |
| `CLAUDE.md` | Full architecture and design rationale. Read this before a non-trivial change. |

## Design principles (please don't break these)

- **Pure bash core, no jq.** JSON is parsed with bash regex so Windows/MSYS2
  users need nothing extra. **Bash 3.2 minimum** (stock macOS): no associative
  arrays, no `readarray`, no `${var,,}`.
- **Never block the render.** Anything slow (network, transcript parsing) runs
  in a fully detached background subshell; the bar renders from caches.
- **REPLY return convention on the hot path.** Internal helpers return via the
  `$REPLY` global, not `$(...)` command substitution (each subshell fork costs
  ~15-25 ms on MSYS, and many run per render).
- **`set -e` safety.** Guard fallible commands with `|| fallback`.
- **Sanitize untrusted input**, and print both render lines with `printf '%s'`
  (never `%b`) so field text can't decode into terminal control sequences.

## Dev setup and tests

```bash
# Run the suite (install bats-core first)
bats tests/

# Quick manual render
echo '{"cwd":"/tmp","model":{"display_name":"Opus"},"context_window":{"used_percentage":60}}' | bash statusline-command.sh

# Preview themes / measure performance
bash statusline-command.sh --demo
bash statusline-command.sh --benchmark      # add STATUSLINE_PROFILE=1 for a per-phase breakdown
```

CI runs ShellCheck on every push, so please keep `statusline-command.sh` clean.

## Adding a segment

Segments are built with `add_seg "<content>" <priority> "<group>" "<name>"`:

- **priority** (1 = highest) controls what's dropped first on a narrow terminal.
- **group** brackets related segments when `use_groups=true`.
- **name** is the stable token the layout engine uses (`line1`/`line2`/`line3`).

Gate the segment behind a `show_<thing>` config default, keep it fork-free
(REPLY convention), and add a BATS test.

## Pull requests

1. Keep tests green (`bats tests/`) and ShellCheck clean; add tests for new behaviour.
2. If you changed `statusline-command.sh`, `statusline-helper.js`,
   `statusline-subagent.js` or `statusline.conf.example`, regenerate the checksum manifest with
   `scripts/update-sha256sums.sh` (CI fails on drift).
3. Update docs for any new config: `README.md` and the pages under `docs/` (settings go in `docs/configuration.md`), `CLAUDE.md` and `statusline.conf.example`. Keep the README short.
4. Don't bump `VERSION`/`CHANGELOG.md` in feature PRs — releases are batched by the maintainer.
5. Open the PR against `main` with a clear description of the change and why.

## Reporting bugs and ideas

Please use the issue templates (Bug report / Feature request). For security
issues, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

By contributing, you agree that your work is licensed under the project's
[MIT License](LICENSE).
