#!/usr/bin/env bash
#
# Claude Code statusline script
#
# Displays a configurable status bar with two lines:
#   Line 1: Working directory, git branch, model, context bar, usage limits,
#           lines changed, dirty count, session cost, and more.
#   Line 2: Live activity — running tools, subagent status, todo progress
#           (optional, requires Node.js, reads Claude Code transcript).
#
# Usage limits are read from stdin (Claude Code >= 2.1) or fetched via OAuth API.
#
# This script receives JSON via stdin each time the statusline refreshes
# (after every assistant message, permission change, or vim mode toggle).
#
# Uses pure bash regex for JSON parsing — no jq dependency required.

set -e

# Restrict file permissions for cache/temp files (not world-readable)
umask 077

# ${#s} and ${s:0:n} count characters per the locale; under a non-UTF-8
# locale (LANG unset, LC_ALL=C) they count bytes, which over-trims line 2
# and can slice a multibyte glyph. Probe and adopt a UTF-8 locale if needed.
sl_probe='█'
if [ "${#sl_probe}" -ne 1 ]; then
  sl_saved_lc="${LC_ALL-}"
  for sl_loc in C.UTF-8 en_US.UTF-8; do
    export LC_ALL="$sl_loc" 2>/dev/null
    [ "${#sl_probe}" -eq 1 ] && break
    if [ -n "$sl_saved_lc" ]; then export LC_ALL="$sl_saved_lc"; else unset LC_ALL; fi
  done
  unset sl_saved_lc sl_loc
fi
unset sl_probe

# Numbers are formatted with printf '%.2f', which reads and writes the
# locale's decimal mark: under fr_FR/de_DE it rejects "0.3072045" and the
# cost showed unrounded (#75). Pin LC_NUMERIC to C. LC_ALL would override
# it, so hand LC_ALL's value to LC_CTYPE (all the character counting above
# needs) and drop it. Order matters: unset first, then set each category.
if [ -n "${LC_ALL-}" ]; then
  sl_lc="$LC_ALL"
  unset LC_ALL
  export LC_CTYPE="$sl_lc"
  unset sl_lc
fi
export LC_NUMERIC=C

# Claude Code's config dir: CLAUDE_CONFIG_DIR when set (Claude Code, the
# installers and the /setup + /configure commands all honour it), else
# ~/.claude. Everything (statusline.conf, helpers, caches, settings.json for
# autoCompactWindow, --update) hangs off this. A Windows-style value
# (C:\Users\me\cc) is normalised to forward slashes on MSYS/Cygwin, and a
# trailing slash is dropped so joined paths stay clean.
# Guard for multi-profile setups: someone may point CLAUDE_CONFIG_DIR at a
# second profile whose settings.json still runs the ~/.claude install. Use
# CLAUDE_CONFIG_DIR only when the bar is installed or configured there, or
# when ~/.claude has no install; otherwise keep ~/.claude so that install's
# conf, helpers and --update keep working. Fork-free ([ -f ] only).
SCRIPT_DIR="${HOME}/.claude"
# CLAUDE_CONFIG_DIR in the same clean form, or empty. It differs from
# SCRIPT_DIR for such a second profile, and Claude Code keeps that profile's
# own files (an add-on's store file, say) there.
CC_PROFILE_DIR=""
if [ -n "${CLAUDE_CONFIG_DIR:-}" ]; then
  _ccd="$CLAUDE_CONFIG_DIR"
  case "${OSTYPE:-}" in msys*|cygwin*) _ccd="${_ccd//\\//}" ;; esac
  [ "${#_ccd}" -gt 1 ] && _ccd="${_ccd%/}"
  if [ -f "${_ccd}/statusline-command.sh" ] || [ -f "${_ccd}/statusline.conf" ] \
     || [ ! -f "${SCRIPT_DIR}/statusline-command.sh" ]; then
    SCRIPT_DIR="$_ccd"
  fi
  CC_PROFILE_DIR="$_ccd"
  unset _ccd
fi
VERSION_FILE="${SCRIPT_DIR}/.statusline-version"
VERSION="unknown"
[ -f "$VERSION_FILE" ] && read -r VERSION < "$VERSION_FILE" 2>/dev/null || true
VERSION="${VERSION//[[:space:]]/}"

# Current epoch into REPLY. bash 5 has it built in (no fork); stock macOS
# bash 3.2 falls back to a date fork.
fresh_epoch() {
  REPLY="${EPOCHSECONDS:-}"
  case "$REPLY" in ''|*[!0-9]*) REPLY=$(date +%s) ;; esac
}
# Captured once at start and reused for every display calculation. Claim
# files and the git cache stamp the real time instead (fresh_epoch), so a
# slow render does not write a stamp that is already seconds old.
fresh_epoch; NOW_EPOCH=$REPLY

# ── Profiling (STATUSLINE_PROFILE=1) ──────────────────────────
# Per-phase wall-clock to stderr. Each checkpoint costs one date fork, so
# absolute numbers are inflated on Windows; the relative ranking is what
# matters. Zero overhead when unset (no-op function).
if [ -n "${STATUSLINE_PROFILE:-}" ]; then
  SL_PROF_LAST=$(date +%s%N 2>/dev/null || echo "")
  sl_profile() {
    local now
    now=$(date +%s%N 2>/dev/null || echo "")
    case "$now" in ''|*[!0-9]*) return 0 ;; esac
    case "$SL_PROF_LAST" in ''|*[!0-9]*) SL_PROF_LAST=$now; return 0 ;; esac
    printf 'profile: %-22s %5d ms\n' "$1" $(( (now - SL_PROF_LAST) / 1000000 )) >&2
    SL_PROF_LAST=$now
  }
else
  sl_profile() { :; }
fi

UPDATE_CHECK_INTERVAL=21600  # seconds between update checks (6 hours)
UPDATE_CACHE_FILE="${SCRIPT_DIR}/.statusline-update-cache"
# Minimum gap between attempts at the same background fetch, shared by every
# session (see claim_slot). Stops a failing fetch being retried every render.
FETCH_RETRY_SECONDS=30
# Base raw URL for VERSION and the self-update download. Overridable via
# STATUSLINE_REPO_RAW (point at a fork, or a file:// path for testing).
# SECURITY (S2): capture the override from the *real* environment here, before
# statusline.conf is sourced. statusline.conf is sourced as bash, so a malicious
# line could otherwise repoint the (potentially unattended, auto_update) updater
# at an attacker's host — turning a one-time file write into ongoing RCE. REPO_RAW
# is re-pinned from this captured value AFTER the conf load, so the conf can never
# change the update source; only a genuine env var (fork/CI/file:// for tests) can.
_ENV_REPO_RAW="${STATUSLINE_REPO_RAW:-}"
REPO_RAW_DEFAULT="https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main"
REPO_RAW="${_ENV_REPO_RAW:-$REPO_RAW_DEFAULT}"

# ── Usage promotions ("2x usage") ────────────────────────────
# Anthropic sends Claude Code a feature flag with the running promotion, per
# account: {"from": <ISO>, "to": <ISO>, "label": "2x", …}. Claude Code keeps it
# in its own state file, so reading that needs no request, no login and no list
# of dates in this repo. The flag name is undocumented: if it ever changes, the
# badge just stops showing.
CLAUDE_STATE_FILE="${CLAUDE_CONFIG_DIR:-$HOME}/.claude.json"
PROMO_FLAG="tengu_goofy_hippo"
PROMO_CACHE_FILE="${SCRIPT_DIR}/.statusline-promo-cache"
MOD_HINT_FILE="${SCRIPT_DIR}/.statusline-mod-hint"
PROMO_CHECK_INTERVAL=300  # seconds between looks at the state file
MOD_HINT_SECONDS=604800   # the hint for the moving bars add-on shows for a week
# The hint links here. The part after # is GitHub's anchor for a heading in
# README.md: installed copies keep this link, so the heading keeps its words
# (tests/mod_hint.bats holds the two together).
MOD_HINT_URL="https://github.com/briansmith80/claude-code-status-bar#already-use-the-status-bar"
PROMO_RETRY_SECONDS=60    # minimum gap between looks that settle nothing
PROMO_CACHE_RE='^([1-9][0-9]{9})( ([1-9][0-9]{9}) ([1-9][0-9]{9}) ([0-9A-Za-z.+%][0-9A-Za-z.+% ]{0,15}))?$'

# ── Claude API status (status.claude.com) ────────────────────
# Optional, default-off early-warning segment. Polls the public Atlassian
# Statuspage status.json in a detached background subshell (like the update
# check) and caches the page's current overall indicator, so the render only
# ever reads a tiny cache: never blocks, never forks on the hot path. We trust
# the indicator (Statuspage derives it from CURRENT component health) and do
# NOT escalate on open incidents: a mitigated 'monitoring' incident or a
# long-lived feature suspension leaves the indicator at 'none', and surfacing
# it would cry wolf while requests still work. SECURITY (S2): capture the URL
# override from the *real* environment here, BEFORE statusline.conf is sourced;
# it is re-pinned AFTER the conf load, so a sourced conf line can never repoint
# the fetch. Only a genuine env var (a fork, or a file:// path for tests) can.
CLAUDE_STATUS_CACHE_FILE="${SCRIPT_DIR}/.statusline-claude-status-cache"
_ENV_CLAUDE_STATUS_URL="${STATUSLINE_CLAUDE_STATUS_URL:-}"
CLAUDE_STATUS_URL_DEFAULT="https://status.claude.com/api/v2/status.json"
CLAUDE_STATUS_URL="${_ENV_CLAUDE_STATUS_URL:-$CLAUDE_STATUS_URL_DEFAULT}"

# ── Shared Helpers ──────────────────────────────────────────
# HTTP GET helper — returns body on stdout. Usage: http_get URL [TIMEOUT]
# Supports optional auth headers via $HTTP_AUTH_HEADER.
http_get() {
  local url="$1" timeout="${2:-3}"
  if command -v curl > /dev/null 2>&1; then
    if [ -n "${HTTP_AUTH_HEADER:-}" ]; then
      # Pass auth header via stdin to avoid exposing token in process list
      # -q suppresses .curlrc (e.g., Laragon's cainfo= causes warnings on MSYS2)
      # --fail-with-body returns exit code 22 on HTTP 4xx/5xx (e.g., 429 rate limit)
      curl -q -s --fail-with-body --max-time "$timeout" --config - "$url" 2>/dev/null <<EOF
header = "${HTTP_AUTH_HEADER}"
header = "anthropic-beta: oauth-2025-04-20"
header = "Content-Type: application/json"
EOF
    else
      curl -fsSL --max-time "$timeout" "$url" 2>/dev/null
    fi
  elif command -v wget > /dev/null 2>&1; then
    if [ -n "${HTTP_AUTH_HEADER:-}" ]; then
      # SECURITY (S1): the OAuth bearer token must NOT go on argv — wget args are
      # visible in `ps aux` to any local user. Write the secret Authorization
      # header to a 0600 temp wgetrc and pass it via --config; the non-secret
      # headers can stay on the command line. If we can't create the temp file,
      # skip the authenticated fetch rather than leak the token (curl is the
      # strongly-preferred path; this is a last-resort fallback anyway).
      local wgetrc rc
      wgetrc="$(mktemp 2>/dev/null)" || return 1
      chmod 600 "$wgetrc" 2>/dev/null || true
      printf 'header = %s\n' "$HTTP_AUTH_HEADER" > "$wgetrc"
      wget -qO- --timeout="$timeout" --max-redirect=0 \
        --config="$wgetrc" \
        --header="anthropic-beta: oauth-2025-04-20" \
        --header="Content-Type: application/json" \
        "$url" 2>/dev/null
      rc=$?
      rm -f "$wgetrc"
      return "$rc"
    else
      wget -qO- --timeout="$timeout" "$url" 2>/dev/null
    fi
  else
    return 1
  fi
}

# ── Detached background work ─────────────────────────────────
# Run "$@" (usually a function) in the background, OUTSIDE this render's
# process tree. Claude Code cancels an in-flight render whenever the next one
# starts, and on Windows it does so with a tree kill (`taskkill /T /F`). MSYS2
# bash starts a native program (git, curl, node) suspended and resumes it a
# moment later; a tree kill that lands in between kills bash but leaves the
# child suspended forever: an orphan that holds memory and never exits. The
# double fork leaves the worker's parent a subshell that exits at once, so the
# tree kill can't reach the worker. On Linux/macOS Claude Code kills the
# render's process group instead; `set -m` gives the worker its own group, so
# that can't reach it either. Fully redirected, so it also never holds the
# render's stdout pipe open.
spawn_detached() {
  ( { set -m; } 2>/dev/null || true
    set +e   # a job must reach its cleanup (lock release) even if a step fails
    "$@" >/dev/null 2>&1 </dev/null & ) 2>/dev/null
}

# Job queue (v2.27.0): background work decided during the render (git refresh,
# the activity helper, the update / usage / status fetches) is queued here and
# started by one spawn_detached in flush_jobs just before the bar prints, so a
# render pays one fork pair however many jobs are due (git refresh and the
# helper are both due in about half of busy renders). run_jobs starts the
# queued jobs in parallel inside the detached subshell, so none waits on
# another. Each entry is a %q-quoted command line.
bg_jobs=()
queue_job() {
  local q
  printf -v q '%q ' "$@"
  bg_jobs+=("$q")
}
# Runs detached (its own process group from spawn_detached) and exits as soon
# as the jobs are forked: job control is turned off here and nothing waits, so
# the bash 3.2 (macOS) job-control `wait` hang can't occur; the jobs keep the
# runner's group, which the render's kill never reaches.
run_jobs() {
  local j
  { set +m; } 2>/dev/null || true
  for j in "$@"; do eval "$j" & done
}
flush_jobs() {
  [ "${#bg_jobs[@]}" -gt 0 ] || return 0
  spawn_detached run_jobs "${bg_jobs[@]}"
  bg_jobs=()
}

# Age of claim file $1 in seconds into REPLY, its holder token into
# CLAIM_HOLDER and, once the job has recorded it (hold_claim), the job's PID
# into CLAIM_PID. A missing or malformed file, or one stamped in the future
# (the clock stepped backwards), reads as very old, so a claim can never pin
# forever. Fork-free on bash 5.
claim_age() {
  local ts="" now
  REPLY=999999 CLAIM_HOLDER="" CLAIM_PID=""
  [ -f "$1" ] || return 0
  read -r ts CLAIM_HOLDER CLAIM_PID _ < "$1" 2>/dev/null || ts=""
  case "$CLAIM_PID" in *[!0-9]*) CLAIM_PID="" ;; esac
  case "$ts" in ''|*[!0-9]*) return 0 ;; esac
  fresh_epoch; now=$REPLY; REPLY=999999
  [ "$ts" -le "$now" ] && REPLY=$(( now - ts ))
  return 0
}

# Cross-session claim. Succeeds when claim file $1 is missing (atomic create
# via noclobber, so exactly one render wins) or older than $2 seconds (taken
# over by overwrite; two renders racing that exact instant can both win, which
# only means one duplicate background job). Used to stop every render of every
# session spawning the same fetch while a cache is stale, and to keep two
# renders from refreshing the same git repo at once. The file holds
# "<epoch> <token>"; the token (CLAIM_TOKEN) lets the holder release only its
# own claim (release_claim), or it is left to expire (a minimum gap between
# attempts). A job that records its PID in the file (hold_claim) keeps an
# expired claim for as long as it is still running, up to CLAIM_LIVE_SECONDS.
CLAIM_LIVE_SECONDS=600
claim_slot() {
  local f="$1" now rc=0
  fresh_epoch; now=$REPLY
  CLAIM_TOKEN="$$.$RANDOM"
  if [ -f "$f" ]; then
    claim_age "$f"
    [ "$REPLY" -lt "$2" ] && return 1
    # Expired, but its job is still at work (git on a huge or network repo, a
    # loaded machine). A second job beside it would only add load, and one
    # more every $2 seconds for as long as the first stays slow. The limit is
    # for a PID that now belongs to another program, or a job hung for good.
    if [ -n "$CLAIM_PID" ] && [ "$REPLY" -lt "$CLAIM_LIVE_SECONDS" ] \
       && kill -0 "$CLAIM_PID" 2>/dev/null; then
      return 1
    fi
    printf '%s %s\n' "$now" "$CLAIM_TOKEN" > "$f" 2>/dev/null || return 1
    return 0
  fi
  set -C
  { printf '%s %s\n' "$now" "$CLAIM_TOKEN" > "$f"; } 2>/dev/null || rc=1
  set +C
  return $rc
}

# Called by a background job first thing: record its PID in claim file $1,
# held under token $2, so claim_slot can tell a job that is still running
# from one that died without releasing its claim. $BASHPID is bash 4+; bash
# 3.2 asks a child for its parent, which costs the job one fork.
hold_claim() {
  local pid="${BASHPID:-}"
  [ -n "$pid" ] || pid=$(exec "${BASH:-sh}" -c 'echo "$PPID"' 2>/dev/null) || pid=""
  claim_age "$1"
  [ "$CLAIM_HOLDER" = "$2" ] || return 0
  fresh_epoch
  printf '%s %s %s\n' "$REPLY" "$2" "$pid" > "$1" 2>/dev/null
  return 0
}

# Remove claim file $1 only while token $2 still holds it, so a job that
# outlived its claim (taken over after it expired) never deletes the newer
# holder's claim.
release_claim() {
  claim_age "$1"
  [ "$CLAIM_HOLDER" = "$2" ] && rm -f "$1" 2>/dev/null
  return 0
}

# Delete per-session and per-folder caches (and their locks) untouched for a
# day, and parsed-transcript caches and session files (session_file, plus any
# temp file a cancelled render left) untouched for a week, so ~/.claude never
# fills up. Only ever called from background jobs, on ~1 in 37 runs.
sweep_old_caches() {
  find "$SCRIPT_DIR" -maxdepth 1 \( -name '.statusline-activity-cache.*' -o -name '.statusline-git-cache.*' \) \
    -mmin +1440 -delete 2>/dev/null || true
  if [ -d "${SCRIPT_DIR}/.statusline-transcript-cache" ]; then
    find "${SCRIPT_DIR}/.statusline-transcript-cache" -maxdepth 1 -name '*.json' -mtime +7 -delete 2>/dev/null || true
  fi
  if [ -d "${SCRIPT_DIR}/.statusline-sessions" ]; then
    find "${SCRIPT_DIR}/.statusline-sessions" -maxdepth 1 -type f -mtime +7 -delete 2>/dev/null || true
  fi
}

# Compute the SHA-256 of a file into REPLY (hash only, no filename). Tries
# sha256sum (Linux/MSYS2) then `shasum -a 256` (macOS). Returns non-zero if no
# tool is available or the file can't be read.
sha256_of() {
  REPLY=""
  if command -v sha256sum > /dev/null 2>&1; then
    REPLY="$(sha256sum "$1" 2>/dev/null)" || return 1
  elif command -v shasum > /dev/null 2>&1; then
    REPLY="$(shasum -a 256 "$1" 2>/dev/null)" || return 1
  else
    return 1
  fi
  REPLY="${REPLY%% *}"   # keep only the leading hash field
  [ -n "$REPLY" ]
}

# True when a SHA-256 tool is available for the integrity check.
have_sha256() {
  command -v sha256sum > /dev/null 2>&1 || command -v shasum > /dev/null 2>&1
}

# Self-update core (shared by --update and the opt-in auto-update). Downloads
# the latest script + helpers to staging files beside their targets, then
# renames them in only after EVERY download succeeds, so a failed or
# interrupted fetch changes nothing. statusline-command.sh moves first — it is
# the running file, so an in-use rename failure (Windows) aborts before any
# version mismatch, and rename is safe while running (the live shell keeps
# reading its original inode). Echoes one line per file; callers control
# verbosity by redirecting. Writes .statusline-version on success. Never
# touches statusline.conf or settings.json.
# Usage: perform_self_update REMOTE_VERSION   ->  0 ok / 1 failed
# Check file $1 against its entry (basename $2) in the SHA256SUMS file $3.
# Fails when the entry is missing or the hash can't be made or differs.
sums_match() {
  local actual="" expected="" h n
  if sha256_of "$1"; then actual="$REPLY"; fi
  while read -r h n _; do
    n="${n#\*}"      # drop the binary-mode marker some tools emit
    n="${n##*/}"     # compare basenames
    if [ "$n" = "$2" ]; then expected="$h"; break; fi
  done < "$3"
  [ -n "$actual" ] && [ "$actual" = "$expected" ]
}

clean_update_files() {
  local name f
  for name in statusline-command.sh statusline-helper.js statusline-subagent.js statusline.conf.example SHA256SUMS statusline-version; do
    for f in "$SCRIPT_DIR/.$name.update."[0-9]*; do
      case "${f#"$SCRIPT_DIR/.$name.update."}" in *[!0-9]*) continue ;; esac
      [ -f "$f" ] && [ ! -L "$f" ] || continue
      find "$f" -maxdepth 0 -type f "$@" -delete 2>/dev/null || true
    done
  done
}

perform_self_update() {
  local new_ver="$1" f g failed="" sums_tmp have_sums=false
  local files="statusline-command.sh statusline-helper.js statusline-subagent.js"
  # Self-heal staging files left behind by a previously killed attempt.
  clean_update_files -mmin +60
  for f in $files; do
    if ! http_get "${REPO_RAW}/${f}" 20 > "${SCRIPT_DIR}/.${f}.update.$$" 2>/dev/null \
       || [ ! -s "${SCRIPT_DIR}/.${f}.update.$$" ]; then
      echo "  ✗ failed to download ${f}"
      for g in $files; do rm -f "${SCRIPT_DIR}/.${g}.update.$$"; done
      return 1
    fi
  done
  # ── Integrity verification (G1) ──────────────────────────────
  # The self-updater downloads and then runs bash; auto_update does so
  # unattended. Before swapping anything in, verify every staged file against the
  # release's SHA256SUMS manifest. A mismatch — or a truncated / tampered /
  # man-in-the-middled download — aborts the update with nothing changed. When
  # the manifest can't be fetched (older fork) OR no sha256 tool exists, skip the
  # check gracefully so those installs can still update: checksums harden the
  # canonical path, they don't gate every environment.
  sums_tmp="${SCRIPT_DIR}/.SHA256SUMS.update.$$"
  if have_sha256 && http_get "${REPO_RAW}/SHA256SUMS" 20 > "$sums_tmp" 2>/dev/null && [ -s "$sums_tmp" ]; then
    have_sums=true
    for f in $files; do
      if ! sums_match "${SCRIPT_DIR}/.${f}.update.$$" "$f" "$sums_tmp"; then
        echo "  ✗ checksum verification failed for ${f} — aborting update"
        for g in $files; do rm -f "${SCRIPT_DIR}/.${g}.update.$$"; done
        rm -f "$sums_tmp"
        return 1
      fi
    done
  else
    echo "  · no SHA256SUMS to check against, so the files were not verified"
  fi
  for f in $files; do
    if mv "${SCRIPT_DIR}/.${f}.update.$$" "${SCRIPT_DIR}/${f}" 2>/dev/null; then
      echo "  ✓ ${f}"
    else
      failed="$f"
      for g in $files; do rm -f "${SCRIPT_DIR}/.${g}.update.$$"; done
      rm -f "$sums_tmp"
      echo "  ✗ could not replace ${failed} (in use?)"
      return 1
    fi
  done
  chmod +x "${SCRIPT_DIR}/statusline-command.sh" 2>/dev/null || true
  # Best-effort: refresh the commented config template, and seed statusline.conf
  # from it on first run ONLY — never overwrite an existing user config. Failure
  # here never affects the update (the script + helpers are already in place).
  # The template is checked like the rest: seeded as statusline.conf, it runs.
  local ex_tmp="${SCRIPT_DIR}/.statusline.conf.example.update.$$"
  if http_get "${REPO_RAW}/statusline.conf.example" 20 > "$ex_tmp" 2>/dev/null && [ -s "$ex_tmp" ]; then
    if [ "$have_sums" = "true" ] && ! sums_match "$ex_tmp" "statusline.conf.example" "$sums_tmp"; then
      echo "  · statusline.conf.example skipped (it does not match SHA256SUMS)"
    elif mv -f "$ex_tmp" "${SCRIPT_DIR}/statusline.conf.example" 2>/dev/null; then
      echo "  ✓ statusline.conf.example"
      if [ ! -f "${SCRIPT_DIR}/statusline.conf" ] && cp "${SCRIPT_DIR}/statusline.conf.example" "${SCRIPT_DIR}/statusline.conf" 2>/dev/null; then
        echo "  ✓ statusline.conf (created — edit to customise)"
      fi
    fi
  fi
  rm -f "$ex_tmp" "$sums_tmp" 2>/dev/null || true
  local staged="$VERSION_FILE.update.$$"
  if [ -d "$VERSION_FILE" ] || ! printf '%s\n' "$new_ver" > "$staged" || ! mv -f "$staged" "$VERSION_FILE"; then
    rm -f "$staged" || true
    echo "  Could not record the new version."
    return 1
  fi
  echo "  ✓ .statusline-version -> ${new_ver}"
}

take_update_lock() {
  # A claim file like the others, not a folder: `mkdir` lets two win on Ubuntu
  # 26.04 (uutils 0.10). One left by a killed process counts for 10 minutes, as
  # a download never takes that long. 2.31.1 and older made a folder of it.
  update_lock="$SCRIPT_DIR/.statusline-autoupdate.lock"
  if [ -d "$update_lock" ]; then
    find "$update_lock" -maxdepth 0 -type d -mmin +10 -exec rmdir {} + 2>/dev/null || true
  fi
  claim_slot "$update_lock" 600 || { echo "Status bar update or uninstall in progress." >&2; return 1; }
  update_token="$CLAIM_TOKEN"
  trap 'release_claim "$update_lock" "$update_token"' EXIT
}

run_auto_update() (
  take_update_lock || exit 0
  [ -f "$SCRIPT_DIR/statusline-command.sh" ] || exit 0
  umask 077
  if perform_self_update "$1"; then rm -f "$UPDATE_CACHE_FILE"; fi
)

# Parse an ISO 8601 timestamp (or pass through a raw epoch) to epoch
# seconds in REPLY. Raw epochs short-circuit with zero forks — that is the
# stdin rate-limits path, the common case since Claude Code 2.1.
# Usage: iso_to_epoch "2026-03-10T13:59:59.654957+00:00"; epoch=$REPLY
iso_to_epoch() {
  local ts="$1"
  REPLY=""
  case "$ts" in
    '') return 1 ;;
    *[!0-9]*) ;;          # not a plain epoch — fall through to date parsing
    *) REPLY="$ts"; return 0 ;;
  esac
  # Strip fractional seconds and timezone offset
  local clean="${ts%%.*}"
  clean="${clean%%+*}"
  if [[ "${OSTYPE:-}" == darwin* ]]; then
    REPLY=$(date -juf "%Y-%m-%dT%H:%M:%S" "$clean" +%s 2>/dev/null) || { REPLY=""; return 1; }
  else
    # GNU date (Linux & MSYS2/Windows)
    REPLY=$(date -ud "${clean}" +%s 2>/dev/null) || { REPLY=""; return 1; }
  fi
  [ -n "$REPLY" ]
}

# ── CLI Flags ─────────────────────────────────────────────────
# Note: --dump-config and --uninstall are handled later, AFTER defaults
# and ~/.claude/statusline.conf have been loaded. The flags below exit
# early because they don't depend on resolved config values.
case "${1:-}" in
  --help|-h)
    echo "Usage: echo '<json>' | bash statusline-command.sh [FLAG]"
    echo ""
    echo "Reads Claude Code statusline JSON from stdin and outputs"
    echo "a formatted status bar for your terminal."
    echo ""
    echo "Flags:"
    echo "  --help           Show this help"
    echo "                     bash statusline-command.sh --help"
    echo "  --version        Print version and exit"
    echo "                     bash statusline-command.sh --version"
    echo "  --check-update   Force a synchronous update check"
    echo "                     bash statusline-command.sh --check-update"
    echo "  --update         Download and install the latest version in place"
    echo "                     bash statusline-command.sh --update"
    echo "                     (keeps statusline.conf and settings.json)"
    echo "  --dump-stdin     Pretty-print the raw JSON Claude Code sends (diagnostic)"
    echo "                     echo '<json>' | bash statusline-command.sh --dump-stdin"
    echo "  --open-config    Open statusline.conf in your editor (creates it if absent)"
    echo "                     bash statusline-command.sh --open-config"
    echo "                     (prefers VS Code; override with \$STATUSLINE_EDITOR)"
    echo "  --dump-config    Print resolved config (defaults + statusline.conf)"
    echo "                     bash statusline-command.sh --dump-config"
    echo "  --uninstall      Interactively remove installed files (prompts before deleting)"
    echo "                     bash statusline-command.sh --uninstall"
    echo "  --benchmark [N]  Time N end-to-end runs (default 5) against a canned payload"
    echo "                     bash statusline-command.sh --benchmark"
    echo "                     STATUSLINE_PROFILE=1 adds a per-phase breakdown to any run"
    echo "  --demo [theme]   Preview a theme (or 'all', the default) with a canned payload"
    echo "                     bash statusline-command.sh --demo tokyo-night"
    echo ""
    echo "Version: ${VERSION}"
    exit 0
    ;;
  --version|-v)
    echo "$VERSION"
    exit 0
    ;;
  --check-update)
    # Force a synchronous update check and print result
    rm -f "$UPDATE_CACHE_FILE"
    remote_version=$(http_get "${REPO_RAW}/VERSION" 5 | tr -d '[:space:]') || remote_version=""
    echo "Current: ${VERSION}"
    if [ -z "$remote_version" ]; then
      echo "Latest:  (could not reach GitHub)"
    elif [ "$remote_version" = "$VERSION" ]; then
      echo "Latest:  ${remote_version}"
      echo "You're up to date."
    else
      echo "Latest:  ${remote_version}"
      echo ""
      echo "Update available! Run:"
      echo "  bash ~/.claude/statusline-command.sh --update"
    fi
    exit 0
    ;;
  --update)
    take_update_lock || exit 1
    # Manual self-update. The download/swap (and its safety properties) live
    # in perform_self_update, shared with the opt-in auto_update path.
    echo "Checking latest..."
    remote_version=$(http_get "${REPO_RAW}/VERSION" 5 | tr -d '[:space:]') || remote_version=""
    if [ -z "$remote_version" ]; then
      echo "  Could not reach the update source. Try again, or update manually:"
      echo "    curl -fsSL ${REPO_RAW}/install.sh | bash"
      exit 1
    fi
    if [ "$remote_version" = "$VERSION" ]; then
      echo "  Already up to date (${VERSION})."
      exit 0
    fi
    echo "  ${remote_version} available (you have ${VERSION})"
    umask 077
    if perform_self_update "$remote_version"; then
      rm -f "$UPDATE_CACHE_FILE"
      echo "Existing statusline.conf and settings.json kept."
      echo "Done. New version active on next render."
      exit 0
    fi
    echo "  Update incomplete. Update manually:"
    echo "    curl -fsSL ${REPO_RAW}/install.sh | bash"
    exit 1
    ;;
  --open-config)
    # Open statusline.conf in an editor. Seeds it from the commented example
    # template first if it doesn't exist yet, so there's always something to
    # edit. Editor preference: $STATUSLINE_EDITOR override, then VS Code
    # (`code`), then $VISUAL/$EDITOR, then the platform's default opener.
    conf="${SCRIPT_DIR}/statusline.conf"
    example="${SCRIPT_DIR}/statusline.conf.example"
    if [ ! -f "$conf" ]; then
      if [ -f "$example" ] && cp "$example" "$conf" 2>/dev/null; then
        echo "Created ${conf} from the example template."
      elif : > "$conf" 2>/dev/null; then
        echo "Created empty ${conf} (no example template found)."
      fi
    fi
    if [ ! -f "$conf" ]; then
      echo "Could not create or find ${conf}." >&2
      exit 1
    fi
    echo "Opening ${conf}"
    if [ -n "${STATUSLINE_EDITOR:-}" ]; then
      $STATUSLINE_EDITOR "$conf"
    elif command -v code >/dev/null 2>&1; then
      code "$conf"
    elif [ -n "${VISUAL:-}" ]; then
      $VISUAL "$conf"
    elif [ -n "${EDITOR:-}" ]; then
      $EDITOR "$conf"
    elif command -v open >/dev/null 2>&1; then
      open "$conf"        # macOS
    elif command -v xdg-open >/dev/null 2>&1; then
      xdg-open "$conf"    # Linux
    elif command -v cygstart >/dev/null 2>&1; then
      cygstart "$conf"    # MSYS2 / Cygwin
    elif command -v cmd >/dev/null 2>&1; then
      # Windows (Git Bash): cmd's `start` needs a native path, not MSYS /c/...
      win_conf="$conf"
      command -v cygpath >/dev/null 2>&1 && win_conf="$(cygpath -w "$conf")"
      cmd //c start "" "$win_conf"
    else
      echo "No editor found. Set \$EDITOR or open it manually:" >&2
      echo "  ${conf}" >&2
      exit 1
    fi
    exit 0
    ;;
  --dump-stdin)
    # Diagnostic: show the raw JSON that Claude Code sends on stdin
    raw=$(cat)
    echo "$raw" | python3 -m json.tool 2>/dev/null || echo "$raw"
    echo ""
    echo "--- Fields detected ---"
    echo "$raw" | grep -qo '"rate_limits"' && echo "rate_limits: YES (stdin-native, real-time)" || echo "rate_limits: NO (using OAuth fallback)"
    echo "$raw" | grep -qo '"transcript_path"' && echo "transcript_path: YES (live activity available)" || echo "transcript_path: NO (no live activity)"
    echo "$raw" | grep -qo '"model"[[:space:]]*:' && echo "model (nested): YES (new schema)" || echo "model (nested): NO"
    echo "$raw" | grep -qo '"context_window"' && echo "context_window (nested): YES (new schema)" || echo "context_window (nested): NO"
    exit 0
    ;;
esac

# ── Update Check ─────────────────────────────────────────────
# Periodically fetches the remote VERSION file and caches the result.
# Runs in the background so it never slows down the statusline.
update_available=""

# version_gt A B -> exit 0 if dotted-numeric version A is strictly greater than
# B (missing / non-numeric fields count as 0). The update notice fires only for
# a genuinely NEWER remote version, never a stale or older cached one — e.g.
# raw.githubusercontent.com still serving the previous VERSION for minutes after
# a release, or a cache left over from a local update would otherwise show a
# phantom "↑ <older>" notice while you are already on the newer version.
version_gt() {
  local a="$1" b="$2" ai bi
  while [ -n "$a" ] || [ -n "$b" ]; do
    ai="${a%%.*}"; [ "$ai" = "$a" ] && a="" || a="${a#*.}"
    bi="${b%%.*}"; [ "$bi" = "$b" ] && b="" || b="${b#*.}"
    case "$ai" in ''|*[!0-9]*) ai=0 ;; esac
    case "$bi" in ''|*[!0-9]*) bi=0 ;; esac
    if [ "$ai" -gt "$bi" ]; then return 0; fi
    if [ "$ai" -lt "$bi" ]; then return 1; fi
  done
  return 1
}

check_for_update() {
  # Read cache: "timestamp remote_version"
  if [ -f "$UPDATE_CACHE_FILE" ]; then
    local cached_time cached_version
    read -r cached_time cached_version < "$UPDATE_CACHE_FILE" 2>/dev/null || true
    # Guard: cached_time must be numeric (corrupted cache files may contain other data)
    case "$cached_time" in *[!0-9]*) cached_time="" ;; esac
    if [ -n "$cached_time" ] && [ $(( NOW_EPOCH - cached_time )) -lt $UPDATE_CHECK_INTERVAL ]; then
      # Cache is fresh — surface the notice only if the cached remote version
      # is strictly newer than what we're running (not merely different).
      if [ -n "$cached_version" ] && version_gt "$cached_version" "$VERSION"; then
        update_available="$cached_version"
      fi
      return
    fi
  fi

  # Cache is stale or missing: fetch in the background and write the cache.
  # The claim allows one attempt per FETCH_RETRY_SECONDS across all sessions,
  # so a failing fetch (offline, blocked) is not retried by every render.
  claim_slot "${UPDATE_CACHE_FILE}.lock" "$FETCH_RETRY_SECONDS" || return 0
  queue_job update_check_job
}

update_check_job() {
  local remote_version
  remote_version=$(http_get "${REPO_RAW}/VERSION" 3 | tr -d '[:space:]') || remote_version=""
  if [ -n "$remote_version" ]; then
    echo "$(date +%s) $remote_version" > "$UPDATE_CACHE_FILE"
  fi
}

# Map a Claude-status indicator to a numeric severity rank (higher = worse),
# returned in REPLY. maintenance ranks with minor so the default major-floor
# treats a planned window as non-alarming noise (shown only when min=minor).
claude_status_rank() {
  case "$1" in
    critical)          REPLY=3 ;;
    major)             REPLY=2 ;;
    minor|maintenance) REPLY=1 ;;
    *)                 REPLY=0 ;;
  esac
}

# Refresh the Claude-API-status cache (opt-in; see show_claude_status). Reads
# the last-known status into the cs_ts/cs_ind globals for THIS render, then,
# only if the cache is stale or missing, spawns a fully-detached background
# fetch (never blocks). Mirrors check_for_update; the cache line is "<epoch>
# <indicator>" = the status page's current overall indicator. We trust the
# indicator (Statuspage derives it from CURRENT component health) and do NOT
# escalate on open incidents: a mitigated 'monitoring' incident or a long-lived
# suspension leaves the indicator at 'none', and surfacing it would cry wolf
# while requests still work.
check_claude_status() {
  if [ -f "$CLAUDE_STATUS_CACHE_FILE" ]; then
    read -r cs_ts cs_ind < "$CLAUDE_STATUS_CACHE_FILE" 2>/dev/null || true
    case "$cs_ts" in *[!0-9]*) cs_ts="" ;; esac
    # Fresh enough: render uses cs_ind/cs_ts; do not touch the network.
    if [ -n "$cs_ts" ] && [ $(( NOW_EPOCH - cs_ts )) -lt "$claude_status_cache_seconds" ]; then
      return
    fi
  fi

  # Stale or missing: refresh in a detached background job. The render still
  # shows the last-known cs_ind (subject to the segment's staleness ceiling).
  # One attempt per FETCH_RETRY_SECONDS across all sessions: a failed fetch
  # writes nothing, so without the claim every render would retry it.
  claim_slot "${CLAUDE_STATUS_CACHE_FILE}.lock" "$FETCH_RETRY_SECONDS" || return 0
  queue_job claude_status_job
}

claude_status_job() {
  local body ind
  body=$(http_get "$CLAUDE_STATUS_URL" 3) || body=""
  # Write ONLY a well-formed body: a failed/garbage fetch (network blip, the
  # status page itself down, a proxied env that can't reach it) leaves the
  # previous cache untouched, so the bar never flashes a false "down".
  case "$body" in *'"indicator"'*) ;; *) body="" ;; esac
  if [ -n "$body" ]; then
    ind="none"
    [[ $body =~ \"indicator\"[[:space:]]*:[[:space:]]*\"([a-z]+)\" ]] && ind="${BASH_REMATCH[1]}"
    case "$ind" in none|minor|major|critical|maintenance) ;; *) ind="none" ;; esac
    echo "$(date +%s) $ind" > "$CLAUDE_STATUS_CACHE_FILE"
  fi
}

# Set promo_label and promo_end when a usage promotion is running now, and queue
# another look at Claude Code's state file when it changed. Fork-free. The cache
# is one line, "<checked>" or "<checked> <from> <to> <label>", matched whole, so
# nothing else can reach the terminal. The clock decides here on every render,
# so the badge starts and ends on time whatever the cache age.
check_usage_promo() {
  local line="" age=-1
  if [ -f "$PROMO_CACHE_FILE" ]; then
    IFS= read -r line 2>/dev/null < "$PROMO_CACHE_FILE" || true
    if [[ $line =~ $PROMO_CACHE_RE ]]; then
      age=$(( NOW_EPOCH - BASH_REMATCH[1] ))
      if [ -n "${BASH_REMATCH[2]}" ] && [ "$NOW_EPOCH" -ge "${BASH_REMATCH[3]}" ] \
         && [ "$NOW_EPOCH" -lt "${BASH_REMATCH[4]}" ]; then
        promo_end="${BASH_REMATCH[4]}" promo_label="${BASH_REMATCH[5]}"
      fi
      if [ "$age" -ge 0 ] && [ "$age" -lt "$PROMO_CHECK_INTERVAL" ]; then return 0; fi
      [ "$CLAUDE_STATE_FILE" -nt "$PROMO_CACHE_FILE" ] || return 0
    fi
  fi
  [ -f "$CLAUDE_STATE_FILE" ] || return 0
  claim_slot "${PROMO_CACHE_FILE}.lock" "$PROMO_RETRY_SECONDS" || return 0
  queue_job usage_promo_job
}

# ISO 8601 time with "Z" or a "+hh:mm" / "-hh:mm" offset to an epoch in REPLY.
# (iso_to_epoch ignores the offset.)
iso_offset_to_epoch() {
  local re='^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(\.[0-9]+)?(Z|([+-])([0-9]{2}):([0-9]{2}))$'
  local sign shift_secs
  [[ $1 =~ $re ]] || return 1
  sign="${BASH_REMATCH[4]}"
  shift_secs=$(( 10#${BASH_REMATCH[5]:-0} * 3600 + 10#${BASH_REMATCH[6]:-0} * 60 ))
  iso_to_epoch "${BASH_REMATCH[1]}" || return 1
  if [ "$sign" = "-" ]; then REPLY=$(( REPLY + shift_secs )); else REPLY=$(( REPLY - shift_secs )); fi
}

# Copy the promotion from Claude Code's state file to our cache. grep prints
# only the flag and two markers, so no account data from that file is held or
# stored. The claim allows one writer, so one fixed temp name is enough.
usage_promo_job() {
  local found flag="" from to label line
  found=$(LC_ALL=C tr -d '\r\n' < "$CLAUDE_STATE_FILE" 2>/dev/null | LC_ALL=C grep -oE \
    -e '"cached(FeatureFlags|GrowthBookFeatures)"[[:space:]]*:[[:space:]]*[{]' \
    -e '"cachedFeatureFlagsWithoutPlanAt"[[:space:]]*:[[:space:]]*[0-9]+' \
    -e "\"${PROMO_FLAG}\"[[:space:]]*:[[:space:]]*[{][^{}]*" 2>/dev/null) || return 0
  # No flags in the file (caught mid-write, or none fetched yet): keep the cache.
  case "$found" in *'"cachedFeatureFlags"'*|*'"cachedGrowthBookFeatures"'*) ;; *) return 0 ;; esac
  case "$found" in *"\"${PROMO_FLAG}\""*) flag="${found#*"\"${PROMO_FLAG}\""}" ;; esac
  fresh_epoch; line=$REPLY
  if [ -n "$flag" ]; then
    extract_from "$flag" "from"; from=$REPLY
    extract_from "$flag" "to"; to=$REPLY
    extract_from "$flag" "label"; label=$REPLY
    iso_offset_to_epoch "$from" || return 0; from=$REPLY
    iso_offset_to_epoch "$to" || return 0; to=$REPLY
    line="${line} ${from} ${to} ${label}"
    [[ $line =~ $PROMO_CACHE_RE ]] || return 0
  else
    # Some clients (editors, the SDK) fetch the flags without the account's
    # plan. The promotion is then missing whether or not it runs, so that says
    # nothing: keep the cache. Missing with the plan known means it is over.
    case "$found" in *'"cachedFeatureFlagsWithoutPlanAt"'*) return 0 ;; esac
  fi
  printf '%s\n' "$line" > "${PROMO_CACHE_FILE}.tmp" \
    && mv -f "${PROMO_CACHE_FILE}.tmp" "$PROMO_CACHE_FILE"
}

# Skip the background update check for diagnostic / management flags
# (they would race with cache deletion or pollute --dump-config output).
case "${1:-}" in
  --dump-config|--uninstall|--benchmark|--demo) ;;
  *) check_for_update ;;
esac

# ── Configuration ─────────────────────────────────────────────
# Defaults — toggle each segment on/off (true/false).
# To customise, create ~/.claude/statusline.conf with your overrides.
# That file is never overwritten by updates.
#
# Example ~/.claude/statusline.conf:
#   show_branch=false
#   show_cost=false
#
# Segment priorities (used by truncation — lower = kept longer):
#   1=dir+branch  2=context  3=model,usage,claude-status  4=cost  5=lines,dirty
#   6=ahead/behind,stash  7=duration  8=worktree  9=update

show_directory=true
show_branch=true
show_model=true
show_context_bar=true
show_lines_changed=true
show_dirty_count=true
show_ahead_behind=true
show_stash=true
# git_untracked=false adds `--untracked-files=no` to the status call, skipping
# the working-tree scan for untracked files — the only part of `git status` that
# scales with repo size. Speeds up large / network-mounted repos; the trade-off
# is that untracked files no longer count toward the dirty total. Default true
# keeps the current behaviour (untracked counted).
git_untracked=true
# git_timeout=N wraps the two git calls in a best-effort `timeout N` (or macOS
# `gtimeout`) so a hung NFS/SMB mount can't stall the render. 0 disables it
# (default; no behaviour change). Where no timeout command exists (e.g. stock
# macOS without coreutils) the raw call is used regardless.
git_timeout=0
# git_cache_seconds=N reuses each folder's git result for N seconds, shared by
# every session, and refreshes it in the background after that, so most
# renders run no git at all. A branch switch or dirty count can show up to N
# seconds (plus one refresh) late. 0 = run git on every render (pre-2.25).
git_cache_seconds=5
show_duration=true
show_worktree=true
show_cost=true
show_cost_rate=false
show_usage_5h=true
show_usage_7d=true
usage_label="countdown"
# Burn-rate forecast: when usage is on track to hit the limit BEFORE the window
# resets, the countdown label becomes a "▲time-to-limit" warning (e.g. ▲1h20m).
# Only appears when you're over an even pace, so it stays quiet otherwise.
usage_forecast=true
# Model-scoped weekly swap (on by default): some plans carry a per-model weekly
# limit ("Fable"/"Opus" rows on claude.ai) alongside the all-models one. When
# that scoped limit is HIGHER — i.e. it's the one that will throttle you first —
# the wk bar swaps to it ("wk:Fable (…) 36%"). The data only exists in the OAuth
# usage API (Claude Code doesn't forward it on stdin), so this keeps the
# background usage fetch alive even on stdin-native Claude Code — fail-silent,
# cached, never on the render hot path. false = plain all-models wk bar (and no
# OAuth fetch when stdin already covers the numbers).
usage_scoped=true
# "2x usage (9d4h)" next to the usage bars while Anthropic runs a usage
# promotion for your account, with the time left; nothing otherwise. Read from
# Claude Code's own state file (~/.claude.json): no request, nothing to set up.
show_usage_promo=true
# "new: moving bars" at the end of the bar, for one week from the first render
# that printed it, on a Claude Code that can run the moving bars add-on. Only
# where there is room for it beside everything else, and never once you have
# used the add-on. With a line1/line2/line3 of your own it shows only where
# the mod_hint token is named. false = never.
show_mod_hint=true
show_pr=true
pr_link=true
# Claude API status (status.claude.com). Opt-in early-warning segment: polls
# the public Statuspage in the background and shows a badge ONLY when Claude is
# degraded (nothing when healthy). Off by default — it adds an outbound host.
# claude_status_min is the floor: 'major' (default) shows only major/critical
# outages; 'minor' also surfaces minor degradation + maintenance windows.
# It's an early warning, not ground truth — it can lag a live incident.
# claude_status_cache_seconds is the background poll interval (also the link's
# OSC 8 hyperlink reuses the pr_link toggle).
show_claude_status=false
claude_status_min=major
claude_status_cache_seconds=300
usage_cache_seconds=600
# Opt-in: when an update is detected, download and install it in the
# background automatically (atomic; never touches statusline.conf/settings.json).
auto_update=false
# Opt-in: keep ~/.claude/.statusline-sessions/<session_id>.json up to date
# with the session's context window size, tokens in context, context %, the
# auto-compact point and the folder, for other local tools (a terminal panel,
# say). Only the status line is told the real window size (1M vs 200k); hooks
# never see it. The file is rewritten only when a value changes, and the bar's
# own output is the same either way.
session_file=false
auto_hide=true
use_icons=true
# Icon set: 'classic' (default — today's glyphs) or 'modern' (refreshed:
# directory ↱, branch ⑂, lines-changed ⇄, duration ⏱; model ◆ unchanged).
# use_icons=false drops all icons regardless of icon_set.
icon_set="classic"
context_warn_threshold=auto
# On by default: when the bar is wider than the terminal, drop low-priority
# segments (lowest first) until it fits, instead of wrapping. Pairs with
# dir_style=auto, which collapses the path first. Set false to never drop.
enable_truncation=true
max_width=""
use_groups=false
group_open="["
group_close="]"
colour_theme="default"
show_vim_mode=true
show_agent=true
show_tokens=false
show_effort=true
show_fast_mode=true
bar_width=10
# Progress-bar gradient (on by default). 'true' = the theme's own gradient
# ramp (the 'default' theme's is a green->red heat ramp); 'false' = a flat
# single colour; 'heat' = a fixed green->yellow->orange->red ramp on any
# theme. Pure-bash integer lerp (no measurable cost); no-op under mono/NO_COLOR.
bar_gradient=true
branch_max_length=""
# Directory display: 'auto' (default — full path when the line fits the
# terminal width, basename when it would overflow), 'full' (always the whole
# path), or 'basename' (always just the last folder). 'auto' needs a known
# width (COLUMNS, which Claude Code sets; or max_width/tput).
dir_style="auto"
# Multi-line layout. 'layout' selects a preset; line1/line2/line3 (left UNSET
# by default — do not declare them here) override it per line with a
# space-separated list of segment-name tokens. Presets: classic (default —
# all metrics on line 1, the live activity on line 2), three-line, stacked.
# An explicitly set line (even line2="") wins over the preset for that line.
# See statusline.conf.example for the full token vocabulary.
layout="classic"
show_activity=true
activity_ttl_seconds=120
activity_colour=true
activity_fresh_seconds=45
activity_pulse=false
activity_scanner=false
# Consumed by the agent-rows and moving-bars mods (mods/agent-rows,
# mods/moving-bars) and statusline-subagent.js; declared here so it appears
# in --dump-config alongside everything else
subagent_rows=true

# Load user overrides (if any).
# Note: this file has the same trust level as .bashrc — it can contain
# arbitrary bash code. Only modify it yourself or via trusted tools.
# Capture the env theme override BEFORE sourcing the conf, so a (stray) conf
# line setting STATUSLINE_THEME can't clobber the real env value. This is the
# env-only knob --demo uses to preview a theme.
_env_theme="${STATUSLINE_THEME:-}"
# Set by the moving bars mod, never by a person (see mark_above).
_env_above="${STATUSLINE_ABOVE:-}"
STATUSLINE_CONF="${SCRIPT_DIR}/statusline.conf"
# shellcheck disable=SC1090
[ -f "$STATUSLINE_CONF" ] && . "$STATUSLINE_CONF"
shopt -u failglob nullglob
set +f

# Apply the env override after the conf so it always wins. A STATUSLINE_THEME
# line in the conf is therefore a harmless no-op (it's an environment-only knob,
# not a config key — use colour_theme to set the theme in the conf).
[ -n "$_env_theme" ] && colour_theme="$_env_theme"

# SECURITY (S2): re-pin the update source from the value captured BEFORE the conf
# load. This neutralises a conf line that tries to set REPO_RAW (or export
# STATUSLINE_REPO_RAW) to repoint the self-updater — the update source can only
# come from a real environment variable, never from the sourced config file.
REPO_RAW="${_ENV_REPO_RAW:-$REPO_RAW_DEFAULT}"
# Same S2 re-pin for the Claude-status fetch source (captured near the top).
CLAUDE_STATUS_URL="${_ENV_CLAUDE_STATUS_URL:-$CLAUDE_STATUS_URL_DEFAULT}"

# Backwards compatibility: accept old name
[ "${show_usage_weekly:-}" = "true" ] && show_usage_7d=true
[ "${show_usage_weekly:-}" = "false" ] && show_usage_7d=false

# --demo preview mode: the --demo dispatch re-invokes this script per theme with
# STATUSLINE_DEMO=1 so the preview is clean and complete regardless of the user's
# terminal width or git state: never truncate, show just the folder basename, and
# drop the noisy git-state segments, so each theme's colours and gradient bars are
# what stand out. (The canonical scene is built in the --demo branch below;
# docs/assets/themes/generate-theme-demos.sh renders the same scene to SVG.)
if [ "${STATUSLINE_DEMO:-}" = "1" ]; then
  enable_truncation=false
  dir_style="basename"
  show_dirty_count=false
  show_ahead_behind=false
  show_stash=false
  # Keep the preview deterministic: the scoped-weekly swap reads the REAL
  # usage cache, which would vary the canned wk bar per machine/account.
  usage_scoped=false
  show_usage_promo=false
  show_mod_hint=false
fi

# ── Post-config CLI Flags ─────────────────────────────────────
# These flags need the resolved config (defaults + statusline.conf),
# but must run BEFORE we read stdin, fetch caches, or hit the network.
case "${1:-}" in
  --dump-config)
    # Print resolved config as alphabetically-sorted key=value pairs.
    # Reflects defaults overridden by ~/.claude/statusline.conf.
    {
      printf 'auto_hide=%s\n'              "${auto_hide}"
      printf 'auto_update=%s\n'            "${auto_update}"
      printf 'bar_gradient=%s\n'           "${bar_gradient}"
      printf 'bar_width=%s\n'              "${bar_width}"
      printf 'branch_max_length=%s\n'      "${branch_max_length}"
      printf 'claude_status_cache_seconds=%s\n' "${claude_status_cache_seconds}"
      printf 'claude_status_min=%s\n'      "${claude_status_min}"
      printf 'show_claude_status=%s\n'     "${show_claude_status}"
      printf 'dir_style=%s\n'              "${dir_style}"
      printf 'colour_theme=%s\n'           "${colour_theme}"
      printf 'context_warn_threshold=%s\n' "${context_warn_threshold}"
      printf 'enable_truncation=%s\n'      "${enable_truncation}"
      printf 'git_cache_seconds=%s\n'      "${git_cache_seconds}"
      printf 'git_timeout=%s\n'            "${git_timeout}"
      printf 'git_untracked=%s\n'          "${git_untracked}"
      printf 'group_close=%s\n'            "${group_close}"
      printf 'group_open=%s\n'             "${group_open}"
      printf 'icon_set=%s\n'               "${icon_set}"
      printf 'layout=%s\n'                 "${layout}"
      printf 'line1=%s\n'                  "${line1:-}"
      printf 'line2=%s\n'                  "${line2:-}"
      printf 'line3=%s\n'                  "${line3:-}"
      printf 'max_width=%s\n'              "${max_width}"
      printf 'activity_colour=%s\n'        "${activity_colour}"
      printf 'activity_fresh_seconds=%s\n' "${activity_fresh_seconds}"
      printf 'activity_pulse=%s\n'         "${activity_pulse}"
      printf 'activity_scanner=%s\n'       "${activity_scanner}"
      printf 'activity_ttl_seconds=%s\n'   "${activity_ttl_seconds}"
      printf 'show_activity=%s\n'          "${show_activity}"
      printf 'show_agent=%s\n'             "${show_agent}"
      printf 'show_ahead_behind=%s\n'      "${show_ahead_behind}"
      printf 'show_branch=%s\n'            "${show_branch}"
      printf 'show_context_bar=%s\n'       "${show_context_bar}"
      printf 'show_cost=%s\n'              "${show_cost}"
      printf 'show_cost_rate=%s\n'         "${show_cost_rate}"
      printf 'show_directory=%s\n'         "${show_directory}"
      printf 'show_dirty_count=%s\n'       "${show_dirty_count}"
      printf 'show_duration=%s\n'          "${show_duration}"
      printf 'show_effort=%s\n'            "${show_effort}"
      printf 'show_fast_mode=%s\n'         "${show_fast_mode}"
      printf 'show_lines_changed=%s\n'     "${show_lines_changed}"
      printf 'show_model=%s\n'             "${show_model}"
      printf 'pr_link=%s\n'                "${pr_link}"
      printf 'session_file=%s\n'           "${session_file}"
      printf 'show_pr=%s\n'                "${show_pr}"
      printf 'show_stash=%s\n'             "${show_stash}"
      printf 'show_tokens=%s\n'            "${show_tokens}"
      printf 'show_usage_5h=%s\n'          "${show_usage_5h}"
      printf 'show_usage_7d=%s\n'          "${show_usage_7d}"
      printf 'show_usage_promo=%s\n'       "${show_usage_promo}"
      printf 'show_mod_hint=%s\n'          "${show_mod_hint}"
      printf 'show_vim_mode=%s\n'          "${show_vim_mode}"
      printf 'show_worktree=%s\n'          "${show_worktree}"
      printf 'subagent_rows=%s\n'          "${subagent_rows}"
      printf 'usage_cache_seconds=%s\n'    "${usage_cache_seconds}"
      printf 'usage_label=%s\n'            "${usage_label}"
      printf 'usage_forecast=%s\n'         "${usage_forecast}"
      printf 'usage_scoped=%s\n'           "${usage_scoped}"
      printf 'use_groups=%s\n'             "${use_groups}"
      printf 'use_icons=%s\n'              "${use_icons}"
    } | LC_ALL=C sort
    exit 0
    ;;
  --uninstall)
    # Interactive removal of all files installed under ~/.claude/.
    # Mirrors the file list under "Manual removal" in docs/install.md. statusline.conf is
    # handled separately so the user can keep their config.
    UNINSTALL_FILES=(
      "${SCRIPT_DIR}/statusline-command.sh"
      "${SCRIPT_DIR}/statusline-helper.js"
      "${SCRIPT_DIR}/statusline-subagent.js"
      "${SCRIPT_DIR}/.statusline-version"
      "${SCRIPT_DIR}/.statusline-update-cache"
      "${SCRIPT_DIR}/.statusline-usage-cache"
      "${SCRIPT_DIR}/.statusline-usage-backoff"
      "${SCRIPT_DIR}/.statusline-activity-cache"
      "${SCRIPT_DIR}/.statusline-node-path"
      "${SCRIPT_DIR}/.statusline-compact-cache"
      "${SCRIPT_DIR}/.statusline-claude-status-cache"
      "${SCRIPT_DIR}/.statusline-promo-cache"
      "${SCRIPT_DIR}/.statusline-promo-cache.tmp"
      "${SCRIPT_DIR}/.statusline-mod-hint"
      "${SCRIPT_DIR}/statusline.conf.example"
    )
    UNINSTALL_DIRS=(
      "${SCRIPT_DIR}/.statusline-transcript-cache"
      "${SCRIPT_DIR}/.statusline-sessions"
    )
    echo "This will remove the following files:"
    for f in "${UNINSTALL_FILES[@]}"; do
      echo "  $f"
    done
    for d in "${UNINSTALL_DIRS[@]}"; do
      echo "  $d/ (directory)"
    done
    echo "  ${SCRIPT_DIR}/.statusline-activity-cache.* (per-session activity caches)"
    echo "  ${SCRIPT_DIR}/.statusline-git-cache.* (per-folder git caches)"
    echo "  ${SCRIPT_DIR}/.statusline-*.lock (claim files)"
    echo ""
    echo "Your config file (${SCRIPT_DIR}/statusline.conf) will be kept"
    echo "unless you confirm its removal in a follow-up prompt."
    echo ""
    response=""
    read -r -p "Continue? [y/N] " response || response=""
    case "$response" in
      y|Y)
        take_update_lock || exit 1
        clean_update_files
        for f in "${UNINSTALL_FILES[@]}"; do
          rm -f "$f"
        done
        # Per-session activity caches (.statusline-activity-cache.<id>), per-folder
        # git caches (.statusline-git-cache.<hash>) and the fetch claim files
        rm -f "${SCRIPT_DIR}"/.statusline-activity-cache.* "${SCRIPT_DIR}"/.statusline-git-cache.* \
          "${SCRIPT_DIR}"/.statusline-*.lock 2>/dev/null || true
        for d in "${UNINSTALL_DIRS[@]}"; do
          rm -rf "$d"
        done
        echo "Removed installed files."
        # Let go before the next question: somebody may leave it open for longer
        # than the lock lasts, and would then take another update's lock away.
        release_claim "$update_lock" "$update_token"
        trap - EXIT
        conf_response=""
        if [ -f "${SCRIPT_DIR}/statusline.conf" ]; then
          read -r -p "Also remove ${SCRIPT_DIR}/statusline.conf? [y/N] " conf_response || conf_response=""
          case "$conf_response" in
            y|Y)
              # The moving bars mod keeps a copy from before its settings tab changed
              # the file. It goes with the file, and stays with it.
              rm -f "${SCRIPT_DIR}/statusline.conf" "${SCRIPT_DIR}/statusline.conf.before-settings"
              echo "Removed ${SCRIPT_DIR}/statusline.conf."
              ;;
            *)
              echo "Kept ${SCRIPT_DIR}/statusline.conf."
              if [ -f "${SCRIPT_DIR}/statusline.conf.before-settings" ]; then
                echo "Kept ${SCRIPT_DIR}/statusline.conf.before-settings too: your settings from before the moving bars mod changed them."
              fi
              ;;
          esac
        fi
        echo ""
        echo "Now remove the \"statusLine\" block from ${SCRIPT_DIR}/settings.json manually."
        exit 0
        ;;
      *)
        echo "Cancelled."
        exit 1
        ;;
    esac
    ;;
  --benchmark)
    # Time N end-to-end runs (default 5) against a realistic canned payload:
    # current directory as cwd (so git work is included when run in a repo),
    # stdin rate limits, and a tiny transcript so the activity path executes.
    # Usage: statusline-command.sh --benchmark [runs]
    # Set STATUSLINE_PROFILE=1 for a per-phase breakdown of a single run.
    bench_runs="${2:-5}"
    case "$bench_runs" in ''|*[!0-9]*|0) bench_runs=5 ;; esac
    bench_t0=$(date +%s%N 2>/dev/null) || bench_t0=""
    case "$bench_t0" in
      ''|*[!0-9]*)
        echo "--benchmark needs GNU date with %N (millisecond) support." >&2
        exit 1
        ;;
    esac
    # Fixed path (not $$) so repeat benchmarks reuse one transcript-cache entry
    bench_tr="${TMPDIR:-/tmp}/.statusline-bench.jsonl"
    printf '%s\n' '{"timestamp":"2026-01-01T00:00:00Z","message":{"content":[{"type":"tool_use","id":"b1","name":"Read","input":{"file_path":"/tmp/bench.ts"}}]}}' > "$bench_tr"
    bench_json="{\"cwd\":\"$PWD\",\"session_id\":\"benchmark00\",\"transcript_path\":\"$bench_tr\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":42,\"context_window_size\":200000,\"total_input_tokens\":84000},\"total_cost_usd\":1.23,\"rate_limits\":{\"five_hour\":{\"used_percentage\":42,\"resets_at\":$(( NOW_EPOCH + 7200 ))},\"seven_day\":{\"used_percentage\":71,\"resets_at\":$(( NOW_EPOCH + 86400 ))}}}"
    echo "Benchmarking ${bench_runs} runs (cwd: $PWD)..."
    bench_i=0 bench_total=0 bench_min="" bench_max=""
    while [ "$bench_i" -lt "$bench_runs" ]; do
      bench_t0=$(date +%s%N)
      printf '%s' "$bench_json" | bash "$0" > /dev/null 2>&1 || true
      bench_t1=$(date +%s%N)
      bench_ms=$(( (bench_t1 - bench_t0) / 1000000 ))
      echo "  run $(( bench_i + 1 )): ${bench_ms} ms"
      bench_total=$(( bench_total + bench_ms ))
      if [ -z "$bench_min" ] || [ "$bench_ms" -lt "$bench_min" ]; then bench_min=$bench_ms; fi
      if [ -z "$bench_max" ] || [ "$bench_ms" -gt "$bench_max" ]; then bench_max=$bench_ms; fi
      bench_i=$(( bench_i + 1 ))
    done
    echo "min ${bench_min} ms · avg $(( bench_total / bench_runs )) ms · max ${bench_max} ms"
    rm -f "$bench_tr" "${SCRIPT_DIR}/.statusline-activity-cache.benchmar" \
      "${SCRIPT_DIR}/.statusline-sessions/benchmark00.json" 2>/dev/null
    exit 0
    ;;
  --demo)
    # Preview a theme (or all eight) with a realistic canned payload, without
    # touching the user's statusline.conf. Re-invokes this script per theme
    # with STATUSLINE_THEME set; the child renders normally (no recursion).
    # Usage: statusline-command.sh --demo [theme|all]
    demo_themes="default nord dracula solarized tokyo-night catppuccin matrix mono"
    case "${2:-all}" in
      all|'') : ;;
      *) demo_themes="$2" ;;
    esac
    # Canonical preview scene (also rendered to the README's per-theme SVGs by
    # docs/assets/themes/generate-theme-demos.sh): a 1M-context model name (which
    # exercises the " context" trim and matches the 1M window), varied bar fills
    # (low 5h, mid context, near-full weekly) so the whole green->red gradient
    # range shows, tokens kept below the auto-compact warning band, and both
    # usage windows kept UNDER pace (weekly resets soon, an end-of-week scene) so
    # the theme preview stays clean and deterministic with no ▲ forecast/warning.
    demo_json="{\"cwd\":\"$PWD\",\"model\":{\"display_name\":\"Opus 4.8 (1M context)\"},\"context_window\":{\"used_percentage\":78,\"context_window_size\":1000000,\"total_input_tokens\":780000},\"total_cost_usd\":0.45,\"rate_limits\":{\"five_hour\":{\"used_percentage\":37,\"resets_at\":$(( NOW_EPOCH + 8400 ))},\"seven_day\":{\"used_percentage\":98,\"resets_at\":$(( NOW_EPOCH + 3600 ))}}}"
    for demo_t in $demo_themes; do
      printf '%s\n' "── ${demo_t} ──"
      printf '%s' "$demo_json" | STATUSLINE_THEME="$demo_t" STATUSLINE_DEMO=1 bash "$0" 2>/dev/null || true
      printf '\n\n'
    done
    exit 0
    ;;
esac

# ── Claude API status refresh (opt-in, default off) ──────────
# Reaches here only on a normal render (every management flag above exits), so
# --dump-config/--benchmark/--demo/--uninstall never trigger a fetch. Detached,
# never blocks; sets cs_ind/cs_ts for the segment built later.
cs_ind="" cs_ts=""
[ "$show_claude_status" = "true" ] && check_claude_status

# ── Usage promotion refresh ──────────────────────────────────
promo_label="" promo_end=""
[ "$show_usage_promo" = "true" ] && check_usage_promo

# ── Auto-update (opt-in) ─────────────────────────────────────
# With auto_update=true, once the background check has flagged a newer
# version (update_available, read from the cache by check_for_update),
# install it. Detached so it never holds the render's stdout open — the
# download is longer than the version probe. Only a clean version string
# is acted on. STATUSLINE_AUTOUPDATE_SYNC runs it inline (tests only).
if [ "$auto_update" = "true" ] && [ -n "$update_available" ]; then
  case "$update_available" in
    ''|*[!0-9.]*) ;;
    *)
      if [ -n "${STATUSLINE_AUTOUPDATE_SYNC:-}" ]; then
        run_auto_update "$update_available" > /dev/null 2>&1
      else
        spawn_detached run_auto_update "$update_available"
      fi
      ;;
  esac
fi

# ── Colour Themes ────────────────────────────────────────────
# Respect NO_COLOR standard (https://no-color.org/)
[ -n "${NO_COLOR:-}" ] && colour_theme="mono"

# Truecolour (24-bit) support. The named themes carry exact hex palettes; with
# truecolour we emit them as-is (38;2;r;g;b), otherwise we fall back to the
# nearest xterm-256 colour (38;5;N) so Terminal.app and older terminals still
# get sensible colours. Explicit STATUSLINE_TRUECOLOR wins over the COLORTERM
# heuristic (and lets the tests pin a mode).
case "${STATUSLINE_TRUECOLOR:-}" in
  1|true)  TRUECOLOR=1 ;;
  0|false) TRUECOLOR=0 ;;
  *) case "${COLORTERM:-}" in *truecolor*|*24bit*) TRUECOLOR=1 ;; *) TRUECOLOR=0 ;; esac ;;
esac

# Map a channel value (0-255) to its nearest xterm-256 cube index (0-5).
# Cube levels are 0,95,135,175,215,255; the cutoffs below are the midpoints.
cube_index() {
  if   [ "$1" -lt 48 ];  then REPLY=0
  elif [ "$1" -lt 115 ]; then REPLY=1
  elif [ "$1" -lt 155 ]; then REPLY=2
  elif [ "$1" -lt 195 ]; then REPLY=3
  elif [ "$1" -lt 235 ]; then REPLY=4
  else                        REPLY=5
  fi
}

# Real ESC/BEL bytes, defined early so the colour helpers and themes below can
# emit GENUINE escape bytes (not the literal text "\033"). The line-1 metric is
# printed with %s (never %b — see line-1 render), so the script's own colours
# must already be real ESC, and an untrusted field carrying the printable text
# "\033" can never be decoded into a live control sequence. BSD sed (stock
# macOS) does not interpret \x1b, so the bytes are interpolated from bash.
ESC_CH=$'\x1b'
BEL_CH=$'\x07'

# Convert a 6-hex colour to an SGR fg escape, truecolour or nearest-256.
# Pure bash (no forks); returns real-ESC "<ESC>[...m" text via REPLY.
tc_clr() {
  local h="$1" r g b ri gi bi
  r=$(( 16#${h:0:2} )); g=$(( 16#${h:2:2} )); b=$(( 16#${h:4:2} ))
  if [ "$TRUECOLOR" = "1" ]; then
    REPLY="${ESC_CH}[38;2;${r};${g};${b}m"
    return
  fi
  cube_index "$r"; ri=$REPLY
  cube_index "$g"; gi=$REPLY
  cube_index "$b"; bi=$REPLY
  REPLY="${ESC_CH}[38;5;$(( 16 + 36*ri + 6*gi + bi ))m"
}

# Assign every CLR_* role from a positional hex list (truecolour-aware).
# Order: dir branch model opus fable add del warn info dim
#        bar_ok bar_med bar_high pace ramp0 ramp1 ramp2 ramp3
apply_palette() {
  tc_clr "$1";    CLR_DIR=$REPLY
  tc_clr "$2";    CLR_BRANCH=$REPLY
  tc_clr "$3";    CLR_MODEL=$REPLY
  tc_clr "$4";    CLR_MODEL_OPUS=$REPLY
  tc_clr "$5";    CLR_MODEL_FABLE=$REPLY
  tc_clr "$6";    CLR_ADD=$REPLY
  tc_clr "$7";    CLR_DEL=$REPLY
  tc_clr "$8";    CLR_WARN=$REPLY
  tc_clr "$9";    CLR_INFO=$REPLY
  tc_clr "${10}"; CLR_DIM=$REPLY
  tc_clr "${11}"; CLR_BAR_OK=$REPLY
  tc_clr "${12}"; CLR_BAR_MED=$REPLY
  tc_clr "${13}"; CLR_BAR_HIGH=$REPLY
  tc_clr "${14}"; CLR_PACE=$REPLY
  tc_clr "${15}"; CLR_RAMP0=$REPLY
  tc_clr "${16}"; CLR_RAMP1=$REPLY
  tc_clr "${17}"; CLR_RAMP2=$REPLY
  tc_clr "${18}"; CLR_RAMP3=$REPLY
  # Raw ramp hexes kept for the smooth per-cell gradient bar (bar_gradient).
  RAMP_HEX="${15} ${16} ${17} ${18}"
  CLR_RESET="${ESC_CH}[0m"
}

apply_theme() {
  case "${colour_theme:-default}" in
    # Named palettes are spread across a saturation/temperature ladder so no
    # two read alike, rendered in truecolour (256-colour fallback). Role order:
    # dir branch model opus fable add del warn info dim
    # bar_ok bar_med bar_high pace ramp0 ramp1 ramp2 ramp3.
    nord)        # MUTED — cool steel/slate (Nord)
      apply_palette 81a1c1 b48ead 88c0d0 d08770 b48ead a3be8c bf616a ebcb8b 8fbcbb 4c566a a3be8c ebcb8b bf616a 5e81ac a3be8c ebcb8b d08770 bf616a ;;
    dracula)     # NEON — electric, maximum saturation (Dracula)
      apply_palette bd93f9 ff79c6 8be9fd ffb86c bd93f9 50fa7b ff5555 f1fa8c 8be9fd 6272a4 50fa7b f1fa8c ff5555 ff79c6 50fa7b f1fa8c ffb86c ff5555 ;;
    solarized)   # EARTHY — vintage, desaturated, teal + amber (Solarized)
      apply_palette 2aa198 6c71c4 268bd2 cb4b16 6c71c4 859900 dc322f b58900 2aa198 586e75 859900 b58900 dc322f d33682 859900 b58900 cb4b16 dc322f ;;
    tokyo-night) # DEEP — midnight royal-blue + violet base, neon accents
      apply_palette 5a7bf0 9d7cd8 7dcfff ff9e64 9d7cd8 9ece6a f7768e e0af68 7dcfff 565f89 9ece6a e0af68 f7768e ff007c 9ece6a e0af68 ff9e64 f7768e ;;
    catppuccin)  # SOFT PASTEL — warm lavender/peach (Catppuccin Mocha)
      apply_palette b4befe cba6f7 89dceb fab387 cba6f7 a6e3a1 f38ba8 f9e2af 89dceb 6c7086 a6e3a1 f9e2af f38ba8 f5c2e7 a6e3a1 94e2d5 f9e2af fab387 ;;
    matrix)      # MONOCHROME — phosphor digital-rain green, separated by brightness
      apply_palette 00ff41 22ff88 00cc33 aaffaa 22ff88 00ff00 008f11 9eff5e 22ff88 005f00 008f11 00ff00 9eff5e d6ffd6 005f00 008f11 00cc33 00ff00 ;;
    mono)
      CLR_DIR="" CLR_BRANCH="" CLR_MODEL="" CLR_MODEL_OPUS="" CLR_MODEL_FABLE=""
      CLR_ADD="" CLR_DEL="" CLR_WARN="" CLR_INFO="" CLR_DIM=""
      CLR_BAR_OK="" CLR_BAR_MED="" CLR_BAR_HIGH="" CLR_PACE=""
      CLR_RAMP0="" CLR_RAMP1="" CLR_RAMP2="" CLR_RAMP3=""
      RAMP_HEX=""
      CLR_RESET=""
      ;;
    *) # default — original colours
      CLR_DIR="${ESC_CH}[0;36m"     # cyan
      CLR_BRANCH="${ESC_CH}[0;35m"  # magenta
      CLR_MODEL="${ESC_CH}[0;34m"   # blue
      CLR_MODEL_OPUS="${ESC_CH}[38;5;208m" # orange (Opus tier)
      CLR_MODEL_FABLE="${ESC_CH}[38;5;141m" # purple (Fable tier)
      CLR_ADD="${ESC_CH}[0;32m"     # green
      CLR_DEL="${ESC_CH}[0;31m"     # red
      CLR_WARN="${ESC_CH}[0;33m"    # yellow
      CLR_INFO="${ESC_CH}[0;36m"    # cyan
      CLR_DIM="${ESC_CH}[0;90m"    # dark grey
      CLR_BAR_OK="${ESC_CH}[0;32m"  # green
      CLR_BAR_MED="${ESC_CH}[0;33m" # yellow
      CLR_BAR_HIGH="${ESC_CH}[0;31m" # red
      CLR_PACE="${ESC_CH}[38;5;199m"  # hot pink pacing marker
      CLR_RAMP0="${ESC_CH}[38;5;40m"  CLR_RAMP1="${ESC_CH}[38;5;220m" # todo-bar gradient
      CLR_RAMP2="${ESC_CH}[38;5;208m" CLR_RAMP3="${ESC_CH}[38;5;196m" # green->yellow->orange->red (heat)
      # Hex stops for the smooth gradient bar — a green->red "heat" ramp.
      RAMP_HEX="2ecc40 ffdc00 ff851b ff4136"
      CLR_RESET="${ESC_CH}[0m"
      ;;
  esac
}

apply_theme

# Icon glyphs that DIFFER between the 'classic' (default) and 'modern' sets are
# exposed as ICON_* variables and consumed at their build sites. All other
# glyphs (model ◆, agent ▸, fast ⚡, dirty ●, stash ≡, worktree ⊞, ahead/behind
# ↑↓, update ↑, cost $, context-warn ▲) are identical in both sets and stay
# inline. use_icons=false zeroes every ICON_* (fork-free, pure assignment).
apply_icon_set() {
  ICON_DIR="" ICON_BRANCH="" ICON_LINES="" ICON_DURATION=""
  [ "$use_icons" = "true" ] || return 0
  case "${icon_set:-classic}" in
    modern)
      ICON_DIR="↱ " ICON_BRANCH="⑂ " ICON_LINES="⇄ " ICON_DURATION="⏱ " ;;
    *) # classic — byte-identical to the pre-2.19 icons
      ICON_BRANCH="↱ " ;;   # dir / lines / duration have no icon in classic
  esac
}
apply_icon_set

# ── End Configuration ─────────────────────────────────────────

# Read stdin without a fork where bash can (mapfile, bash 4+): this is the
# last subshell on a warm render. Bash 3.2 (stock macOS) keeps $(cat). Never
# `read -r -d ''`: it silently yields nothing on MSYS2 (see CLAUDE.md).
if [ "${BASH_VERSINFO[0]:-3}" -ge 4 ]; then
  mapfile -t _in_lines
  if [ "${#_in_lines[@]}" -gt 0 ]; then
    printf -v input '%s\n' "${_in_lines[@]}"; input="${input%$'\n'}"
  else
    input=""
  fi
  unset _in_lines
else
  input=$(cat)
fi
sl_profile "startup+config"

# ── JSON Parsing Helpers ──────────────────────────────────────
# These extract values from the JSON input using bash regex since
# jq is not available in MSYS2/Git Bash on Windows by default.
# All four variants share common regex logic. The _from variants
# accept an explicit JSON string; the plain variants use $input.
# Results return via the REPLY global: $(fn) command substitutions
# fork a subshell (15-25ms each under MSYS), and these run ~40x/render.

# Extract a string value by key from a JSON string
# Usage: extract_from "$json" "key"; value=$REPLY
# Decode JSON string escapes (\\ \/ \" \n \t \r \b \f) in a value; result in
# REPLY. Single-pass, chunk-based, pure bash (no forks). The fast-path returns
# the value untouched when it has no backslash — the common case for every
# macOS/Linux path and model name. The motivating case is the Windows cwd,
# which JSON encodes with "\\" separators (otherwise rendered as doubled "\\").
# A naive global "\\"->"\" replace mis-decodes a "\\" adjacent to a real "\n"
# escape; scanning left-to-right one backslash at a time is correct. \uXXXX is
# left literal (rare in the fields we extract; bash 3.2 can't decode it cheaply).
json_unescape() {
  local s="$1"
  case $s in
    *\\*) ;;                     # has a backslash — decode below
    *) REPLY=$s; return ;;       # fast path: nothing to unescape
  esac
  local out="" chunk c
  while [ -n "$s" ]; do
    chunk=${s%%\\*}              # text before the next backslash
    if [ "$chunk" = "$s" ]; then # no further backslash
      out+=$s; break
    fi
    out+=$chunk
    c=${s:${#chunk}+1:1}        # the char escaped by that backslash
    case $c in
      n)  out+=$'\n' ;;
      t)  out+=$'\t' ;;
      r)  out+=$'\r' ;;
      b)  out+=$'\b' ;;
      f)  out+=$'\f' ;;
      /)  out+='/'   ;;
      \\) out+='\'   ;;
      \") out+='"'   ;;
      '') out+='\'   ;;          # trailing lone backslash
      *)  out+="\\$c" ;;         # unknown escape — keep both bytes verbatim
    esac
    s=${s:${#chunk}+2}          # past chunk + backslash + escaped char
  done
  REPLY=$out
}

extract_from() {
  local json="$1" key="$2"
  local pattern="\"$key\"[[:space:]]*:[[:space:]]*\"([^\"]*)\""
  REPLY=""
  if [[ $json =~ $pattern ]]; then
    json_unescape "${BASH_REMATCH[1]}"
  fi
}

# Extract a numeric value by key from a JSON string
# Usage: extract_num_from "$json" "key"; value=$REPLY
extract_num_from() {
  local json="$1" key="$2"
  local pattern="\"$key\"[[:space:]]*:[[:space:]]*([0-9]+\.?[0-9]*)"
  REPLY=""
  if [[ $json =~ $pattern ]]; then
    REPLY="${BASH_REMATCH[1]}"
  fi
}

# Extract a JSON object block by key, returning content between { }
# Handles one level of nested braces (e.g., inner objects within the block).
# Usage: extract_block "$json" "key"; value=$REPLY
extract_block() {
  local json="$1" key="$2"
  local pattern="\"$key\"[[:space:]]*:[[:space:]]*\{(([^{}]|\{[^}]*\})+)\}"
  REPLY=""
  if [[ $json =~ $pattern ]]; then
    REPLY="${BASH_REMATCH[1]}"
  fi
}

# Convenience wrappers that operate on the global $input
extract()     { extract_from "$input" "$1"; }
extract_num() { extract_num_from "$input" "$1"; }

# ESC_CH / BEL_CH are defined near tc_clr (above) so the theme constants can
# carry real ESC bytes; they are reused here for sanitize/visible_width.

# Strip ANSI escape sequences and control characters from untrusted strings.
# Handles CSI (ESC[...), OSC terminated by BEL or ST (ESC\), and DCS/APC.
# Pure bash, result in REPLY: the old sed|tr pipeline cost ~4 forks per call
# and this runs up to 8 times per render.
sanitize() {
  local val="$1" pat
  # CSI sequences (ESC [ ... letter)
  pat="${ESC_CH}\[[0-9;]*[a-zA-Z]"
  while [[ $val =~ $pat ]]; do val="${val//"${BASH_REMATCH[0]}"/}"; done
  # OSC terminated by BEL (ESC ] ... BEL)
  pat="${ESC_CH}\][^${BEL_CH}]*${BEL_CH}"
  while [[ $val =~ $pat ]]; do val="${val//"${BASH_REMATCH[0]}"/}"; done
  # OSC terminated by ST (ESC ] ... ESC \)
  pat="${ESC_CH}\][^${ESC_CH}]*${ESC_CH}\\\\"
  while [[ $val =~ $pat ]]; do val="${val//"${BASH_REMATCH[0]}"/}"; done
  # DCS/SOS/PM/APC (ESC P/X/_/^ ... ESC \)
  pat="${ESC_CH}[PX_^][^${ESC_CH}]*${ESC_CH}\\\\"
  while [[ $val =~ $pat ]]; do val="${val//"${BASH_REMATCH[0]}"/}"; done
  # Remaining control characters (C0 + DEL), including stray ESC bytes
  val="${val//[[:cntrl:]]/}"
  REPLY="$val"
}

# Visible width of a segment for truncation (in REPLY). Segments carry
# theme colours as literal \033[..m text — and the PR segment may carry a
# literal OSC 8 hyperlink wrapper — so strip those patterns (plus any raw
# ESC SGR, defensively) in pure bash. The old printf|sed pipeline cost 3
# forks per segment.
visible_width() {
  local s="$1" pat
  # OSC 8 hyperlink wrappers — real ESC form (the colours/links now carry real
  # ESC bytes), then the legacy literal "\033" form defensively.
  pat="${ESC_CH}\]8;[^${ESC_CH}]*${ESC_CH}\\\\"
  while [[ $s =~ $pat ]]; do s="${s//"${BASH_REMATCH[0]}"/}"; done
  pat='\\033\]8;[^\\]*\\033\\\\'
  while [[ $s =~ $pat ]]; do s="${s//"${BASH_REMATCH[0]}"/}"; done
  # SGR sequences — real ESC, then legacy literal "\033".
  pat="${ESC_CH}\[[0-9;]*[a-zA-Z]"
  while [[ $s =~ $pat ]]; do s="${s//"${BASH_REMATCH[0]}"/}"; done
  pat='\\033\[[0-9;]*[a-zA-Z]'
  while [[ $s =~ $pat ]]; do s="${s//"${BASH_REMATCH[0]}"/}"; done
  REPLY=${#s}
  visible_text="$s"
}

hint_width_known() {
  local odd="${1//[[:ascii:]]/}" sign
  # One by one and quoted, not as one [set]: bash 3.2 compares a set by sort
  # order, and macOS sorts Chinese letters and these signs as equal.
  if [ -n "$odd" ]; then
    for sign in │ → ✓ ✗ ⚒ ░ █ … · ─ ▶ ⠋ ⠙ ⠸ ⠴ ✦ ▲ ↑ ↓ ↱ ⑂ ⇄ ⏱ ● ◆ ▸ ≡ ⊞; do
      odd="${odd//"$sign"/}"
    done
  fi
  [ -z "$odd" ]
}

# ── Extract Fields ────────────────────────────────────────────

# Working directory: prefer workspace.current_dir, fall back to top-level cwd
cwd=""
extract_block "$input" "workspace"; ws_block=$REPLY
if [ -n "$ws_block" ]; then extract_from "$ws_block" "current_dir"; cwd=$REPLY; fi
if [ -z "$cwd" ]; then extract "cwd"; cwd=$REPLY; fi

# Sanitize cwd before using it in git commands (defends against directory traversal)
sanitize "$cwd"; cwd=$REPLY

# Session ID: keys the activity cache so parallel sessions never clobber
# each other's line 2 (Claude Code sends a stable per-session UUID)
extract "session_id"; session_id=$REPLY
session_id="${session_id//[^a-zA-Z0-9-]/}"

# Claude Code's own version ("version":"2.1.358"), read once and reused: what
# the context percentage counts against, the row margin and the moving bars
# hint all go by it. Only ever compared, never printed. Empty when stdin does
# not tell it (a test payload, or a very old Claude Code).
extract "version"; cc_version=$REPLY

# Model display name: prefer model.display_name (new schema), fall back to top-level
model=""
extract_block "$input" "model"; model_block=$REPLY
if [ -n "$model_block" ]; then extract_from "$model_block" "display_name"; model=$REPLY; fi
if [ -z "$model" ]; then extract "display_name"; model=$REPLY; fi
# Drop the redundant " context" from window-size suffixes to save space:
# "Opus 4.8 (1M context)" -> "Opus 4.8 (1M)". Only touches that exact pattern.
model="${model/ context)/)}"
# Strip ANSI/control bytes like every other displayed field (defence in depth;
# the %s line-1 print already blocks decoded escape *text*, this blocks raw bytes).
sanitize "$model"; model=$REPLY

# Context window usage: prefer context_window.used_percentage (new schema), fall back.
# The fallback only runs when rate_limits is absent (old flat schema) to avoid
# matching rate_limits.five_hour.used_percentage by accident.
used=""
extract_block "$input" "context_window"; cw_block=$REPLY
if [ -n "$cw_block" ]; then extract_num_from "$cw_block" "used_percentage"; used=$REPLY; fi
if [ -z "$used" ]; then
  rl_check='"rate_limits"[[:space:]]*:'
  if [[ ! $input =~ $rl_check ]]; then extract_num "used_percentage"; used=$REPLY; fi
fi

# Context window total size in tokens
context_size=""
if [ -n "$cw_block" ]; then extract_num_from "$cw_block" "context_window_size"; context_size=$REPLY; fi
if [ -z "$context_size" ]; then extract_num "context_window_size"; context_size=$REPLY; fi

# Transcript path (for live activity — new in CC 2.1+)
extract "transcript_path"; transcript_path=$REPLY

# Cumulative session cost in USD
extract_num "total_cost_usd"; total_cost=$REPLY

# Lines changed during this session
extract_num "total_lines_added"; lines_added=$REPLY
extract_num "total_lines_removed"; lines_removed=$REPLY

# Session duration in milliseconds
extract_num "total_duration_ms"; duration_ms=$REPLY

# Worktree name — extract from worktree block to avoid collision with agent.name
worktree=""
extract_block "$input" "worktree"; wt_block=$REPLY
if [ -n "$wt_block" ]; then
  extract_from "$wt_block" "name"
  sanitize "$REPLY"; worktree=$REPLY
fi
# Fallback: workspace.git_worktree covers ANY linked git worktree (CC 2.1.145+),
# not just --worktree sessions
if [ -z "$worktree" ] && [ -n "$ws_block" ]; then
  extract_from "$ws_block" "git_worktree"
  sanitize "$REPLY"; worktree=$REPLY
fi

# ── Working Directory ─────────────────────────────────────────
# Replace home directory prefix with ~ for a shorter display
home_dir="$HOME"
# The tilde goes through a variable: bash 3.2 (macOS /bin/bash) keeps the
# backslash of a literal "\~" in the replacement and showed "\~/proj" (#75).
sl_tilde='~'
short_cwd="${cwd/#$home_dir/$sl_tilde}"
sanitize "$short_cwd"; short_cwd=$REPLY

sl_profile "stdin+fields"
# ── Git Info ──────────────────────────────────────────────────
# Detect branch, dirty count, ahead/behind, and stash count.
# Every git call goes through git_ro (see there): the folder can hold somebody
# else's repo, and a repo's own settings can name programs for git to start.
# Guard: cwd must be a real directory to avoid traversal via crafted JSON.
#
# Result cache (git_cache_seconds, default 5): each folder's result is cached
# in ~/.claude/.statusline-git-cache.<hash>, shared by every session. A fresh
# result is shown as is (no git at all). Once it is older than
# git_cache_seconds it is still shown, however old (after a sleep it may be
# hours old, for one render), and a detached background job refreshes it for
# the next render (one job per folder at a time). The render itself only runs
# git when it has no result at all: the first render in a folder, or after a
# git setting changed. This keeps git out of the render's process tree, so
# Claude Code's tree kill of a cancelled render can't leave a suspended git.exe
# behind on Windows (see spawn_detached), and cuts git runs from two per render
# per session to about two per folder every git_cache_seconds. The cost: a
# dirty count or branch switch can show up to git_cache_seconds plus one
# refresh late. git_cache_seconds=0 turns the cache off (every render runs
# git, as before).
branch=""
dirty_count=""
ahead_count=""
behind_count=""
stash_count=""
# Optional best-effort timeout prefix (git_timeout>0) so a hung network mount
# can't stall the render; resolved once, empty when disabled or no timeout cmd.
git_tmo=""
case "${git_timeout:-0}" in
  ''|*[!0-9]*|0) ;;
  *) if command -v timeout > /dev/null 2>&1; then git_tmo="timeout ${git_timeout}"
     elif command -v gtimeout > /dev/null 2>&1; then git_tmo="gtimeout ${git_timeout}"; fi ;;
esac
# git_untracked=false skips the untracked-file scan (the only part of
# `git status` that scales with working-tree size).
git_uflag=""; [ "$git_untracked" = "false" ] && git_uflag="--untracked-files=no"
git_status_wanted=false
if [ "$show_branch" = "true" ] || [ "$show_dirty_count" = "true" ] || [ "$show_ahead_behind" = "true" ]; then
  git_status_wanted=true
fi
# The settings that change what git reports. A cached result written under
# other settings is ignored, so a conf edit shows on the very next render.
git_sig="${git_status_wanted}${git_uflag}"

# Fork-free 32-bit FNV-1a hash of $1 into REPLY (8 hex digits): a short,
# filename-safe cache key for a folder path.
fnv_hash() {
  local s="$1" h=2166136261 i c
  for (( i = 0; i < ${#s}; i++ )); do
    printf -v c '%d' "'${s:i:1}"
    h=$(( ((h ^ c) * 16777619) & 0xFFFFFFFF ))
  done
  printf -v REPLY '%08x' "$h"
}

# Run git in folder $1 with the remaining arguments, read-only and without
# starting programs the repo itself names. A repo is a folder like any other:
# it can arrive in a zip with its own .git, or inside a clone, and showing its
# branch must not run anything it brought along.
#   core.fsmonitor=false          no file-monitor program (and no overhead)
#   safe.bareRepository=explicit  skip a bare repo found by walking up from the
#                                 folder; a clone can carry one as plain files
#   GIT_NO_LAZY_FETCH, GIT_ALLOW_PROTOCOL  never fetch a missing object, which
#                                 would start the repo's own transport command
#                                 (the second covers git older than 2.45)
#   fetch.bundleURI=              nor through the repo's bundle address, which
#                                 those older ones fetch before the second
#                                 variable is looked at
#   lfs.storage=                  git-lfs keeps its copies in the repo's own
#                                 .git/lfs, not in a folder the repo picked
# The settings and variables are ignored by a git that does not know them.
git_ro() {
  local dir="$1"
  shift
  # shellcheck disable=SC2086  # $git_tmo is an intentional optional command prefix
  GIT_NO_LAZY_FETCH=1 GIT_ALLOW_PROTOCOL=none $git_tmo git -C "$dir" --no-optional-locks \
    -c core.fsmonitor=false -c safe.bareRepository=explicit \
    -c fetch.bundleURI= -c lfs.storage= "$@" 2>/dev/null
}

# Can git read the work tree without starting a program the repo names? `git
# status` runs a file through its filter when it has to compare the contents,
# and the filter's command comes from the settings. Filters in the user's own
# settings (git-lfs, normally) are the user's choice; one in the repo's own
# config is not, and its name can be anything, so it can't be switched off with
# -c. $1 = git dir, $2 = common dir. Fails (= do not read) when the repo's
# config has a [filter] section, an [include] (which can bring one in), an lfs
# extension (a command git-lfs runs), or can't be read. Section names can't be
# escaped or split in git's config format, so a text search finds them all; a
# subsection can hold backslashes, so any backslash in an [lfs "..."] counts.
# With $3 = local, a value that is a network address fails too (//server/..., or
# the same with backslashes, quotes, a continued line, ":(optional)" or
# "%(prefix)/" in it): git opens the files its settings name (core.excludesFile),
# and Windows may offer the user's login to that server. A url is left out: only
# a fetch uses it. These are the spellings we know of, not a full list.
# -a: with a zero byte in the file, grep -v takes it for a binary and passes no
# lines on.
git_config_plain() {
  local f rc net='=[[:space:]"]*((/|\\\\)"*(/|\\\\)|:"*\(|%"*\("*p)|(^|[^\\])(\\\\)*\\[[:space:]]*$'
  for f in "$2/config" "$1/config.worktree"; do
    case "$f" in */config.worktree) [ -e "$f" ] || continue ;; esac
    rc=0
    LC_ALL=C grep -qiE '\[(filter|include)|\[lfs(\.|[[:space:]]+"(extension|[^"]*\\))' "$f" 2>/dev/null || rc=$?
    [ "$rc" -eq 1 ] || return 1   # 1 = read to the end, nothing found
    [ "$3" = "local" ] || continue
    rc=0
    LC_ALL=C grep -aviE '^[[:space:]]*(push)?url[[:space:]]*=' "$f" 2>/dev/null | LC_ALL=C grep -qE "$net" || rc=$?
    [ "$rc" -eq 1 ] || return 1
  done
  return 0
}

# Is path $1 on a network share?
on_share() {
  case "$1" in [/\\][/\\]*) return 0 ;; esac
  return 1
}

# Is git dir $2 the one the .git in folder $1 (with a slash at the end) leads
# to? True for a normal repo, a linked worktree and a submodule. Not when the
# repo's core.worktree points somewhere else, at the home folder for one: git
# would read the files there and hand them to the user's own filters.
git_owns_tree() {
  local e="${1}.git" p=""
  if [ -f "$e" ]; then
    IFS= read -r p < "$e" || true
    p="${p%$'\r'}"; p="${p#gitdir: }"
    case "$p" in /*|[A-Za-z]:*) e="$p" ;; *) e="${1}${p}" ;; esac
  fi
  [ "$e" -ef "$2" ]
}

# Does every name in folder $1's index stay inside the work tree? git checks a
# name when it adds it, but not when it reads an index that came with the
# folder, so "../../notes.txt" or "//server/x" there is a file git opens and
# filters. In this output a backslash is always written double. A failed listing
# counts as a bad name. "a:b.txt" is a drive on Windows and a plain name elsewhere.
git_names_inside() {
  local rc=0 root='/|\\\\|[A-Za-z]:'
  case "${OSTYPE:-}" in linux*|darwin*|*bsd*) root='/|\\\\' ;; esac
  { git_ro "$1" -c core.quotePath=false ls-files --full-name ':(top)' || echo /; } \
    | LC_ALL=C grep -qE '^"?('"$root"')|(^"?|/|\\\\)\.\.(/|\\\\|"?$)' || rc=$?
  [ "$rc" -eq 1 ]
}

# Branch, detached commit and ahead/behind of folder $1 from the refs alone:
# no file of the work tree is opened, so there is no dirty count.
git_probe_refs() {
  local ab
  if git_c_head=$(git_ro "$1" symbolic-ref -q HEAD); then
    git_c_head="${git_c_head#refs/heads/}"
  else
    git_c_oid=$(git_ro "$1" rev-parse -q --verify HEAD) || git_c_oid=""
    git_c_head=""
    if [ -n "$git_c_oid" ]; then git_c_head="(detached)"; fi
  fi
  if [ "$show_ahead_behind" = "true" ]; then
    ab=$(git_ro "$1" rev-list --count --left-right 'HEAD...@{upstream}') || ab=""
    case "$ab" in
      *[!0-9$'\t']*|'') ;;
      *$'\t'*) git_c_ahead="${ab%%$'\t'*}"; git_c_behind="${ab##*$'\t'}" ;;
    esac
  fi
  return 0
}

# Run the git calls for folder $1 and parse them into the git_c_* globals.
# With a cache file $2, also store the result there atomically (temp file +
# rename), so a reader in another session never sees a half-written file.
git_probe() {
  local dir="$1" key="$1" base file="$2" dirs="" st="" line rest headers=0 ab nl tmp git_abs="" common_abs="" in_tree="" top="" where=local
  git_c_repo=false git_c_common="" git_c_oid="" git_c_head=""
  git_c_ahead="" git_c_behind="" git_c_entries=""
  # The folder can be a link into a repo (a junction). git goes up from the real
  # folder, but Git Bash reads "link/.." as the folder the link is in, and the
  # checks below would look at other files than git does. So: the real folder.
  case "${OSTYPE:-}" in
    msys*|cygwin*)
      rest=$(CDPATH="" cd -P -- "$dir" 2>/dev/null && pwd -W 2>/dev/null) || rest=""
      [ -z "$rest" ] || dir="$rest"
      ;;
  esac
  base="${dir%/}"   # "" for /, so that "$base/.git" is never "//.git", a share
  # Repo gate doubles as git-dir discovery: --git-dir for the gate itself,
  # --git-common-dir for the stash log (linked worktrees share the stash in
  # the common dir) and the repo's config. --show-cdup is the way up to the top
  # of the work tree ("../../", empty at the top). One fork for all. The "end"
  # keeps $(...) from eating a line break that belongs to the last path.
  dirs=$(git_ro "$dir" rev-parse --is-inside-work-tree --show-cdup --git-dir --git-common-dir && echo end) || dirs=""
  dirs="${dirs%$'\n'end}"
  if [ -n "$dirs" ]; then
    git_c_repo=true
    git_c_common="${dirs##*$'\n'}"
    # Exactly four lines, or a path holds a line break and can't be split
    # back: then in_tree stays empty and the files are not read. (Outside a
    # work tree the second line can be missing; there are no files to read.)
    nl="${dirs//[!$'\n']/}"
    if [ "${#nl}" -eq 3 ]; then
      in_tree="${dirs%%$'\n'*}"; rest="${dirs#*$'\n'}"
      top="$base/${rest%%$'\n'*}"; rest="${rest#*$'\n'}"
      git_abs="${rest%%$'\n'*}"; common_abs="$git_c_common"
      case "$git_abs" in /*|[A-Za-z]:*|\\*) ;; *) git_abs="$base/$git_abs" ;; esac
      case "$common_abs" in /*|[A-Za-z]:*|\\*) ;; *) common_abs="$base/$common_abs" ;; esac
    fi
    # A project on this PC whose repo sits on a share: git has been there by
    # now (rev-parse opens it) and the question below can go there once more,
    # so this does not keep the share out of it. It stops the bar from reading
    # files by what a repo there says. A project that is on a share itself is
    # where the user put it. That can be behind a drive letter, and then git
    # knows the top folder by the share's address.
    if on_share "$dir"; then
      where=share
    elif on_share "$git_abs" || on_share "$common_abs" || on_share "$git_c_common"; then
      if [ "$in_tree" = "true" ] && on_share "$(git_ro "$dir" rev-parse --show-toplevel)"; then
        where=share
      else
        in_tree="" git_c_common=""
      fi
    fi
    # One `status --porcelain=v2 --branch` call provides the branch name,
    # ahead/behind, and the dirty count — replacing three git forks plus
    # their wc/tr/cut pipelines. Header lines are parsed in pure bash; the
    # entry count is the number of lines left after them.
    # A submodule is a repo with settings of its own, so its files are left
    # alone (--ignore-submodules=dirty): one that moved to another commit
    # counts as dirty, one with edits inside does not.
    if [ "$git_status_wanted" = "true" ] && [ "$in_tree" = "true" ]; then
      if git_owns_tree "$top" "$git_abs" && git_config_plain "$git_abs" "$common_abs" "$where" \
         && git_names_inside "$dir"; then
        # shellcheck disable=SC2086  # $git_uflag is an intentional optional arg
        st=$(git_ro "$dir" status --porcelain=v2 --branch --ignore-submodules=dirty $git_uflag) || st=""
      fi
      # Not allowed to read the files, or git could not without a fetch.
      if [ -z "$st" ]; then git_probe_refs "$dir"; fi
      if [ -n "$st" ]; then
        # One positional parameter per line, split by the shell: time linear
        # in the size of git's output. Never run a pattern expansion over all
        # of $st: in bash 3.2 (macOS) ${st//pattern/} takes time that grows
        # with the cube of the length (17 s for 40 changed files), so the
        # refresh job of a large change set ran at full CPU for hours.
        # noglob, or every "? path" line would be tried as a glob.
        local IFS=$'\n'
        set -f
        # shellcheck disable=SC2086  # split on newlines on purpose
        set -- $st
        set +f
        IFS=$' \t\n'
        for line in "$@"; do
          case "$line" in
            "# branch.oid "*)  git_c_oid="${line#"# branch.oid "}" ;;
            "# branch.head "*) git_c_head="${line#"# branch.head "}" ;;
            "# branch.ab "*)
              ab="${line#"# branch.ab "}"        # "+A -B"
              git_c_ahead="${ab%% *}"; git_c_ahead="${git_c_ahead#+}"
              git_c_behind="${ab##* }"; git_c_behind="${git_c_behind#-}"
              ;;
            "#"*) ;;
            *) break ;;
          esac
          headers=$(( headers + 1 ))
        done
        git_c_entries=$(( $# - headers ))
      fi
    fi
  fi
  [ -n "$file" ] || return 0
  [ -d "$file" ] && return 0   # never move the result INTO a stray directory
  tmp="${file}.tmp.$$.$RANDOM"
  # Stamp the time the result was taken, not the render's start: on a loaded
  # PC a render can take seconds, and a cache born that old would look stale
  # on the very next render and keep a refresh permanently in flight.
  fresh_epoch
  if printf '%s\n' "$REPLY" "$git_sig" "$key" "$git_c_repo" "$git_c_common" "$git_c_oid" \
       "$git_c_head" "$git_c_ahead" "$git_c_behind" "$git_c_entries" "end" > "$tmp" 2>/dev/null; then
    mv -f "$tmp" "$file" 2>/dev/null || rm -f "$tmp" 2>/dev/null || true
  else
    rm -f "$tmp" 2>/dev/null || true
  fi
}

# Read folder $2's cached result from file $1 into git_c_ts and the git_c_*
# globals. Fails when the file is missing or torn, belongs to another folder
# (a hash collision) or was written under other settings.
git_cache_read() {
  local ts sig dir repo common oid head ahead behind entries endm
  [ -f "$1" ] || return 1
  { IFS= read -r ts; IFS= read -r sig; IFS= read -r dir; IFS= read -r repo
    IFS= read -r common; IFS= read -r oid; IFS= read -r head; IFS= read -r ahead
    IFS= read -r behind; IFS= read -r entries; IFS= read -r endm
  } < "$1" 2>/dev/null || return 1
  [ "$endm" = "end" ] && [ "$dir" = "$2" ] && [ "$sig" = "$git_sig" ] || return 1
  case "$ts" in ''|*[!0-9]*) return 1 ;; esac
  case "$repo" in true|false) ;; *) return 1 ;; esac
  git_c_ts=$ts git_c_repo=$repo git_c_common=$common git_c_oid=$oid git_c_head=$head
  git_c_ahead=$ahead git_c_behind=$behind git_c_entries=$entries
}

# Background job (via spawn_detached): refresh folder $1's cache $2, then
# release its lock (held under token $3). On ~1 in 37 runs it also sweeps old
# caches.
git_refresh_job() {
  hold_claim "${2}.lock" "$3"
  git_probe "$1" "$2"
  release_claim "${2}.lock" "$3"
  if [ $(( NOW_EPOCH % 37 )) -eq 0 ]; then sweep_old_caches; fi
}

git_c_repo=false git_c_common="" git_c_oid="" git_c_head=""
git_c_ahead="" git_c_behind="" git_c_entries="" git_c_ts=0
case "${git_cache_seconds:-}" in ''|*[!0-9]*) git_cache_seconds=0 ;; esac
# How long a render waits (in 0.1s ticks) for a cold probe's result before
# rendering without git for this one refresh. Env override for tests.
GIT_COLD_WAIT_TICKS="${STATUSLINE_GIT_COLD_WAIT_TICKS:-20}"
case "$GIT_COLD_WAIT_TICKS" in ''|*[!0-9]*) GIT_COLD_WAIT_TICKS=20 ;; esac
if [ -n "$cwd" ] && [ -d "$cwd" ]; then
  if [ "$git_cache_seconds" -eq 0 ]; then
    git_probe "$cwd" ""
  else
    fnv_hash "$cwd"
    GIT_CACHE_FILE="${SCRIPT_DIR}/.statusline-git-cache.${REPLY}"
    git_age=-1 git_have=false
    if git_cache_read "$GIT_CACHE_FILE" "$cwd"; then git_have=true; git_age=$(( NOW_EPOCH - git_c_ts )); fi
    if [ "$git_have" = "true" ]; then
      # Fresh: shown as is. Stale (or a clock step): shown, and refreshed by
      # one detached job per folder; a render that finds the lock held just
      # shows the old result.
      if { [ "$git_age" -lt 0 ] || [ "$git_age" -ge "$git_cache_seconds" ]; } \
         && claim_slot "${GIT_CACHE_FILE}.lock" 60; then
        queue_job git_refresh_job "$cwd" "$GIT_CACHE_FILE" "$CLAIM_TOKEN"
      fi
    else
      # No result for this folder yet (first render here, or a git setting
      # changed). The probe runs detached under the folder's lock, never in
      # the render's process tree (v2.27.0: the last in-tree git is gone), and
      # the render waits a short while for its result so the branch still
      # shows at once. A probe slower than the wait (huge or network repo)
      # finishes in the background and shows on the next render instead of
      # being cancelled and restarted every refresh. When another render
      # already holds the lock its probe is the one waited for.
      if claim_slot "${GIT_CACHE_FILE}.lock" 60; then
        spawn_detached git_refresh_job "$cwd" "$GIT_CACHE_FILE" "$CLAIM_TOKEN"
      fi
      git_cold_i=0
      while [ "$git_cold_i" -lt "$GIT_COLD_WAIT_TICKS" ]; do
        if git_cache_read "$GIT_CACHE_FILE" "$cwd"; then git_have=true; break; fi
        sleep 0.1 2>/dev/null || sleep 1
        git_cold_i=$(( git_cold_i + 1 ))
      done
    fi
  fi
fi

if [ "$git_c_repo" = "true" ]; then
  git_common="$git_c_common"
  if [ "$show_ahead_behind" = "true" ]; then
    ahead_count="$git_c_ahead"
    behind_count="$git_c_behind"
  fi
  if [ "$show_dirty_count" = "true" ] && [ -n "$git_c_entries" ]; then
    dirty_count="$git_c_entries"
  fi
  if [ "$show_branch" = "true" ]; then
    if [ "$git_c_head" = "(detached)" ]; then
      branch="${git_c_oid:0:7}"
    else
      branch="$git_c_head"
    fi
    sanitize "$branch"; branch=$REPLY
    if [ -n "$branch_max_length" ] && [ "${#branch}" -gt "$branch_max_length" ] 2>/dev/null; then
      branch="${branch:0:$branch_max_length}…"
    fi
  fi

  # Stash count: the reflog at logs/refs/stash holds one line per stash,
  # so a pure-bash line count replaces `git stash list | wc -l`.
  if [ "$show_stash" = "true" ]; then
    stash_count=0
    case "$git_common" in
      /*|[A-Za-z]:*) stash_log="$git_common/logs/refs/stash" ;;
      *)             stash_log="$cwd/$git_common/logs/refs/stash" ;;
    esac
    if [ -f "$stash_log" ]; then
      while IFS= read -r stash_line || [ -n "$stash_line" ]; do
        stash_count=$(( stash_count + 1 ))
      done < "$stash_log"
    fi
  fi
fi

sl_profile "git"
# ── Live Activity (transcript parsing via Node.js helper) ────
# Reads Claude Code's JSONL transcript for tool/agent/todo activity.
# Runs in background; uses cached result from previous invocation.
ACTIVITY_CACHE_FILE="${SCRIPT_DIR}/.statusline-activity-cache"
# Key the cache by session so parallel sessions each get their own line 2
[ -n "$session_id" ] && ACTIVITY_CACHE_FILE="${SCRIPT_DIR}/.statusline-activity-cache.${session_id:0:8}"
HELPER_SCRIPT="${SCRIPT_DIR}/statusline-helper.js"
NODE_PATH_FILE="${SCRIPT_DIR}/.statusline-node-path"
activity_line=""
activity_has_colour=false

# Background job (via spawn_detached): run the Node helper, then release this
# session's helper lock (held under token $1). On ~1 in 37 runs it also sweeps
# old caches.
activity_helper_job() {
  local token="$1" node_bin="" ran=false
  hold_claim "${ACTIVITY_CACHE_FILE}.lock" "$token"
  # --live (v2.26.0): the helper leaves elapsed slots ({T<epoch>}/{A<epoch>})
  # that expand_live_tokens fills on every render, so a running tool's timer
  # no longer needs a helper run per refresh. An older helper ignores the flag
  # (it then ticks itself, as before).
  set -- "$HELPER_SCRIPT" "$transcript_path" "$ACTIVITY_CACHE_FILE" --live
  [ "$activity_colour" = "true" ] && set -- "$@" --colour
  # Under a version manager (mise, asdf, volta, nodenv) the `node` on PATH is
  # a shim that works out which version to run on every start, which costs
  # several times the helper's own work. The helper records the binary it
  # ran as; start that one directly for as long as it exists.
  if [ -f "$NODE_PATH_FILE" ]; then
    IFS= read -r node_bin < "$NODE_PATH_FILE" 2>/dev/null || true
  fi
  case "$node_bin" in
    /*)
      if [ -f "$node_bin" ] && [ -x "$node_bin" ]; then
        if "$node_bin" "$@" 2>/dev/null; then
          ran=true
        else
          # There, but it does not run (a library went with an upgrade): the
          # helper exits 0 whenever node gets as far as running it. Forget
          # the binary, or the activity line would stay off for good.
          rm -f "$NODE_PATH_FILE" 2>/dev/null
        fi
      fi
      ;;
  esac
  if [ "$ran" = "false" ]; then node "$@" 2>/dev/null || true; fi
  release_claim "${ACTIVITY_CACHE_FILE}.lock" "$token"
  if [ $(( NOW_EPOCH % 37 )) -eq 0 ]; then sweep_old_caches; fi
}

# Short duration into REPLY, matching the helper's formatDuration (1h5m,
# 2m30s, 12s). Pure bash.
format_elapsed() {
  local s=$1
  if [ "$s" -ge 3600 ]; then REPLY="$(( s / 3600 ))h$(( (s % 3600) / 60 ))m"
  elif [ "$s" -ge 60 ]; then REPLY="$(( s / 60 ))m$(( s % 60 ))s"
  else REPLY="${s}s"
  fi
}

# Fill the helper's live elapsed slots from this render's clock (v2.26.0):
# {T<epoch>} is a running tool (shows "..." under 5s, then the duration),
# {A<epoch>} a running agent (the duration from 1s). The timer and its heat
# tier advance on every refresh without re-running the helper. Heat tokens
# are inserted here and mapped, or stripped, with the other tokens by
# apply_activity_tokens. Each slot is replaced once; the loop is bounded.
expand_live_tokens() {
  local kind start el heat repl n=0
  while [ "$n" -lt 8 ] && [[ $activity_line =~ \{([TA])([0-9]+)\} ]]; do
    n=$(( n + 1 ))
    kind=${BASH_REMATCH[1]} start=${BASH_REMATCH[2]}
    el=$(( NOW_EPOCH - start ))
    [ "$el" -lt 0 ] && el=0
    if [ "$kind" = "T" ] && [ "$el" -lt 5 ]; then
      repl="..."
    elif [ "$kind" = "A" ] && [ "$el" -lt 1 ]; then
      repl=""
    else
      format_elapsed "$el"
      if [ "$el" -lt 30 ]; then heat="{h1}"; elif [ "$el" -lt 120 ]; then heat="{h2}"; else heat="{h3}"; fi
      repl=" ${heat}${REPLY}{d}"
    fi
    activity_line="${activity_line/"${BASH_REMATCH[0]}"/$repl}"
  done
}

# Map the helper's zero-width colour tokens to theme colours. Tokens are
# plain text, so they survive both sanitize layers; only fixed CLR_*
# constants are ever substituted in, never input. {d} re-asserts the
# line-wide dim instead of resetting, mirroring build_progress_bar. While
# the cache is older than activity_fresh_seconds the colours are dropped,
# so stale data reads as stale (the old all-dim look). {s} is a spinner
# slot: the frame comes from the clock, so it animates at whatever rate
# Claude Code re-runs the script (e.g. refreshInterval=1).
apply_activity_tokens() {
  case "$activity_line" in *"{"*"}"*) ;; *) return 0 ;; esac
  local stale=false spin="▶" flash="" t
  case "$activity_fresh_seconds" in ''|*[!0-9]*) activity_fresh_seconds=45 ;; esac
  [ $(( NOW_EPOCH - cached_act_ts )) -gt "$activity_fresh_seconds" ] && stale=true
  if [ "$activity_colour" = "true" ] && [ "$stale" = "false" ]; then
    case $(( NOW_EPOCH % 4 )) in
      0) spin="⠋" ;; 1) spin="⠙" ;; 2) spin="⠸" ;; *) spin="⠴" ;;
    esac
    # Substitute RAW escape bytes (not literal \033 text): line 2 is printed
    # with %s, so printf %b never runs over transcript-derived content and
    # cannot be tricked into decoding \n, \u, ... smuggled into the cache.
    # ${CLR_X//\\033/$ESC_CH} converts the theme constants without a fork.
    local W="${CLR_WARN//\\033/$ESC_CH}" A="${CLR_ADD//\\033/$ESC_CH}"
    local E="${CLR_DEL//\\033/$ESC_CH}" I="${CLR_INFO//\\033/$ESC_CH}"
    local DM="${CLR_DIM//\\033/$ESC_CH}"
    local H1="${CLR_BAR_OK//\\033/$ESC_CH}" H2="${CLR_BAR_MED//\\033/$ESC_CH}"
    local H3="${CLR_BAR_HIGH//\\033/$ESC_CH}"
    local R0="${CLR_RAMP0//\\033/$ESC_CH}" R1="${CLR_RAMP1//\\033/$ESC_CH}"
    local R2="${CLR_RAMP2//\\033/$ESC_CH}" R3="${CLR_RAMP3//\\033/$ESC_CH}"
    local need_22=false pulse_pfx="" scanner_due=false
    # Opt-in pulse: the running label breathes by alternating bold/faint on
    # epoch parity, one step per re-render (WCAG-safe at any refresh rate)
    if [ "${activity_pulse:-false}" = "true" ] && [ -n "$W" ]; then
      if [ $(( NOW_EPOCH % 2 )) -eq 0 ]; then pulse_pfx="${ESC_CH}[1m"; else pulse_pfx="${ESC_CH}[2m"; fi
      need_22=true
    fi
    # Opt-in scanner: queue a KITT bar while something has been running long
    # enough to earn a heat tier (the helper emits {h2}/{h3} past 30s)
    if [ "${activity_scanner:-false}" = "true" ]; then
      case "$activity_line" in *"{h2}"*|*"{h3}"*) scanner_due=true ;; esac
    fi
    if [ -n "$A" ]; then
      flash="${ESC_CH}[1m${A}"
      # Bold/faint on the line: make {d} also clear intensity (SGR 22), else
      # the {O} flash or pulse bleeds into the rest of line 2
      case "$activity_line" in *"{O}"*) need_22=true ;; esac
    fi
    [ "$need_22" = "true" ] && DM="${ESC_CH}[22m${DM}"
    activity_line="${activity_line//'{s}'/${W}${spin}${DM}}"
    activity_line="${activity_line//'{w}'/${pulse_pfx}$W}"
    activity_line="${activity_line//'{o}'/$A}"
    activity_line="${activity_line//'{e}'/$E}"
    activity_line="${activity_line//'{i}'/$I}"
    activity_line="${activity_line//'{O}'/$flash}"
    activity_line="${activity_line//'{h1}'/$H1}"
    activity_line="${activity_line//'{h2}'/$H2}"
    activity_line="${activity_line//'{h3}'/$H3}"
    activity_line="${activity_line//'{r0}'/$R0}"
    activity_line="${activity_line//'{r1}'/$R1}"
    activity_line="${activity_line//'{r2}'/$R2}"
    activity_line="${activity_line//'{r3}'/$R3}"
    activity_line="${activity_line//'{d}'/$DM}"
    # Scanner: an 8-cell track with a theme-accent cell sweeping left-right-
    # left, one step per re-render. Appended last so the width trim drops it
    # first on narrow terminals.
    if [ "$scanner_due" = "true" ]; then
      local P="${CLR_PACE//\\033/$ESC_CH}"
      local scan_pos=$(( NOW_EPOCH % 14 )) scan_i=0 scan_track=""
      [ "$scan_pos" -gt 7 ] && scan_pos=$(( 14 - scan_pos ))
      while [ "$scan_i" -lt 8 ]; do
        if [ "$scan_i" -eq "$scan_pos" ]; then
          scan_track+="${P}█${DM}"
        else
          scan_track+="─"
        fi
        scan_i=$(( scan_i + 1 ))
      done
      activity_line="${activity_line}  │  ${scan_track}"
    fi
    activity_has_colour=true
  else
    # Colour disabled or data stale: strip tokens for the plain dim look
    activity_line="${activity_line//'{s}'/▶}"
    for t in w o e i O h1 h2 h3 r0 r1 r2 r3 d; do
      activity_line="${activity_line//"{$t}"/}"
    done
  fi
}

if [ "$show_activity" = "true" ] && [ -n "$transcript_path" ] && [ -f "$transcript_path" ]; then
  if command -v node > /dev/null 2>&1 && [ -f "$HELPER_SCRIPT" ]; then
    # Marker touched only when we actually spawn the helper, so a fork-free
    # `-nt` compare against the transcript detects new transcript content.
    ACTIVITY_SEEN_FILE="${ACTIVITY_CACHE_FILE}.seen"

    # Read the PREVIOUS run's cache first: its "next" hint decides whether the
    # helper even needs to run this render (the spawn gate below).
    cached_act_ts=0 cached_act_json="" cached_act_next=0
    if [ -f "$ACTIVITY_CACHE_FILE" ]; then
      { read -r cached_act_ts cached_act_json; } < "$ACTIVITY_CACHE_FILE" 2>/dev/null || true
      # Reject non-digits and leading zeroes (bash arithmetic reads 0089 as
      # a bad octal and prints an error during expansion)
      case "$cached_act_ts" in *[!0-9]*|0[0-9]*) cached_act_ts=0 ;; esac
      if [[ ${cached_act_json:-} =~ \"next\"[[:space:]]*:[[:space:]]*([0-9]+) ]]; then
        cached_act_next="${BASH_REMATCH[1]}"
      fi
    fi

    # ── Spawn gate (P-B) ──────────────────────────────────────
    # Re-running the Node helper costs ~the same whether or not the transcript
    # changed (process startup dominates), so only run it when the line could
    # actually change: no cache yet, the transcript grew/changed since the last
    # run (fork-free `-nt` vs the marker), or the helper's "next" hint says a
    # time-based transition is due (elapsed tick, completion-flash expiry, recent
    # age-out). Otherwise the cached line is still correct.
    spawn_helper=false
    if [ "$HELPER_SCRIPT" -nt "$ACTIVITY_SEEN_FILE" ]; then
      spawn_helper=true
      [ ! -f "$ACTIVITY_SEEN_FILE" ] || cached_act_ts=0
    fi
    [ ! -f "$ACTIVITY_CACHE_FILE" ] && spawn_helper=true
    [ "$transcript_path" -nt "$ACTIVITY_SEEN_FILE" ] && spawn_helper=true
    if [ "$cached_act_next" -gt 0 ] 2>/dev/null && [ "$NOW_EPOCH" -ge "$cached_act_next" ]; then spawn_helper=true; fi

    # One helper at a time per session. While a run is in flight (its lock is
    # under 30s old; removed when node exits) skip the spawn and leave .seen
    # untouched, so the next render re-checks the transcript. Also skip the
    # idle re-stamp, which would overwrite the helper's fresh output with the
    # old line this render read.
    helper_busy=false
    claim_age "${ACTIVITY_CACHE_FILE}.lock"
    [ "$REPLY" -lt 30 ] && helper_busy=true
    if [ "$spawn_helper" = "true" ]; then
      if [ "$helper_busy" = "true" ] || ! claim_slot "${ACTIVITY_CACHE_FILE}.lock" 30; then
        spawn_helper=false helper_busy=true
      fi
    fi

    if [ "$spawn_helper" = "true" ]; then
      # Queue the helper (started detached by flush_jobs, outside the kill tree).
      queue_job activity_helper_job "$CLAIM_TOKEN"
      : > "$ACTIVITY_SEEN_FILE" 2>/dev/null || true   # mark spawn time for the -nt gate
    elif [ "$helper_busy" = "false" ] && [ -n "$cached_act_json" ]; then
      # Idle: nothing to recompute. Keep the cached line "fresh" by re-stamping
      # its timestamp WITHOUT a Node spawn (fork-free redirect), so the existing
      # staleness fade / TTL behave exactly as when the helper ran every render —
      # the visible line is identical, minus the cost.
      printf '%s %s\n' "$NOW_EPOCH" "$cached_act_json" > "$ACTIVITY_CACHE_FILE" 2>/dev/null || true
      cached_act_ts="$NOW_EPOCH"
    fi

    # ── Display the cached line (behaviour unchanged) ─────────
    # Expire after activity_ttl_seconds. The default (120) stays comfortably
    # above typical refreshInterval values so line 2 survives idle timer
    # refreshes while a long subagent or workflow is running.
    case "$activity_ttl_seconds" in ''|*[!0-9]*) activity_ttl_seconds=120 ;; esac
    if [ "$cached_act_ts" != 0 ] && [ $(( NOW_EPOCH - cached_act_ts )) -le "$activity_ttl_seconds" ] 2>/dev/null; then
      # Extract "activity" value from simple JSON {"activity":"...","next":N},
      # tolerating JSON-escaped quotes and backslashes inside the value
      act_pattern='"activity"[[:space:]]*:[[:space:]]*"(([^"\]|\\.)*)"'
      if [[ ${cached_act_json:-} =~ $act_pattern ]]; then
        activity_line="${BASH_REMATCH[1]}"
        # Unescape the JSON encodings the helper can produce (\" and \\).
        # Anything else (\n, \u, ...) stays literal text: line 2 is
        # printed with %s, never %b, so it can't decode into controls
        activity_line="${activity_line//\\\"/\"}"
        activity_line="${activity_line//\\\\/\\}"
        sanitize "$activity_line"; activity_line=$REPLY
        expand_live_tokens
        apply_activity_tokens
      fi
    fi
  fi
fi

sl_profile "activity"
# ── Usage Limits (5-hour and 7-day) ─────────────────────────
# Preferred: read rate_limits from stdin (Claude Code >= 2.1).
# Fallback:  fetch from Anthropic OAuth API with background caching.

usage_5h="" usage_5h_resets="" usage_7d="" usage_7d_resets=""

# ── Phase 1: Try stdin rate_limits (zero-cost, real-time) ────
stdin_usage=false
rl_guard='"rate_limits"[[:space:]]*:[[:space:]]*\{'
if [[ $input =~ $rl_guard ]]; then
  # Scope extraction to the rate_limits block so a five_hour/seven_day object
  # elsewhere in the payload is never mistaken for rate-limit data. Falls back
  # to the whole input if the block itself cannot be captured.
  extract_block "$input" "rate_limits"; rl_block=$REPLY
  [ -z "$rl_block" ] && rl_block="$input"
  extract_block "$rl_block" "five_hour"; fh_stdin_block=$REPLY
  if [ -n "$fh_stdin_block" ]; then
    extract_num_from "$fh_stdin_block" "used_percentage"; stdin_5h=$REPLY
    extract_num_from "$fh_stdin_block" "resets_at"; stdin_5h_resets=$REPLY
    if [ -n "$stdin_5h" ]; then
      usage_5h="$stdin_5h"
      # resets_at from stdin is epoch seconds — keep it raw; iso_to_epoch
      # passes epochs through, so no date forks on this (the common) path
      if [ -n "$stdin_5h_resets" ]; then
        usage_5h_resets="${stdin_5h_resets%%.*}"
      else
        # Tolerate an ISO-8601 string resets_at (downstream handles ISO natively)
        extract_from "$fh_stdin_block" "resets_at"; usage_5h_resets=$REPLY
        usage_5h_resets="${usage_5h_resets/Z/+00:00}"
      fi
      stdin_usage=true
    fi
  fi
  extract_block "$rl_block" "seven_day"; sd_stdin_block=$REPLY
  if [ -n "$sd_stdin_block" ]; then
    extract_num_from "$sd_stdin_block" "used_percentage"; stdin_7d=$REPLY
    extract_num_from "$sd_stdin_block" "resets_at"; stdin_7d_resets=$REPLY
    if [ -n "$stdin_7d" ]; then
      usage_7d="$stdin_7d"
      if [ -n "$stdin_7d_resets" ]; then
        usage_7d_resets="${stdin_7d_resets%%.*}"
      else
        # Tolerate an ISO-8601 string resets_at (downstream handles ISO natively)
        extract_from "$sd_stdin_block" "resets_at"; usage_7d_resets=$REPLY
        usage_7d_resets="${usage_7d_resets/Z/+00:00}"
      fi
      stdin_usage=true
    fi
  fi
fi

# ── Phase 2: OAuth usage API (fallback + scoped-limit source) ─
# Runs when stdin lacked rate limits (full fallback for the 5h/7d numbers,
# older Claude Code versions), OR when the model-scoped weekly swap needs the
# limits[] array that Claude Code does not forward on stdin (usage_scoped,
# default on). In the scoped-only case the stdin 5h/7d numbers are never
# overwritten — the cache is read solely for the weekly_scoped entry.
usage_wk_scoped="" usage_wk_scoped_resets="" usage_wk_scoped_model=""
scoped_stale=false
oauth_wanted=false
if [ "$stdin_usage" = "false" ]; then
  if [ "$show_usage_5h" = "true" ] || [ "$show_usage_7d" = "true" ]; then
    oauth_wanted=true
  fi
fi
if [ "$usage_scoped" = "true" ] && { [ "$show_usage_7d" = "true" ] || { [ -n "$session_id" ] && [ "${_env_above%% *}" = "$session_id" ]; }; }; then
  # The moving bars mod has a bar of its own for that limit, also without the
  # weekly one, and reads it from the cache. Only in its own session: another
  # Claude Code started from there inherits the variable.
  oauth_wanted=true
fi
if [ "$oauth_wanted" = "true" ]; then

USAGE_CACHE_FILE="${SCRIPT_DIR}/.statusline-usage-cache"

fetch_usage_token() {
  local creds="" token=""
  if [[ "${OSTYPE:-}" == darwin* ]]; then
    # macOS: read from Keychain
    creds=$(security find-generic-password -s "Claude Code-credentials" -w 2>/dev/null) || creds=""
  fi
  # Linux / Windows / macOS fallback: read from credentials file
  if [ -z "$creds" ] && [ -f "${SCRIPT_DIR}/.credentials.json" ]; then
    creds=$(cat "${SCRIPT_DIR}/.credentials.json" 2>/dev/null) || creds=""
  fi
  [ -z "$creds" ] && return 1
  # The same Keychain item / credentials file also holds OAuth tokens that
  # Claude Code stores for MCP servers ("mcpOAuth": {"<server>": {"accessToken":
  # …}}), and those entries can precede Claude Code's own login. A first-match
  # read of "accessToken" would then send an MCP server's token — typically
  # long expired — and every fetch would 401 into backoff. Read the token from
  # the claudeAiOauth entry; fall back to the first match only when that entry
  # is absent (an empty or token-less entry means no login, never an MCP token).
  if [[ $creds == *'"claudeAiOauth"'* ]]; then
    extract_block "$creds" "claudeAiOauth"; creds=$REPLY
  fi
  extract_from "$creds" "accessToken"; token=$REPLY
  [ -z "$token" ] && return 1
  echo "$token"
}

USAGE_BACKOFF_FILE="${SCRIPT_DIR}/.statusline-usage-backoff"

usage_backoff_increase() {
  # Exponential backoff: double the wait each failure, cap at 30 min.
  local prev_backoff=0
  [ -f "$USAGE_BACKOFF_FILE" ] && read -r prev_backoff < "$USAGE_BACKOFF_FILE" 2>/dev/null
  case "$prev_backoff" in *[!0-9]*) prev_backoff=0 ;; esac
  local next_backoff=$(( prev_backoff > 0 ? prev_backoff * 2 : usage_cache_seconds * 2 ))
  [ "$next_backoff" -gt 1800 ] && next_backoff=1800
  printf '%s %s\n' "$next_backoff" "$NOW_EPOCH" > "$USAGE_BACKOFF_FILE"
}

fetch_usage_data() {
  local token response
  # No credentials also backs off (30-min cap) so a token-less machine isn't
  # re-spawning a doomed fetch subshell on every render.
  token=$(fetch_usage_token) || { usage_backoff_increase; return 1; }
  HTTP_AUTH_HEADER="Authorization: Bearer $token"
  response=$(http_get "https://api.anthropic.com/api/oauth/usage" 3) || {
    HTTP_AUTH_HEADER=""
    usage_backoff_increase
    return 1
  }
  HTTP_AUTH_HEADER=""
  # Sanity check: response must contain "five_hour" or "seven_day"
  case "$response" in
    *five_hour*|*seven_day*) ;;
    *) usage_backoff_increase; return 1 ;;
  esac
  # Success — clear backoff and update cache
  rm -f "$USAGE_BACKOFF_FILE"
  echo "${NOW_EPOCH} ${response}" > "$USAGE_CACHE_FILE"
}

# Refresh cache if stale or missing (segment gating already done above via
# oauth_wanted). Runs in a background subshell so it never blocks the statusline.
  needs_fetch=false
  usage_stale=false
  cache_age=0
  if [ ! -f "$USAGE_CACHE_FILE" ]; then
    needs_fetch=true
  else
    # Read embedded timestamp from cache (format: "epoch json...")
    read -r cached_ts _ < "$USAGE_CACHE_FILE" 2>/dev/null || cached_ts=0
    # Guard: cached_ts must be numeric (old-format cache files lack the timestamp)
    case "$cached_ts" in *[!0-9]*) cached_ts=0 ;; esac
    cache_age=$(( NOW_EPOCH - cached_ts ))
    # Determine effective refresh interval (respects exponential backoff on 429)
    effective_interval="$usage_cache_seconds"
    if [ -f "$USAGE_BACKOFF_FILE" ]; then
      read -r backoff_secs backoff_ts < "$USAGE_BACKOFF_FILE" 2>/dev/null || backoff_secs=0
      case "$backoff_secs" in *[!0-9]*) backoff_secs=0 ;; esac
      case "$backoff_ts" in *[!0-9]*) backoff_ts=0 ;; esac
      # Expire backoff after 30 min so we don't stay stuck forever
      if [ "$backoff_ts" -gt 0 ] && [ $(( NOW_EPOCH - backoff_ts )) -gt 1800 ] 2>/dev/null; then
        rm -f "$USAGE_BACKOFF_FILE"
        backoff_secs=0
      fi
      [ "$backoff_secs" -gt "$effective_interval" ] && effective_interval="$backoff_secs"
    fi
    if [ "$cache_age" -gt "$effective_interval" ] 2>/dev/null; then
      needs_fetch=true
    fi
    # Mark stale if cache is older than twice the base interval. The 5h/7d
    # suffix only applies when the numbers came from this cache (OAuth path);
    # stdin numbers are real-time and must never inherit cache staleness.
    if [ "$cache_age" -gt $(( usage_cache_seconds * 2 )) ] 2>/dev/null; then
      [ "$stdin_usage" = "false" ] && usage_stale=true
      scoped_stale=true
    fi
  fi
  # One attempt per FETCH_RETRY_SECONDS across all sessions (the backoff file
  # spaces out failures; the claim stops parallel renders piling on at expiry).
  if [ "$needs_fetch" = "true" ] && claim_slot "${USAGE_CACHE_FILE}.lock" "$FETCH_RETRY_SECONDS"; then
    queue_job fetch_usage_data
  fi

  # Parse cached usage data (may be from previous run if fetch is in-flight)
  if [ -f "$USAGE_CACHE_FILE" ]; then
    # Skip the embedded timestamp, rest is JSON
    usage_json=""
    { read -r _ usage_json; } < "$USAGE_CACHE_FILE" 2>/dev/null || usage_json=""
    # Handle old-format cache (raw JSON without epoch prefix)
    case "$usage_json" in
      "{"*) ;; # already looks like JSON, good
      *) usage_json="" ;; # discard non-JSON (stale or corrupt cache)
    esac
    if [ -n "$usage_json" ]; then
      # 5h/7d numbers only on the fallback path — stdin values are real-time
      # and preferred, never overwritten from a (up to 10-min-old) cache.
      if [ "$stdin_usage" = "false" ]; then
        # Extract five_hour block
        fh_pattern='"five_hour"[[:space:]]*:[[:space:]]*\{([^}]+)\}'
        if [[ $usage_json =~ $fh_pattern ]]; then
          fh_block="${BASH_REMATCH[1]}"
          extract_num_from "$fh_block" "utilization"; usage_5h=$REPLY
          extract_from "$fh_block" "resets_at"; usage_5h_resets=$REPLY
        fi
        # Extract seven_day block
        sd_pattern='"seven_day"[[:space:]]*:[[:space:]]*\{([^}]+)\}'
        if [[ $usage_json =~ $sd_pattern ]]; then
          sd_block="${BASH_REMATCH[1]}"
          extract_num_from "$sd_block" "utilization"; usage_7d=$REPLY
          extract_from "$sd_block" "resets_at"; usage_7d_resets=$REPLY
        fi
      fi
      # Model-scoped weekly limit — the "Fable"/"Opus" row on claude.ai. Only
      # present in the OAuth payload's limits[] array as a weekly_scoped entry:
      #   {"kind":"weekly_scoped",…,"percent":36,"resets_at":"…",
      #    "scope":{"model":{"id":…,"display_name":"Fable"},…},…}
      # percent, resets_at AND the model display_name all sit before the first
      # close-brace (the inner model object's), so one [^}]* capture reaches
      # them; a reordered payload just misses fields and fails silent (no swap).
      # First weekly_scoped entry wins. A staleness ceiling (6× the refresh
      # interval, ≈1h default) keeps a dead cache from swapping the bar onto
      # ancient numbers — beyond it the plain all-models bar stands.
      if [ "$usage_scoped" = "true" ] && [ "$show_usage_7d" = "true" ] \
         && [ "$cache_age" -le $(( usage_cache_seconds * 6 )) ] 2>/dev/null; then
        ws_pattern='"kind"[[:space:]]*:[[:space:]]*"weekly_scoped"([^}]*)'
        if [[ $usage_json =~ $ws_pattern ]]; then
          ws_block="${BASH_REMATCH[1]}"
          extract_num_from "$ws_block" "percent"; usage_wk_scoped=$REPLY
          extract_from "$ws_block" "resets_at"; usage_wk_scoped_resets=$REPLY
          extract_from "$ws_block" "display_name"; usage_wk_scoped_model=$REPLY
        fi
      fi
    fi
  fi

fi  # end OAuth phase (fallback and/or scoped-limit source)

# Drop a usage window whose reset time has passed: its number belongs to a
# window that is over. A cache that outlived its window (failed fetches, a
# machine off for days, or a plan whose 5h limit was removed: the API then
# answers "five_hour":null, but an older cache still holds the last window)
# would otherwise show that old number at the next session start, before
# Claude Code sends its own rate_limits. Each reset time is converted to an
# epoch once here (stdin's already is one: no fork); the pacing, countdown and
# forecast helpers below take epochs without a date fork, so on the cache path
# this saves forks rather than adding one.
drop_expired_window() {
  # $1 = name of the percent variable, $2 = name of its resets_at variable
  local resets="${!2}"
  [ -n "${!1}" ] && [ -n "$resets" ] || return 0
  iso_to_epoch "$resets" || return 0
  printf -v "$2" '%s' "$REPLY"
  if [ "$REPLY" -le "$NOW_EPOCH" ] 2>/dev/null; then
    printf -v "$1" '%s' ""
  fi
  return 0
}
drop_expired_window usage_5h usage_5h_resets
drop_expired_window usage_7d usage_7d_resets
drop_expired_window usage_wk_scoped usage_wk_scoped_resets

# Calculate pacing targets — what percentage you *should* have used
# for even consumption across the rolling window. Result in REPLY.
calc_pacing_target() {
  local resets_at="$1" window_secs="$2"
  local reset_ts start_ts elapsed
  REPLY=""
  iso_to_epoch "$resets_at" || return 1
  reset_ts=$REPLY
  start_ts=$(( reset_ts - window_secs ))
  elapsed=$(( NOW_EPOCH - start_ts ))
  [ "$elapsed" -lt 0 ] && elapsed=0
  [ "$elapsed" -gt "$window_secs" ] && elapsed=$window_secs
  REPLY=$(( (elapsed * 100 + window_secs / 2) / window_secs ))
}

# Lowercase the fixed vocab date emits (day abbreviations, AM/PM) without
# tr forks. bash 3.2 has no ${var,,}, so map the known values directly.
lower_day() {
  case "$1" in
    Mon) REPLY=mon ;; Tue) REPLY=tue ;; Wed) REPLY=wed ;; Thu) REPLY=thu ;;
    Fri) REPLY=fri ;; Sat) REPLY=sat ;; Sun) REPLY=sun ;; *) REPLY="$1" ;;
  esac
}
lower_ampm() {
  case "$1" in
    *AM) REPLY="${1%AM}am" ;; *PM) REPLY="${1%PM}pm" ;; *) REPLY="$1" ;;
  esac
}

# Format a reset timestamp into a short human-readable label (in REPLY).
# countdown style is pure arithmetic (zero forks on the stdin epoch path);
# time/day styles cost one date fork (down from 3-6 date+tr forks).
format_reset_label() {
  local resets_at="$1" style="$2"
  local reset_ts out d h
  REPLY=""
  iso_to_epoch "$resets_at" || return 1
  reset_ts=$REPLY
  REPLY=""
  # Round to nearest hour for cleaner display
  local rounded_ts=$(( (reset_ts + 1800) / 3600 * 3600 ))
  if [ "$style" = "time" ]; then
    # Short time like "11pm" or "3am"
    if [[ "${OSTYPE:-}" == darwin* ]]; then
      out=$(date -r "$rounded_ts" '+%-l%p' 2>/dev/null) || return 1
    else
      out=$(date -d "@$rounded_ts" '+%-l%p' 2>/dev/null) || return 1
    fi
    lower_ampm "${out// /}"
  elif [ "$style" = "day" ]; then
    # Day + time like "thu,3pm" — both fields from one date call
    if [[ "${OSTYPE:-}" == darwin* ]]; then
      out=$(date -r "$rounded_ts" '+%a %-l%p' 2>/dev/null) || return 1
    else
      out=$(date -d "@$rounded_ts" '+%a %-l%p' 2>/dev/null) || return 1
    fi
    lower_day "${out%% *}"; d=$REPLY
    lower_ampm "${out##* }"; h=$REPLY
    REPLY="${d},${h}"
  elif [ "$style" = "countdown" ]; then
    # Time remaining until reset, like "2h20m", "3d4h", or "45m".
    # Uses the exact timestamp, not the hour-rounded one.
    local diff=$(( reset_ts - NOW_EPOCH ))
    [ "$diff" -lt 0 ] && diff=0
    local dd=$(( diff / 86400 ))
    local hh=$(( (diff % 86400) / 3600 ))
    local mm=$(( (diff % 3600) / 60 ))
    if [ "$dd" -gt 0 ]; then
      REPLY="${dd}d${hh}h"
    elif [ "$hh" -gt 0 ]; then
      REPLY="${hh}h${mm}m"
    else
      REPLY="${mm}m"
    fi
  fi
}

# Burn-rate forecast: project when the limit will be hit at the CURRENT rate.
# Returns a short "time to limit" duration in REPLY (e.g. "1h20m") only when
# usage is running ahead of an even pace — i.e. on track to reach 100% BEFORE
# the window resets; returns non-zero / empty otherwise (you'll reset first, so
# the plain countdown is the useful label). Pure integer arithmetic, no fork:
# it reuses the same window maths as the pacing marker (used% per elapsed-second
# extrapolated to 100%). The 2-minute elapsed floor avoids jumpy forecasts from
# a tiny early-window sample.
# Usage: calc_forecast "$resets_at" "$window_secs" "$used_pct"; label=$REPLY
calc_forecast() {
  local resets_at="$1" window_secs="$2" used_pct="$3"
  local reset_ts start_ts elapsed time_to_reset secs dd hh mm
  REPLY=""
  case "$used_pct" in ''|*[!0-9]*) return 1 ;; esac
  [ "$used_pct" -le 0 ] && return 1
  iso_to_epoch "$resets_at" || return 1
  reset_ts=$REPLY
  time_to_reset=$(( reset_ts - NOW_EPOCH ))
  [ "$time_to_reset" -le 0 ] && return 1
  start_ts=$(( reset_ts - window_secs ))
  elapsed=$(( NOW_EPOCH - start_ts ))
  [ "$elapsed" -lt 120 ] && return 1
  [ "$elapsed" -gt "$window_secs" ] && elapsed=$window_secs
  if [ "$used_pct" -ge 100 ]; then REPLY="now"; return 0; fi
  # Seconds to reach 100% at the current burn rate: (100-used)*elapsed/used.
  secs=$(( (100 - used_pct) * elapsed / used_pct ))
  # Only a forecast when you'd hit the limit before the window resets (over pace).
  [ "$secs" -ge "$time_to_reset" ] && return 1
  dd=$(( secs / 86400 )); hh=$(( (secs % 86400) / 3600 )); mm=$(( (secs % 3600) / 60 ))
  if   [ "$dd" -gt 0 ]; then REPLY="${dd}d${hh}h"
  elif [ "$hh" -gt 0 ]; then REPLY="${hh}h${mm}m"
  elif [ "$mm" -gt 0 ]; then REPLY="${mm}m"
  else REPLY="<1m"; fi
}

sl_profile "usage"
# ── Context Window Progress Bar ───────────────────────────────
# Visual bar showing how much of the context window has been consumed.
# Colour shifts from green → yellow → red as usage increases.
build_progress_bar() {
  local pct=${1:-0}
  local target_pct=${2:-}
  local width="${bar_width:-10}"
  local filled=$(( pct * width / 100 ))
  [ "$filled" -gt "$width" ] && filled=$width

  # Calculate target marker position (-1 = no marker)
  local target_pos=-1
  if [ -n "$target_pct" ] && [ "$target_pct" -ge 0 ] 2>/dev/null && [ "$target_pct" -le 100 ]; then
    target_pos=$(( target_pct * width / 100 ))
    [ "$target_pos" -ge "$width" ] && target_pos=$(( width - 1 ))
  fi

  # Colour based on usage: green < 50%, yellow 50-79%, red 80%+
  local colour
  if [ "$pct" -ge 80 ]; then
    colour="$CLR_BAR_HIGH"
  elif [ "$pct" -ge 50 ]; then
    colour="$CLR_BAR_MED"
  else
    colour="$CLR_BAR_OK"
  fi

  # Opt-in gradient: interpolate a distinct colour per filled cell across four
  # colour stops, so a wide bar shows a smooth ramp instead of bands. Truecolour
  # per cell; nearest-256 in fallback. `bar_gradient=true` uses the theme's ramp
  # (RAMP_HEX); `bar_gradient=heat` uses a fixed green->yellow->orange->red ramp
  # regardless of theme. No-op (plain █) under mono/NO_COLOR (CLR_RESET empty).
  local grad=false stops="" r0 g0 b0 r1 g1 b1 r2 g2 b2 r3 g3 b3
  case "${bar_gradient:-false}" in
    heat) [ -n "$CLR_RESET" ] && stops="2ecc40 ffdc00 ff851b ff4136" ;;
    true) stops="${RAMP_HEX:-}" ;;
  esac
  if [ -n "$stops" ]; then
    grad=true
    local h0 h1 h2 h3 _rest
    h0="${stops%% *}"; _rest="${stops#* }"
    h1="${_rest%% *}"; _rest="${_rest#* }"
    h2="${_rest%% *}"; h3="${_rest##* }"
    r0=$((16#${h0:0:2})) g0=$((16#${h0:2:2})) b0=$((16#${h0:4:2}))
    r1=$((16#${h1:0:2})) g1=$((16#${h1:2:2})) b1=$((16#${h1:4:2}))
    r2=$((16#${h2:0:2})) g2=$((16#${h2:2:2})) b2=$((16#${h2:4:2}))
    r3=$((16#${h3:0:2})) g3=$((16#${h3:2:2})) b3=$((16#${h3:4:2}))
  fi

  local bar="${colour}" i pos seg frac cr cg cb ri gi bi cell
  for (( i=0; i<width; i++ )); do
    if [ "$i" -eq "$target_pos" ]; then
      bar+="${CLR_PACE}│${colour}"
    elif [ "$i" -lt "$filled" ]; then
      if [ "$grad" = "true" ]; then
        # Position along the 4 stops (0..3000), then lerp the bracketing pair.
        if [ "$width" -le 1 ]; then pos=0; else pos=$(( i * 3000 / (width - 1) )); fi
        seg=$(( pos / 1000 )); frac=$(( pos % 1000 ))
        case "$seg" in
          0) cr=$(( r0 + (r1-r0)*frac/1000 )) cg=$(( g0 + (g1-g0)*frac/1000 )) cb=$(( b0 + (b1-b0)*frac/1000 )) ;;
          1) cr=$(( r1 + (r2-r1)*frac/1000 )) cg=$(( g1 + (g2-g1)*frac/1000 )) cb=$(( b1 + (b2-b1)*frac/1000 )) ;;
          2) cr=$(( r2 + (r3-r2)*frac/1000 )) cg=$(( g2 + (g3-g2)*frac/1000 )) cb=$(( b2 + (b3-b2)*frac/1000 )) ;;
          *) cr=$r3 cg=$g3 cb=$b3 ;;
        esac
        if [ "$TRUECOLOR" = "1" ]; then
          cell="${ESC_CH}[38;2;${cr};${cg};${cb}m"
        else
          cube_index "$cr"; ri=$REPLY; cube_index "$cg"; gi=$REPLY; cube_index "$cb"; bi=$REPLY
          cell="${ESC_CH}[38;5;$(( 16 + 36*ri + 6*gi + bi ))m"
        fi
        bar+="${cell}█"
      else
        bar+="█"
      fi
    else
      bar+="${CLR_DIM}░${colour}"
    fi
  done
  bar+="$CLR_RESET"

  # Results via globals — a $(fn) substitution would fork a subshell
  REPLY="$bar"
  REPLY_COLOUR="$colour"
}

# ── Build Output Segments ─────────────────────────────────────
# Each segment is built into parallel arrays for optional truncation.
# seg_vals[N] = segment content, seg_pris[N] = priority (1=highest).
# Directory+Branch are combined into one segment (priority 1).

seg_idx=0

# Helper: add a segment with priority, optional group, and optional layout name
# Usage: add_seg "content" priority ["group_name"] ["seg_name"]
# seg_name is the stable token the layout config addresses the segment by.
add_seg() {
  seg_vals[$seg_idx]="$1"
  seg_pris[$seg_idx]="$2"
  seg_groups[$seg_idx]="${3:-}"
  seg_names[$seg_idx]="${4:-}"
  seg_idx=$((seg_idx + 1))
}

# The moving bars mod (mods/moving-bars) shows some parts above the message box
# and takes them out of this output before Claude Code draws it. They are still
# printed, so they are there at once when the mod's bars go, but a line need not
# make room for them: seg_above[N]=1 leaves a part out of the width sums.
# STATUSLINE_ABOVE is "<session id> <segment name>...". Another Claude Code
# started from that session inherits it, so it only counts for its own session.
seg_above=()
above_parts=""
# The mod leaves grouped parts ([...]) alone.
if [ -n "$_env_above" ] && [ -n "$session_id" ] && [ "${_env_above%% *}" = "$session_id" ] && [ "$use_groups" != "true" ]; then
  above_parts=" ${_env_above#* } "
fi
# Call right before add_seg, and only for a form the mod knows (its below.ts).
mark_above() {
  if [ "$1" = usage_promo ]; then
    case "$promo_label" in *"  "*) return 0 ;; esac
  else
    [ "$bar_width" -gt 0 ] 2>/dev/null || return 0
  fi
  case "$above_parts" in *" $1 "*) seg_above[$seg_idx]=1 ;; esac
}

# REPLY = index of the added segment named $1, or -1 if absent (i.e. its
# show_* flag is false, so it was never added). Fork-free linear scan over the
# ~20 segments. This is how a layout token resolves to a built segment, and it
# makes "render iff enabled AND placed" fall out for free.
seg_index_by_name() {
  local n="$1" i=0
  while [ "$i" -lt "$seg_idx" ]; do
    [ "${seg_names[$i]}" = "$n" ] && { REPLY=$i; return 0; }
    i=$((i + 1))
  done
  REPLY=-1
}

# Session start placeholder — before first API response, fields are null/empty.
# Plain ${CLR_DIM}: apply_theme always sets it, and the mono/NO_COLOR theme
# sets it empty on purpose (a :-fallback here would leak \033[2m under NO_COLOR)
if [ -z "$model" ] && [ -z "$used" ]; then
  printf '%s' "${CLR_DIM}Starting...${CLR_RESET}"
  exit 0
fi

# Directory and Branch — two separately-addressable segments (both priority 1).
# When the layout places them adjacent (the default), the assembler joins them
# with the " on " connector and NO separator, reproducing the pre-2.19 combined
# "path on <icon>branch" exactly. dir has a full + basename form (the latter
# used by dir_style=basename, and by dir_style=auto when the line overflows).
# branch has an attached form (" on <icon>branch", emitted right after dir) and
# a standalone form (emitted when branch is placed alone or away from dir).
dir_seg_full="" dir_seg_base=""
if [ "$show_directory" = "true" ]; then
  dir_seg_full="${CLR_DIR}${ICON_DIR}${short_cwd}${CLR_RESET}"
  # Last path component, handling both / and \ separators (Windows cwd).
  dir_base="${short_cwd##*/}"; dir_base="${dir_base##*\\}"
  [ -z "$dir_base" ] && dir_base="$short_cwd"
  dir_seg_base="${CLR_DIR}${ICON_DIR}${dir_base}${CLR_RESET}"
fi
branch_seg_alone="" branch_seg_attached="" branch_attached_w=0
if [ "$show_branch" = "true" ] && [ -n "$branch" ]; then
  branch_seg_attached="${CLR_BRANCH} on ${ICON_BRANCH}${branch}${CLR_RESET}"
  branch_seg_alone="${CLR_BRANCH}${ICON_BRANCH}${branch}${CLR_RESET}"
  visible_width "$branch_seg_attached"; branch_attached_w=$REPLY
fi
if [ -n "$dir_seg_full" ]; then
  add_seg "$dir_seg_full" 1 "" "dir"; dir_seg_idx=$(( seg_idx - 1 ))
fi
if [ -n "$branch_seg_alone" ]; then
  add_seg "$branch_seg_alone" 1 "" "branch"; branch_seg_idx=$(( seg_idx - 1 ))
fi

# Vim mode indicator (priority 3)
if [ "$show_vim_mode" = "true" ]; then
  extract_block "$input" "vim"; vim_block=$REPLY
  if [ -n "$vim_block" ]; then
    extract_from "$vim_block" "mode"; vim_mode=$REPLY
    sanitize "$vim_mode"; vim_mode=$REPLY
    [ -n "$vim_mode" ] && add_seg "${CLR_INFO}${vim_mode}${CLR_RESET}" 3 "" "vim"
  fi
fi

# Model (priority 3) — coloured by tier: Haiku=green, Sonnet=yellow, Opus=orange, Fable=purple
if [ "$show_model" = "true" ]; then
  model_icon=""
  [ "$use_icons" = "true" ] && model_icon="◆ "
  case "${model:-}" in
    *Haiku*)  model_clr="$CLR_ADD" ;;                # green (cheap)
    *Sonnet*) model_clr="$CLR_WARN" ;;               # yellow (mid)
    *Opus*)   model_clr="$CLR_MODEL_OPUS" ;;          # theme-aware orange (premium)
    *Fable*|*Mythos*) model_clr="$CLR_MODEL_FABLE" ;; # theme-aware purple (frontier)
    *)        model_clr="$CLR_MODEL" ;;               # default blue
  esac
  # Respect NO_COLOR / mono theme
  [ -z "$CLR_RESET" ] && model_clr=""
  add_seg "${model_clr}${model_icon}${model:-?}${CLR_RESET}" 3 "ctx" "model"
fi

# Agent name (priority 3)
if [ "$show_agent" = "true" ]; then
  extract_block "$input" "agent"; agent_block=$REPLY
  if [ -n "$agent_block" ]; then
    extract_from "$agent_block" "name"; agent_name=$REPLY
    if [ -n "$agent_name" ]; then
      sanitize "$agent_name"; agent_name=$REPLY
      agent_icon=""
      [ "$use_icons" = "true" ] && agent_icon="▸ "
      add_seg "${CLR_MODEL}${agent_icon}${agent_name}${CLR_RESET}" 3 "" "agent"
    fi
  fi
fi

# Effort level (priority 5) — sent by Claude Code when the model supports
# /effort. Shown as e.g. "eff:xhigh"; absent field hides the segment.
if [ "$show_effort" = "true" ]; then
  extract_block "$input" "effort"; effort_block=$REPLY
  if [ -n "$effort_block" ]; then
    extract_from "$effort_block" "level"; effort_level=$REPLY
    if [ -n "$effort_level" ]; then
      sanitize "$effort_level"; effort_level=$REPLY
      add_seg "${CLR_INFO}eff:${effort_level}${CLR_RESET}" 5 "" "effort"
    fi
  fi
fi

# Fast mode indicator (priority 4) — only when stdin reports fast_mode true.
# Yellow because fast mode bills at a higher rate.
if [ "$show_fast_mode" = "true" ]; then
  fm_guard='"fast_mode"[[:space:]]*:[[:space:]]*true'
  if [[ $input =~ $fm_guard ]]; then
    fast_icon=""
    [ "$use_icons" = "true" ] && fast_icon="⚡ "
    add_seg "${CLR_WARN}${fast_icon}fast${CLR_RESET}" 4 "" "fast_mode"
  fi
fi

# autoCompactWindow as settings.json has it now, into REPLY: digits, or empty
# when it is not set. Fork-free (a $(cat ...) substitution costs a subshell).
read_compact_window() {
  local pattern='"autoCompactWindow"[[:space:]]*:[[:space:]]*([0-9]+)' text="" line
  while IFS= read -r line || [ -n "$line" ]; do
    text+="$line"
  done < "${SCRIPT_DIR}/settings.json" 2>/dev/null || text=""
  REPLY=""
  if [[ $text =~ $pattern ]]; then REPLY="${BASH_REMATCH[1]}"; fi
}

# ── Auto-compact awareness ─────────────────────────────────
# Claude Code auto-compacts at (autocompact window - 33000) tokens and its
# own UI warns 20000 tokens before that. Constants extracted from Claude
# Code 2.1.170; display-only, so drift across CC versions is cosmetic.
# The autocompact window follows CC's resolution order: env override,
# then settings.json autoCompactWindow, then the model's full window.
# DISABLE_AUTO_COMPACT / DISABLE_COMPACT turn the marker and auto-warning off.
# Token count where compaction fires for window $1 (whole tokens) into REPLY;
# empty when the window is unknown, compaction is off, or the window is too
# small. Shared by the context bar's marker and the opt-in session file.
calc_compact_tokens() {
  local win="$1" acw="" acw_cache acw_known=false
  REPLY=""
  [ -n "$win" ] && [ -z "${DISABLE_AUTO_COMPACT:-}" ] && [ -z "${DISABLE_COMPACT:-}" ] || return 0
  case "${CLAUDE_CODE_AUTO_COMPACT_WINDOW:-}" in
    ''|*[!0-9]*) : ;;
    *)
      acw="$CLAUDE_CODE_AUTO_COMPACT_WINDOW"
      [ "$acw" -lt 100000 ] && acw=100000
      [ "$acw" -gt 1000000 ] && acw=1000000
      ;;
  esac
  if [ -z "$acw" ] && [ -f "${SCRIPT_DIR}/settings.json" ]; then
    # Reading all of settings.json for this one number took about 5 ms of a
    # 22 ms render with a 60 KB file, so the answer is kept until the file
    # changes. The answer carries the file's own time and counts only while
    # the two times are the same: "newer than the file" would miss an older
    # settings.json moved into place (mv, cp -p).
    acw_cache="${SCRIPT_DIR}/.statusline-compact-cache"
    if [ -f "$acw_cache" ] && ! [ "$acw_cache" -nt "${SCRIPT_DIR}/settings.json" ] \
       && ! [ "${SCRIPT_DIR}/settings.json" -nt "$acw_cache" ]; then
      read -r acw < "$acw_cache" 2>/dev/null || acw=""
      case "$acw" in
        none) acw=""; acw_known=true ;;
        ''|*[!0-9]*) acw="" ;;
        *) acw_known=true ;;
      esac
    fi
    if [ "$acw_known" = "false" ]; then
      read_compact_window; acw="$REPLY"
      # Kept only when written later than the file's time: an edit in the
      # same moment as this read would leave that time as it is.
      if { printf '%s\n' "${acw:-none}" > "$acw_cache" \
           && [ "$acw_cache" -nt "${SCRIPT_DIR}/settings.json" ] \
           && touch -r "${SCRIPT_DIR}/settings.json" "$acw_cache"; } 2>/dev/null; then
        # An edit between the read and the touch gave the old answer the new
        # file's time, and it would count until the next edit. So look again.
        read_compact_window
        if [ "$REPLY" != "$acw" ]; then
          acw="$REPLY"
          rm -f "$acw_cache" 2>/dev/null || true
        fi
      else
        rm -f "$acw_cache" 2>/dev/null || true
      fi
      REPLY=""
    fi
  fi
  [ -z "$acw" ] && acw="$win"
  [ "$acw" -gt "$win" ] 2>/dev/null && acw="$win"
  if [ "$acw" -gt 33000 ] 2>/dev/null; then
    REPLY=$(( acw - 33000 ))
  fi
  return 0
}

# What the context percentage counts against, into ctx_counted, and the token
# count where compaction fires, into compact_tokens (empty when unknown or off).
# $1 the model's window, $2 the percentage, $3 the tokens in context, all whole.
#
# Claude Code 2.1.336 changed used_percentage: it counts against the
# auto-compact window now, like /context, while context_window_size is still
# the model's own. That window is not on stdin, and it is often about 400k on a
# 1M model without any setting. So it is worked out: 107k tokens at 27% make
# 400k. The percentage is rounded, so a range of sizes fits. Taken from it, in
# this order: a size from the settings, 400k, the roundest number. In the first
# few percent the range is wide, so the size can still be off there.
resolve_context_window() {
  local win="$1" pct="$2" tok="$3" acw="" off lo hi mid near step
  ctx_counted="$win" compact_tokens=""
  [ -n "$win" ] || return 0
  calc_compact_tokens "$win"; compact_tokens=$REPLY
  # Older versions count against the whole window. There is nothing to work out
  # then, and before 2.1.132 the token count was the whole session's.
  version_gt "${cc_version:-0}" "2.1.335" || return 0
  [ -n "$compact_tokens" ] && acw=$(( compact_tokens + 33000 ))
  case "$tok" in *[!0-9]*) tok="" ;; esac
  case "$pct" in ''|*[!0-9]*) pct=0 ;; esac
  if [ "$pct" -eq 0 ]; then
    # Nothing to work it out from before the first answer.
    [ -n "$acw" ] && ctx_counted=$acw
    return 0
  fi
  [ "${tok:-0}" -gt 0 ] || return 0
  if [ -n "$acw" ]; then
    off=$(( 2 * (pct * acw - 100 * tok) ))    # within half a point: it fits
    if [ "${off#-}" -le "$acw" ] || { [ "$pct" -ge 100 ] && [ "$tok" -ge "$acw" ]; }; then
      ctx_counted=$acw
      return 0
    fi
  fi
  off=$(( 2 * (pct * win - 100 * tok) ))
  if [ "$off" -gt "$win" ]; then
    lo=$(( tok * 200 / (2 * pct + 1) )) hi=$(( tok * 200 / (2 * pct - 1) ))
    mid=$(( tok * 100 / pct ))
    ctx_counted=$mid
    if [ "$lo" -le 400000 ] && [ "$hi" -ge 400000 ]; then
      ctx_counted=400000                      # what most 1M models get
    else
      for step in 100000 50000 10000 1000; do
        near=$(( (mid + step / 2) / step * step ))
        if [ "$near" -ge "$lo" ] && [ "$near" -le "$hi" ]; then ctx_counted=$near; break; fi
      done
    fi
  fi
  # Otherwise it counts against the whole window, so this model has no smaller
  # one: a size found in the settings is another model's.
  if [ -z "${DISABLE_AUTO_COMPACT:-}" ] && [ -z "${DISABLE_COMPACT:-}" ] && [ "$ctx_counted" -gt 33000 ]; then
    compact_tokens=$(( ctx_counted - 33000 ))
  fi
  return 0
}

# Context bar (priority 2)
if [ "$show_context_bar" = "true" ]; then
  pct="${used:-0}"
  pct_int="${pct%%.*}"

  compact_pct="" compact_tokens="" ctx_window="" used_tokens=""
  if [ -n "$context_size" ] && [ "$context_size" != "0" ]; then
    ctx_window="${context_size%%.*}"
  fi
  if [ -n "$cw_block" ]; then extract_num_from "$cw_block" "total_input_tokens"; used_tokens="${REPLY%%.*}"; fi
  resolve_context_window "$ctx_window" "$pct_int" "$used_tokens"; ctx_window=$ctx_counted
  if [ -n "$compact_tokens" ]; then
    compact_pct=$(( compact_tokens * 100 / ctx_window ))
    [ "$compact_pct" -ge 100 ] && compact_pct=99
  fi

  build_progress_bar "$pct_int" "$compact_pct"
  bar_clr="$REPLY_COLOUR"
  progress_bar="$REPLY"

  # Warning: "auto" (default) fires within 20000 tokens of the auto-compact
  # point, matching Claude Code's own context-low timing on any window size.
  # A numeric context_warn_threshold keeps the legacy raw-percentage rule.
  warn_prefix=""
  warn_now=false
  if [ "${context_warn_threshold:-auto}" = "auto" ]; then
    if [ -n "$compact_tokens" ]; then
      [ -z "$used_tokens" ] && used_tokens=$(( pct_int * ctx_window / 100 ))
      if [ "$used_tokens" -ge $(( compact_tokens - 20000 )) ] 2>/dev/null; then
        warn_now=true
      fi
    elif [ "$pct_int" -ge 80 ] 2>/dev/null; then
      # No window data (older Claude Code): fall back to the legacy 80% rule
      warn_now=true
    fi
  elif [ "$pct_int" -ge "${context_warn_threshold:-80}" ] 2>/dev/null; then
    warn_now=true
  fi
  if [ "$warn_now" = "true" ]; then
    [ "$use_icons" = "true" ] && warn_prefix="${CLR_WARN}▲${CLR_RESET} "
  fi
  ctx_suffix=""
  if [ -n "$ctx_window" ]; then
    ctx_int=$ctx_window
    if [ "$ctx_int" -ge 1000000 ] 2>/dev/null; then
      ctx_m=$(( ctx_int / 1000000 ))
      ctx_tenths=$(( (ctx_int % 1000000) / 100000 ))
      if [ "$ctx_tenths" -eq 0 ]; then
        ctx_suffix=" of ${ctx_m}M"
      else
        ctx_suffix=" of ${ctx_m}.${ctx_tenths}M"
      fi
    else
      ctx_suffix=" of $(( ctx_int / 1000 ))k"
    fi
  fi
  if [ -n "$ctx_suffix" ]; then mark_above "context"; fi
  add_seg "${warn_prefix}${progress_bar} ${bar_clr}${pct_int}%${ctx_suffix}${CLR_RESET}" 2 "ctx" "context"
fi

# Compact token count into REPLY: 820 → "820", 1234 → "1.2k", 348000 → "348k".
fmt_tokens() {
  local n=$1
  case "$n" in ''|*[!0-9]*) n=0 ;; esac
  if [ "$n" -lt 1000 ]; then REPLY="$n"
  elif [ "$n" -lt 10000 ]; then REPLY="$(( n / 1000 )).$(( (n % 1000) / 100 ))k"
  else REPLY="$(( n / 1000 ))k"
  fi
}

# Token counts (priority 5) — reuses $cw_block from context window extraction above
if [ "$show_tokens" = "true" ]; then
  if [ -n "$cw_block" ]; then
    extract_num_from "$cw_block" "total_input_tokens"; tok_in=$REPLY
    extract_num_from "$cw_block" "total_output_tokens"; tok_out=$REPLY
    # Claude Code reports both from the MOST RECENT API response: "in" is the
    # context it carried, "out" the size of that one reply (a few hundred
    # tokens is normal), so a whole-thousands rounding read as a permanent
    # "0k out". Show small counts exactly and 1.0k-9.9k with one decimal.
    fmt_tokens "${tok_in:-0}"; tok_in_s=$REPLY
    fmt_tokens "${tok_out:-0}"; tok_out_s=$REPLY
    if [ "$auto_hide" != "true" ] || [ "${tok_in:-0}" -gt 0 ] || [ "${tok_out:-0}" -gt 0 ]; then
      add_seg "${CLR_INFO}${tok_in_s} in ${tok_out_s} out${CLR_RESET}" 5 "" "tokens"
    fi
  fi
fi

# Staleness suffix — appended to usage % when cache is > 3 min old
# (API rate-limiting can prevent refreshes, so stale data gets a ~ marker)
usage_stale_suffix=""
[ "${usage_stale:-false}" = "true" ] && usage_stale_suffix="~"

# 5-hour usage limit (priority 3)
if [ "$show_usage_5h" = "true" ] && [ -n "$usage_5h" ]; then
  u5_int="${usage_5h%%.*}"
  u5_target=""
  u5_label=""
  if [ -n "$usage_5h_resets" ]; then
    calc_pacing_target "$usage_5h_resets" $((5 * 3600)) || true; u5_target=$REPLY
    u5_label_style="time"
    [ "$usage_label" = "countdown" ] && u5_label_style="countdown"
    format_reset_label "$usage_5h_resets" "$u5_label_style" || true; u5_reset_label=$REPLY
    [ -n "$u5_reset_label" ] && u5_label="(${u5_reset_label})"
    # Burn-rate forecast: when on track to hit the limit before reset, swap the
    # countdown for a "▲ time-to-limit" warning (the more actionable number).
    if [ "${usage_forecast:-true}" = "true" ] && calc_forecast "$usage_5h_resets" $((5 * 3600)) "$u5_int" && [ -n "$REPLY" ]; then
      u5_label="(▲${REPLY})"
    fi
  fi
  build_progress_bar "$u5_int" "$u5_target"; u5_bar_output="$REPLY_COLOUR"$'\n'"$REPLY"
  u5_bar_clr="${u5_bar_output%%$'\n'*}"
  u5_bar="${u5_bar_output#*$'\n'}"
  mark_above "usage_5h"
  add_seg "5hr${u5_label:+ ${u5_label}} ${u5_bar} ${u5_bar_clr}${u5_int}%${CLR_RESET}${usage_stale_suffix}" 3 "usage" "usage_5h"
fi

# Weekly usage limit (priority 3)
if [ "$show_usage_7d" = "true" ] && [ -n "$usage_7d" ]; then
  u7_int="${usage_7d%%.*}"
  u7_resets="$usage_7d_resets"
  u7_prefix="wk"
  u7_suffix="$usage_stale_suffix"
  # Model-scoped weekly swap (usage_scoped, default on): when a per-model
  # weekly limit is running HIGHER than the all-models one, it is the limit
  # that will actually throttle you — show it instead, with the model named in
  # the prefix ("wk:Fable"). Everything downstream (pacing marker, countdown,
  # burn-rate forecast) computes on the swapped numbers. Same segment name and
  # slot, so layouts/truncation are unaffected. Equal or lower scoped usage
  # keeps the plain all-models bar.
  if [ -n "$usage_wk_scoped" ]; then
    ws_int="${usage_wk_scoped%%.*}"
    if [ "$ws_int" -gt "$u7_int" ] 2>/dev/null; then
      u7_int="$ws_int"
      u7_resets="$usage_wk_scoped_resets"
      if [ -n "$usage_wk_scoped_model" ]; then
        sanitize "$usage_wk_scoped_model"; ws_name="${REPLY:0:12}"
        [ -n "$ws_name" ] && u7_prefix="wk:${ws_name}"
      fi
      # Scoped data always comes from the cache; mark it when it's aged even
      # if the (stdin-fed) 5h bar is real-time.
      [ "$scoped_stale" = "true" ] && u7_suffix="~"
    fi
  fi
  u7_target=""
  u7_label=""
  if [ -n "$u7_resets" ]; then
    calc_pacing_target "$u7_resets" $((7 * 86400)) || true; u7_target=$REPLY
    u7_label_style="day"
    [ "$usage_label" = "countdown" ] && u7_label_style="countdown"
    format_reset_label "$u7_resets" "$u7_label_style" || true; u7_reset_label=$REPLY
    [ -n "$u7_reset_label" ] && u7_label="(${u7_reset_label})"
    if [ "${usage_forecast:-true}" = "true" ] && calc_forecast "$u7_resets" $((7 * 86400)) "$u7_int" && [ -n "$REPLY" ]; then
      u7_label="(▲${REPLY})"
    fi
  fi
  build_progress_bar "$u7_int" "$u7_target"; u7_bar_output="$REPLY_COLOUR"$'\n'"$REPLY"
  u7_bar_clr="${u7_bar_output%%$'\n'*}"
  u7_bar="${u7_bar_output#*$'\n'}"
  # The limit of one model has a bar of its own there.
  if [ "$u7_prefix" = "wk" ]; then mark_above "usage_7d"; else mark_above "usage_model"; fi
  add_seg "${u7_prefix}${u7_label:+ ${u7_label}} ${u7_bar} ${u7_bar_clr}${u7_int}%${CLR_RESET}${u7_suffix}" 3 "usage" "usage_7d"
fi

# Usage promotion (priority 5). Needs a usage window in this session: API-key,
# Bedrock and other pay-per-token sessions have none, so there is nothing to double.
if [ -n "$promo_label" ] && [ -n "${usage_5h}${usage_7d}" ]; then
  format_reset_label "$promo_end" "countdown" || true
  mark_above "usage_promo"
  add_seg "${CLR_ADD}${promo_label} usage${REPLY:+ (${REPLY})}${CLR_RESET}" 5 "usage" "usage_promo"
fi

# Lines changed (priority 5)
if [ "$show_lines_changed" = "true" ]; then
  added="${lines_added:-0}"
  removed="${lines_removed:-0}"
  added_int="${added%%.*}"
  removed_int="${removed%%.*}"
  if [ "$auto_hide" != "true" ] || [ "$added_int" -gt 0 ] || [ "$removed_int" -gt 0 ]; then
    add_seg "${ICON_LINES}${CLR_ADD}+${added_int}${CLR_RESET} ${CLR_DEL}-${removed_int}${CLR_RESET}" 5 "git" "lines_changed"
  fi
fi

# Dirty file count (priority 5)
if [ "$show_dirty_count" = "true" ] && [ -n "$dirty_count" ]; then
  if [ "$auto_hide" != "true" ] || [ "$dirty_count" -gt 0 ] 2>/dev/null; then
    dirty_icon=""
    [ "$use_icons" = "true" ] && dirty_icon="● "
    add_seg "${CLR_WARN}${dirty_icon}${dirty_count} dirty${CLR_RESET}" 5 "git" "dirty"
  fi
fi

# Ahead/behind remote (priority 6)
if [ "$show_ahead_behind" = "true" ]; then
  ab_behind="${behind_count:-0}"
  ab_ahead="${ahead_count:-0}"
  if [ "$auto_hide" != "true" ] || [ "$ab_behind" -gt 0 ] || [ "$ab_ahead" -gt 0 ] 2>/dev/null; then
    ab_text=""
    [ "$ab_behind" -gt 0 ] 2>/dev/null && ab_text+="↓${ab_behind}"
    [ "$ab_ahead" -gt 0 ] 2>/dev/null && { [ -n "$ab_text" ] && ab_text+=" "; ab_text+="↑${ab_ahead}"; }
    [ -n "$ab_text" ] && add_seg "${CLR_INFO}${ab_text}${CLR_RESET}" 6 "git" "ahead_behind"
  fi
fi

# Stash count (priority 6)
if [ "$show_stash" = "true" ]; then
  sc="${stash_count:-0}"
  if [ "$auto_hide" != "true" ] || [ "$sc" -gt 0 ] 2>/dev/null; then
    stash_icon=""
    [ "$use_icons" = "true" ] && stash_icon="≡ "
    add_seg "${CLR_WARN}${stash_icon}stash:${sc}${CLR_RESET}" 6 "git" "stash"
  fi
fi

# Pull request (priority 6) — from the stdin pr block (CC 2.1.145+), so no
# gh calls needed. Coloured by review state; vanishes when the PR closes.
# With pr_link=true (default) the segment is wrapped in an OSC 8 hyperlink
# to pr.url — Claude Code (verified against 2.1.170) converts OSC 8 into
# real clickable links and strips it where unsupported.
if [ "$show_pr" = "true" ]; then
  extract_block "$input" "pr"; pr_block=$REPLY
  if [ -n "$pr_block" ]; then
    extract_num_from "$pr_block" "number"; pr_number=$REPLY
    if [ -n "$pr_number" ]; then
      pr_number="${pr_number%%.*}"
      extract_from "$pr_block" "review_state"; pr_state=$REPLY
      case "$pr_state" in
        approved)          pr_clr="$CLR_ADD" ;;
        changes_requested) pr_clr="$CLR_DEL" ;;
        draft)             pr_clr="$CLR_DIM" ;;
        pending)           pr_clr="$CLR_WARN" ;;
        *)                 pr_clr="$CLR_INFO" ;;
      esac
      pr_text="PR #${pr_number}"
      if [ "$pr_link" = "true" ]; then
        extract_from "$pr_block" "url"; pr_url=$REPLY
        sanitize "$pr_url"; pr_url=$REPLY
        # Strict allowlist: https only, and none of the characters that
        # could break out of the OSC payload or confuse the width maths
        case "$pr_url" in
          *" "*|*'"'*|*"'"*|*\\*|*\;*|*\]*) pr_url="" ;;
          https://?*) ;;
          *) pr_url="" ;;
        esac
        if [ -n "$pr_url" ]; then
          pr_text="${ESC_CH}]8;;${pr_url}${ESC_CH}\\${pr_text}${ESC_CH}]8;;${ESC_CH}\\"
        fi
      fi
      add_seg "${pr_clr}${pr_text}${CLR_RESET}" 6 "git" "pr"
    fi
  fi
fi

# Claude API status (priority 3) — shows ONLY when degraded. cs_ind/cs_ts were
# set by check_claude_status from the background-refreshed cache. The staleness
# ceiling (cache_seconds * 6 ≈ 30 min) drops a phantom outage after a long sleep
# or a sustained fetch failure; the tier floor (claude_status_min) suppresses
# the noisier minor/maintenance states out of the box.
if [ "$show_claude_status" = "true" ] && [ -n "$cs_ind" ] && [ "$cs_ind" != "none" ]; then
  case "$cs_ts" in ''|*[!0-9]*) cs_ts=0 ;; esac
  if [ "$cs_ts" -gt 0 ] && [ $(( NOW_EPOCH - cs_ts )) -le $(( claude_status_cache_seconds * 6 )) ]; then
    claude_status_rank "$cs_ind"; cs_rk=$REPLY
    case "$claude_status_min" in
      minor|maintenance) cs_floor=1 ;;
      critical)          cs_floor=3 ;;
      *)                 cs_floor=2 ;;   # 'major' (default)
    esac
    if [ "$cs_rk" -ge "$cs_floor" ]; then
      case "$cs_ind" in
        critical)    cs_clr="$CLR_DEL";  cs_g="●"; cs_t="Claude: critical outage" ;;
        major)       cs_clr="$CLR_DEL";  cs_g="●"; cs_t="Claude: major outage" ;;
        minor)       cs_clr="$CLR_WARN"; cs_g="▲"; cs_t="Claude: degraded" ;;
        maintenance) cs_clr="$CLR_INFO"; cs_g="◷"; cs_t="Claude: maintenance" ;;
      esac
      cs_seg_text="$cs_t"
      [ "$use_icons" = "true" ] && cs_seg_text="${cs_g} ${cs_t}"
      # Fixed, trusted literal URL — trivially satisfies the PR segment's
      # OSC 8 allowlist; reuse the same hyperlink form, gated on pr_link.
      if [ "$pr_link" = "true" ]; then
        cs_seg_text="${ESC_CH}]8;;https://status.claude.com${ESC_CH}\\${cs_seg_text}${ESC_CH}]8;;${ESC_CH}\\"
      fi
      add_seg "${cs_clr}${cs_seg_text}${CLR_RESET}" 3 "" "claude_status"
    fi
  fi
fi

# Session duration (priority 7)
if [ "$show_duration" = "true" ] && [ -n "$duration_ms" ] && [ "$duration_ms" != "0" ]; then
  total_secs=$(( ${duration_ms%%.*} / 1000 ))
  hours=$(( total_secs / 3600 ))
  mins=$(( (total_secs % 3600) / 60 ))
  dur_icon="$ICON_DURATION"

  dur_text=""
  if [ "$hours" -gt 0 ]; then
    dur_text="${CLR_INFO}${dur_icon}${hours}h${mins}m${CLR_RESET}"
  elif [ "$mins" -gt 0 ]; then
    dur_text="${CLR_INFO}${dur_icon}${mins}m${CLR_RESET}"
  elif [ "$auto_hide" != "true" ]; then
    dur_text="${CLR_INFO}${dur_icon}0m${CLR_RESET}"
  fi
  [ -n "$dur_text" ] && add_seg "$dur_text" 7 "session" "duration"
fi

# Worktree indicator (priority 8)
if [ "$show_worktree" = "true" ] && [ -n "$worktree" ]; then
  wt_icon=""
  [ "$use_icons" = "true" ] && wt_icon="⊞ "
  add_seg "${CLR_BRANCH}${wt_icon}${worktree}${CLR_RESET}" 8 "" "worktree"
fi

# Round a non-negative plain decimal to integer cents — pure bash, NO fork.
# Uses `printf -v` (a bash builtin since 3.1, so it forks nothing) for the same
# rounding the old `awk … c*100 | printf %.0f` did, then derives the integer
# from the "D.DD" form by splitting on '.'. total_cost/cost_rate come from
# extract_num and are valid decimals. Result in REPLY.
to_cents() {
  local v="$1" fmt
  printf -v fmt '%.2f' "$v" 2>/dev/null || { REPLY=0; return; }
  REPLY=$(( 10#${fmt%.*} * 100 + 10#${fmt#*.} ))
}

# Session cost (priority 4)
if [ "$show_cost" = "true" ] && [ -n "$total_cost" ]; then
  cost_is_zero=false
  case "$total_cost" in 0|0.0|0.00|0.000) cost_is_zero=true ;; esac
  if [ "$auto_hide" != "true" ] || [ "$cost_is_zero" = "false" ]; then
    printf -v cost_fmt '%.2f' "$total_cost" 2>/dev/null || cost_fmt="$total_cost"
    # Colour by cost: green < $1, yellow $1-$5, red $5+. Integer cents in pure
    # bash (no awk/printf-subshell forks on the render hot path).
    to_cents "$total_cost"; cost_cents=$REPLY
    if [ "${cost_cents:-0}" -ge 500 ] 2>/dev/null; then
      cost_clr="$CLR_BAR_HIGH"
    elif [ "${cost_cents:-0}" -ge 100 ] 2>/dev/null; then
      cost_clr="$CLR_WARN"
    else
      cost_clr="$CLR_ADD"
    fi
    add_seg "${cost_clr}\$${cost_fmt}${CLR_RESET}" 4 "session" "cost"
  fi
fi

# Cost rate (priority 4)
if [ "$show_cost_rate" = "true" ] && [ -n "$total_cost" ] && [ -n "$duration_ms" ]; then
  dur_int="${duration_ms%%.*}"
  if [ "$dur_int" -ge 60000 ] 2>/dev/null; then
    # $/hr = total_cost * 3600000 / dur_ms, computed in integer cents (no fork):
    # rate_cents = round(cost_cents * 3600000 / dur_int); dur_int >= 60000 here.
    to_cents "$total_cost"; tcents=$REPLY
    rate_cents=$(( (tcents * 3600000 + dur_int / 2) / dur_int ))
    rate_dollars=$(( rate_cents / 100 )); rate_part=$(( rate_cents % 100 ))
    if [ "$rate_part" -lt 10 ]; then cost_rate="${rate_dollars}.0${rate_part}"; else cost_rate="${rate_dollars}.${rate_part}"; fi
    if [ -n "$cost_rate" ]; then
      rate_is_zero=false
      case "$cost_rate" in 0.00) rate_is_zero=true ;; esac
      if [ "$auto_hide" != "true" ] || [ "$rate_is_zero" = "false" ]; then
        if [ "${rate_cents:-0}" -ge 500 ] 2>/dev/null; then
          rate_clr="$CLR_BAR_HIGH"
        elif [ "${rate_cents:-0}" -ge 100 ] 2>/dev/null; then
          rate_clr="$CLR_WARN"
        else
          rate_clr="$CLR_ADD"
        fi
        add_seg "${rate_clr}\$${cost_rate}/hr${CLR_RESET}" 4 "session" "cost_rate"
      fi
    fi
  fi
fi

# Update notification (priority 9: in a narrow window only the moving bars
# hint, 10, is dropped before it). Shows the new version and, when it is a
# clean version string, wraps it in an OSC 8 hyperlink to that release's notes
# (same mechanism as the PR segment; honours pr_link).
if [ -n "$update_available" ]; then
  case "$update_available" in
    ''|*[!0-9.]*) update_ver="" ;;   # not a clean version — show generic text
    *)            update_ver="$update_available" ;;
  esac
  if [ -n "$update_ver" ]; then
    if [ "$use_icons" = "true" ]; then update_text="↑ ${update_ver}"; else update_text="update ${update_ver}"; fi
    if [ "$pr_link" = "true" ]; then
      update_url="https://github.com/briansmith80/claude-code-status-bar/releases/tag/v${update_ver}"
      update_text="${ESC_CH}]8;;${update_url}${ESC_CH}\\${update_text}${ESC_CH}]8;;${ESC_CH}\\"
    fi
  elif [ "$use_icons" = "true" ]; then
    update_text="↑ update available"
  else
    update_text="update available"
  fi
  add_seg "${CLR_ADD}${update_text}${CLR_RESET}" 9 "" "update"
fi

# ── Moving bars hint ─────────────────────────────────────────
# One quiet word for people who have the status bar and not the moving bars
# add-on (mods/moving-bars). It never costs another part its place:
#   - priority 10, so it is the first part to go in a narrow window (the
#     update notice, 9, outlives it), also where enable_truncation is off;
#   - it is left out of the sum that decides whether the folder path is
#     shortened (mod_hint_idx in assemble_line), so it shows only where it
#     fits beside the bar as the bar is without it;
#   - on a line of your own that also names the activity, it shows only
#     where the whole activity line fits beside it too.
# In a preset layout a hint that found no room there is not lost: it goes
# behind the activity line where that is whole with it, or on a second row of
# its own while the bar has only one (see "Render"). Without that a window of
# a usual width never showed it.
# It shows only on a Claude Code that can run the add-on, for MOD_HINT_SECONDS
# from the first render that printed it (the stamp is written after the print
# loop, further down), and never where the add-on was used: the add-on keeps a
# file of its own under plugins/store, and tells this script what it draws
# through STATUSLINE_ABOVE. A preset layout puts it at the end of the line
# that holds the update notice; with a line1/line2/line3 of your own it shows
# only where the mod_hint token is named (see "Layout resolution"). Builtins
# only, no fork.
mod_hint_idx="" mod_hint_new="" mod_hint_shown=""
if [ "$show_mod_hint" = "true" ] && [ -z "$_env_above" ]; then
  mod_hint_on=1 mod_hint_first=""
  version_gt "${cc_version:-0}" "2.1.357" || mod_hint_on=""
  if [ -n "$mod_hint_on" ]; then
    if [ -f "$MOD_HINT_FILE" ]; then
      read -r mod_hint_first < "$MOD_HINT_FILE" 2>/dev/null || true
    fi
    case "$mod_hint_first" in
      ''|*[!0-9]*|0*|???????????*)
        # No stamp yet, or one that holds no time (damaged or changed by hand:
        # a leading zero or too many digits would make the sum below print an
        # error at every render). The week starts with this render, if it
        # prints the hint, and the stamp is then written anew.
        mod_hint_first=$NOW_EPOCH mod_hint_new=1 ;;
      *)
        # A clock that was set back reads as a week that is over.
        if [ "$NOW_EPOCH" -lt "$mod_hint_first" ] || [ $(( NOW_EPOCH - mod_hint_first )) -ge "$MOD_HINT_SECONDS" ]; then
          mod_hint_on=""
        fi ;;
    esac
  fi
  # The add-on's store file: in this install's folder, and in CLAUDE_CONFIG_DIR
  # where that is another one (a second profile that runs this install has its
  # add-ons there).
  if [ -n "$mod_hint_on" ]; then
    for mod_hint_f in "${SCRIPT_DIR}"/plugins/store/usage-bars_*.json; do
      [ -e "$mod_hint_f" ] && mod_hint_on=""
      break
    done
  fi
  if [ -n "$mod_hint_on" ] && [ -n "$CC_PROFILE_DIR" ] && [ "$CC_PROFILE_DIR" != "$SCRIPT_DIR" ]; then
    for mod_hint_f in "${CC_PROFILE_DIR}"/plugins/store/usage-bars_*.json; do
      [ -e "$mod_hint_f" ] && mod_hint_on=""
      break
    done
  fi
  # Where the stamp can't be written down the week would never end, so there
  # is no hint then. Asked with builtin tests, as the write itself only comes
  # after the print.
  if [ -n "$mod_hint_on" ] && [ -n "$mod_hint_new" ]; then
    if [ -e "$MOD_HINT_FILE" ]; then
      { [ -f "$MOD_HINT_FILE" ] && [ -w "$MOD_HINT_FILE" ]; } || mod_hint_on=""
    else
      [ -w "$SCRIPT_DIR" ] || mod_hint_on=""
    fi
  fi
  if [ -n "$mod_hint_on" ]; then
    if [ "$use_icons" = "true" ]; then mod_hint_text="✦ new: moving bars"; else mod_hint_text="new: moving bars"; fi
    if [ "$pr_link" = "true" ]; then
      mod_hint_text="${ESC_CH}]8;;${MOD_HINT_URL}${ESC_CH}\\${mod_hint_text}${ESC_CH}]8;;${ESC_CH}\\"
    fi
    mod_hint_idx=$seg_idx
    add_seg "${CLR_INFO}${mod_hint_text}${CLR_RESET}" 10 "" "mod_hint"
  fi
fi

# ── Terminal width + responsive directory ────────────────────
# Detect the usable width once (shared by dir_style=auto and truncation), then
# collapse the directory to its basename for dir_style=basename, or for
# dir_style=auto when the full line would overflow that width.
#
# Row margin: Claude Code puts the window's whole width in COLUMNS, but the row
# it draws the status line in is CC_ROW_MARGIN cells narrower (2 in from each
# side). Measured on Claude Code 2.1.358, fullscreen and classic layout alike:
# a 119-cell line was cut with "…" in windows 119 to 122 wide and whole from
# 123. So where the width comes from COLUMNS and a Claude Code version is on
# stdin, cc_cols is COLUMNS less that margin: for lines 1 to 3 (term_width)
# and for the activity line (trim_activity). It never goes under
# CC_ROW_FLOOR: 21 to 23 columns give 20, and 20 or fewer are left alone.
# max_width is taken as it is, the tput fallback too, and with no version on
# stdin (anything but Claude Code) COLUMNS counts in full, as it always did.
# Measured with the statusLine setting as the installers write it. With a
# "padding" of your own in that setting the row is narrower still. Measured on
# Claude Code 2.1.358: each step of "padding" takes two more cells from the
# row (no padding or padding 0: the row is 4 cells narrower than the window;
# padding 4: 12 cells narrower). Nothing here counts that: set max_width then.
CC_ROW_MARGIN=4
CC_ROW_FLOOR=20
cc_cols="${COLUMNS:-}"
case "$cc_version" in
  [0-9]*)
    case "$cc_cols" in
      ''|*[!0-9]*|0*|??????*) ;;   # not a width to count with: left as it is
      *)
        if [ "$cc_cols" -ge $(( CC_ROW_FLOOR + CC_ROW_MARGIN )) ]; then
          cc_cols=$(( cc_cols - CC_ROW_MARGIN ))
        elif [ "$cc_cols" -gt "$CC_ROW_FLOOR" ]; then
          cc_cols=$CC_ROW_FLOOR
        fi ;;
    esac ;;
esac
# act_cols: the width the activity line is cut to. It is cc_cols, and a
# max_width that is a number makes it narrower (the way to count with a
# "padding"), never wider: where max_width is wider than the row, the
# activity line still fits the row, as it did before max_width counted here.
act_cols="$cc_cols"
case "$max_width" in
  ''|*[!0-9]*|??????????*) ;;   # not set, or not a width to count with
  *) if [ "$(( 10#$max_width ))" -gt 1 ]; then
       case "$cc_cols" in
         ''|*[!0-9]*) act_cols=$(( 10#$max_width )) ;;
         *) if [ "$(( 10#$max_width ))" -lt "$cc_cols" ]; then act_cols=$(( 10#$max_width )); fi ;;
       esac
     fi ;;
esac
# The width is also needed where the moving bars hint is in the bar: it shows
# only where it fits, whatever dir_style and enable_truncation say.
term_width=""
if [ "$dir_style" = "auto" ] || [ "$enable_truncation" = "true" ] || [ -n "$mod_hint_idx" ]; then
  if [ -n "$max_width" ]; then
    term_width="$max_width"
  else
    # Claude Code >= 2.1.153 sets COLUMNS for statusline commands; prefer it
    # because tput cols is unreliable when output is captured (no tty).
    term_width="$cc_cols"
    # tput is asked only where the width was asked before the hint came: a
    # bar that needs the width for the hint alone takes 120, with no fork.
    if [ -z "$term_width" ] && { [ "$dir_style" = "auto" ] || [ "$enable_truncation" = "true" ]; }; then
      term_width=$(tput cols 2>/dev/null) || true
    fi
    [ -z "$term_width" ] && term_width=120
  fi
fi
if [ -n "${dir_seg_idx:-}" ] && [ "$dir_style" = "basename" ]; then
  seg_vals[$dir_seg_idx]="$dir_seg_base"
fi

# Pre-compute every segment's visible width once (reused by the per-line
# auto-collapse and truncation below). Only needed in a width-aware mode.
if [ "$dir_style" = "auto" ] || [ "$enable_truncation" = "true" ] || [ -n "$mod_hint_idx" ]; then
  for (( i=0; i<seg_idx; i++ )); do
    visible_width "${seg_vals[$i]}"; seg_widths[$i]=$REPLY
  done
fi

# ── Per-line assembly ────────────────────────────────────────
# Assemble one line from a plan (space-separated segment indices) into REPLY.
# Scoped to THIS line, it applies: the dir auto-collapse (to basename on
# overflow), priority truncation (drop the highest priority-NUMBER segment
# until it fits term_width), use_groups bracketing (closed at end-of-line), the
# "  " separator, and the dir->branch connector — branch right after dir uses
# the attached " on <icon>branch" form with no separator, reproducing the
# pre-2.19 combined segment exactly. The connector's extra width is accounted
# for in both width passes via branch_attached_w, and so are the brackets of
# use_groups (line_width, the one sum both passes use: no fork).
# The moving bars hint (mod_hint_idx) is the one part that may never cost
# another its place: (1) leaves it out, (2) drops it first, also where
# truncation is off, and (3) notes in mod_hint_shown that it was put out.
# $2 of assemble_line is 1 where the activity line shares this line: the hint
# may not take room from that either, so (2) then keeps it only where the
# whole activity line fits beside it.
# Width of one line as step (3) of assemble_line would draw it from the parts
# still in it, into REPLY. $1: the index of a part to leave out ("" for none).
# Reads assemble_line's idxs, af and cnt. With use_groups it counts what the
# brackets take too: group_open and group_close round each group and one
# space, not two, between the parts inside it. Builtins only, no fork.
line_width() {
  local skip="${1:-_}" k ix w=0 f=1 prev_idx=-1 grp="" g
  for (( k=0; k<cnt; k++ )); do
    ix="${idxs[$k]}"
    # After a part that was dropped, or is shown above by the add-on, step (3)
    # prints a branch apart from its folder: forget the part before it here too.
    if [ "${af[$k]}" = "0" ] || [ -n "${seg_above[$ix]:-}" ]; then prev_idx=-1; continue; fi
    if [ "$ix" = "$skip" ]; then prev_idx="$ix"; continue; fi
    if [ "$ix" = "${branch_seg_idx:-_}" ] && [ "$prev_idx" = "$dir_seg_idx" ]; then
      w=$(( w + branch_attached_w )); prev_idx="$ix"; continue
    fi
    g=""
    [ "$use_groups" = "true" ] && g="${seg_groups[$ix]:-}"
    if [ -n "$g" ]; then
      if [ "$g" != "$grp" ]; then
        [ -n "$grp" ] && w=$(( w + ${#group_close} ))
        [ "$f" = "1" ] && f=0 || w=$(( w + 2 ))
        w=$(( w + ${#group_open} )); grp="$g"
      else
        w=$(( w + 1 ))
      fi
    else
      if [ -n "$grp" ]; then w=$(( w + ${#group_close} )); grp=""; fi
      [ "$f" = "1" ] && f=0 || w=$(( w + 2 ))
    fi
    w=$(( w + ${seg_widths[$ix]:-0} ))
    prev_idx="$ix"
  done
  [ -n "$grp" ] && w=$(( w + ${#group_close} ))
  REPLY=$w
}

assemble_line() {
  local plan="$1" with_act="${2:-}"
  set -- $plan
  local cnt=$# idxs ix k total
  [ "$cnt" -eq 0 ] && { REPLY=""; return 0; }
  idxs=( "$@" )
  # af: which parts are still in the line. hint_k: the hint's place in this
  # line, -1 for none.
  local af=() hint_k=-1 hint_row
  for (( k=0; k<cnt; k++ )); do af[$k]=1; done
  if [ -n "$mod_hint_idx" ]; then
    for (( k=0; k<cnt; k++ )); do
      if [ "${idxs[$k]}" = "$mod_hint_idx" ]; then hint_k=$k; break; fi
    done
  fi

  # (1) dir auto-collapse, decided against THIS line's width. The hint may
  # not shorten the path: the sum is the bar's without it.
  if [ "$dir_style" = "auto" ] && [ -n "${dir_seg_idx:-}" ]; then
    local has_dir=0
    for ix in "${idxs[@]}"; do
      [ -n "${seg_above[$ix]:-}" ] && continue
      [ "$ix" = "$dir_seg_idx" ] && has_dir=1
    done
    line_width "${mod_hint_idx:-_}"; total=$REPLY
    if [ "$has_dir" = "1" ] && [ -n "$term_width" ] && [ "$total" -gt "$term_width" ] 2>/dev/null; then
      seg_vals[$dir_seg_idx]="$dir_seg_base"
      visible_width "$dir_seg_base"; seg_widths[$dir_seg_idx]=$REPLY
    fi
  fi

  if [ "$hint_k" != "-1" ]; then
    for ix in "${idxs[@]}"; do
      visible_width "${seg_vals[$ix]}"
      hint_width_known "$visible_text" || af[$hint_k]=0
    done
    if [ "$with_act" = 1 ]; then
      hint_width_known "$activity_line" || af[$hint_k]=0
    fi
  fi

  # (2) priority truncation, scoped to THIS line. With truncation off it
  # still runs for a line that holds the hint, and then only the hint can go.
  # Beside the activity the hint goes first, unless the parts, the hint, the
  # two blanks and the whole activity line fit the row.
  if [ "$hint_k" != "-1" ] && [ "$with_act" = "1" ]; then
    line_width ""; total=$REPLY
    activity_visible_width "${activity_line:-}"
    # The row the activity is cut to (act_cols) is the one that counts here.
    hint_row="$term_width"
    case "$act_cols" in ''|*[!0-9]*) ;; *) hint_row="$act_cols" ;; esac
    [ $(( total + 2 + REPLY )) -le "$hint_row" ] 2>/dev/null || af[$hint_k]=0
  fi
  if [ "$enable_truncation" = "true" ] || [ "$hint_k" != "-1" ]; then
    while :; do
      line_width ""; total=$REPLY
      [ "$total" -le "$term_width" ] 2>/dev/null && break
      local worst=-1 worstp=0
      for (( k=0; k<cnt; k++ )); do
        if [ "${af[$k]}" = "0" ] || [ -n "${seg_above[${idxs[$k]}]:-}" ]; then continue; fi
        if [ "${seg_pris[${idxs[$k]}]}" -gt "$worstp" ] 2>/dev/null; then
          worstp="${seg_pris[${idxs[$k]}]}"; worst=$k
        fi
      done
      [ "$worst" = "-1" ] && break
      if [ "$enable_truncation" != "true" ] && [ "$worst" != "$hint_k" ]; then break; fi
      af[$worst]=0
    done
  fi

  # (3) assemble: separators, optional group brackets, dir->branch connector.
  local out="" first_seg=1 current_group="" group_has_content=false prev_name=""
  local seg_sep="  " nm val this_group
  for (( k=0; k<cnt; k++ )); do
    [ "${af[$k]}" = "0" ] && { prev_name=""; continue; }
    ix="${idxs[$k]}"
    nm="${seg_names[$ix]}"
    val="${seg_vals[$ix]}"
    if [ "$ix" = "${mod_hint_idx:-_}" ]; then mod_hint_shown=1; fi
    if [ "$nm" = "branch" ] && [ "$prev_name" = "dir" ]; then
      out="${out}${branch_seg_attached}"; prev_name="branch"; continue
    fi
    this_group="${seg_groups[$ix]:-}"
    if [ "$use_groups" = "true" ] && [ -n "$this_group" ]; then
      if [ "$this_group" != "$current_group" ]; then
        [ -n "$current_group" ] && [ "$group_has_content" = "true" ] && out="${out}${group_close}"
        [ "$first_seg" != "1" ] && out="${out}${seg_sep}"
        first_seg=0
        out="${out}${group_open}"
        current_group="$this_group"; group_has_content=true
      else
        out="${out} "
      fi
    else
      if [ "$use_groups" = "true" ] && [ -n "$current_group" ] && [ "$group_has_content" = "true" ]; then
        out="${out}${group_close}"; current_group=""; group_has_content=false
      fi
      if [ "$first_seg" = "1" ]; then first_seg=0; else out="${out}${seg_sep}"; fi
    fi
    out="${out}${val}"; prev_name="$nm"
  done
  [ "$use_groups" = "true" ] && [ -n "$current_group" ] && [ "$group_has_content" = "true" ] && out="${out}${group_close}"
  REPLY="$out"
}

# ── Layout resolution ────────────────────────────────────────
# A preset expands to default per-line token strings; an explicitly set
# line1/line2/line3 (even empty) overrides the preset for that line. Tokens are
# individual segment names; 'activity' is the live line. classic line 1 is the
# sentinel __ALL__ (every segment in add order) so it tracks new segments and
# stays byte-identical to the pre-2.19 single bar.
resolve_layout_preset() {
  case "${1:-classic}" in
    three-line)
      lp1="vim model agent effort fast_mode context usage_5h usage_7d usage_promo tokens duration claude_status cost cost_rate update"
      lp2="dir branch lines_changed dirty ahead_behind stash pr worktree"
      lp3="activity" ;;
    stacked)
      lp1="dir branch model context usage_5h usage_7d usage_promo claude_status cost"
      lp2="lines_changed dirty ahead_behind stash pr duration worktree update"
      lp3="activity" ;;
    classic|*)
      lp1="__ALL__"; lp2="activity"; lp3="" ;;
  esac
}
resolve_layout_preset "${layout:-classic}"
# ${lineN+s}: distinguishes a user-set (even empty) line from an unset one.
if [ -n "${line1+s}" ]; then L1="$line1"; else L1="$lp1"; fi
if [ -n "${line2+s}" ]; then L2="$line2"; else L2="$lp2"; fi
if [ -n "${line3+s}" ]; then L3="$line3"; else L3="$lp3"; fi

# Parse one line's token string into REPLY (space-separated segment indices)
# and REPLY_ACT (1 if the activity token is present). De-dups across all lines
# via seg_placed[] / activity_placed (first occurrence wins). __ALL__ expands
# to every added segment in add order. Unknown/disabled tokens are skipped, so
# a typo is ignored and a show_*=false segment never appears.
parse_line() {
  local spec="$1" tok idx plan="" skip="_"
  REPLY_ACT=0
  if [ "$spec" = "__ALL__" ]; then
    # With a line of your own the hint is not one of "all" (mod_hint_auto).
    [ -z "$mod_hint_auto" ] && skip="${mod_hint_idx:-_}"
    idx=0
    while [ "$idx" -lt "$seg_idx" ]; do
      if [ -z "${seg_placed[$idx]:-}" ] && [ "$idx" != "$skip" ]; then
        seg_placed[$idx]=1; plan="${plan}${plan:+ }${idx}"
      fi
      idx=$((idx + 1))
    done
    REPLY="$plan"; return 0
  fi
  for tok in $spec; do
    if [ "$tok" = "activity" ]; then
      [ "${activity_placed:-0}" = "1" ] && continue
      activity_placed=1; REPLY_ACT=1; continue
    fi
    seg_index_by_name "$tok"; idx=$REPLY
    [ "$idx" = "-1" ] && continue
    [ -n "${seg_placed[$idx]:-}" ] && continue
    seg_placed[$idx]=1; plan="${plan}${plan:+ }${idx}"
  done
  REPLY="$plan"
}
activity_placed=0
# The moving bars hint is placed by the layout itself only while no line is
# your own. Once line1, line2 or line3 is set (even empty), a part shows only
# where its token is named, and so does the hint: add mod_hint to a line.
mod_hint_auto=1
[ -n "${line1+s}${line2+s}${line3+s}" ] && mod_hint_auto=""
parse_line "$L1"; line1_plan="$REPLY"; line1_act="$REPLY_ACT"
parse_line "$L2"; line2_plan="$REPLY"; line2_act="$REPLY_ACT"
parse_line "$L3"; line3_plan="$REPLY"; line3_act="$REPLY_ACT"

# Never silently lose the update notice: if an update is available but the
# 'update' token wasn't placed, append it to the last line with metric content.
if [ -n "$update_available" ]; then
  seg_index_by_name "update"; upd_idx=$REPLY
  if [ "$upd_idx" != "-1" ] && [ -z "${seg_placed[$upd_idx]:-}" ]; then
    if   [ -n "$line3_plan" ]; then line3_plan="${line3_plan} ${upd_idx}"
    elif [ -n "$line2_plan" ]; then line2_plan="${line2_plan} ${upd_idx}"
    else line1_plan="${line1_plan}${line1_plan:+ }${upd_idx}"; fi
    seg_placed[$upd_idx]=1
  fi
fi

# The moving bars hint in a preset: classic has it at the end of line 1
# through __ALL__. The two other presets do not name it (their strings are
# held equal to the add-on's and the website's copies), so it is added here,
# at the end of the line that holds the update notice: line 1 in three-line,
# line 2 in stacked. Where that line has nothing else, it goes to the other
# one.
if [ -n "$mod_hint_idx" ] && [ -n "$mod_hint_auto" ] && [ -z "${seg_placed[$mod_hint_idx]:-}" ]; then
  mod_hint_line=1
  if [ "${layout:-classic}" = "stacked" ]; then mod_hint_line=2; fi
  if [ "$mod_hint_line" = "2" ] && [ -z "$line2_plan" ]; then mod_hint_line=1; fi
  if [ "$mod_hint_line" = "1" ] && [ -z "$line1_plan" ] && [ -n "$line2_plan" ]; then mod_hint_line=2; fi
  if [ "$mod_hint_line" = "2" ]; then
    line2_plan="${line2_plan} ${mod_hint_idx}"
  else
    line1_plan="${line1_plan}${line1_plan:+ }${mod_hint_idx}"
  fi
  seg_placed[$mod_hint_idx]=1
fi

# ── Activity-line trimming ───────────────────────────────────
# Visible width of an activity string (in REPLY): colour tokens were
# substituted with raw SGR escape bytes, so strip that pattern before
# counting. Pure bash, fork-free, bash 3.2 safe.
activity_visible_width() {
  local s="$1" pat="${ESC_CH}\[[0-9;]*m"
  while [[ $s =~ $pat ]]; do s="${s//"${BASH_REMATCH[0]}"/}"; done
  REPLY=${#s}
}

# Trim $activity_line to a column budget ($1), returning the trimmed copy in
# REPLY (the original is left intact). Colour-aware: drop whole '  │  ' parts
# from the end until it fits — never cutting inside an escape sequence — then,
# once a part has been dropped, leave room for a dim ' …' marker; finally hard-
# cut if a single part is still too wide. A non-numeric or <=1 budget returns
# the line unchanged. With budget=COLUMNS this is byte-identical to the
# pre-2.19 line-2 trim. The caller passes act_cols: cc_cols (COLUMNS less the
# row margin when a Claude Code version is on stdin), or a max_width that is
# narrower than that.
trim_activity() {
  local limit="$1" line="${activity_line:-}"
  case "$limit" in
    ''|*[!0-9]*) REPLY="$line"; return 0 ;;
  esac
  if [ "$limit" -gt 1 ]; then
    if [ "${activity_has_colour:-false}" = "true" ]; then
      local act_dropped=false act_limit="$limit"
      while :; do
        activity_visible_width "$line"
        [ "$REPLY" -gt "$act_limit" ] || break
        case "$line" in
          *"  │  "*)
            line="${line%"  │  "*}"
            act_dropped=true
            act_limit=$(( limit - 2 ))
            ;;
          *) break ;;
        esac
      done
      [ "$act_dropped" = "true" ] && line="${line}${CLR_DIM//\\033/$ESC_CH} …"
      activity_visible_width "$line"
      if [ "$REPLY" -gt "$limit" ]; then
        local act_pat="${ESC_CH}\[[0-9;]*m"
        while [[ $line =~ $act_pat ]]; do line="${line//"${BASH_REMATCH[0]}"/}"; done
        line="${line:0:$(( limit - 1 ))}…"
      fi
    elif [ "${#line}" -gt "$limit" ]; then
      line="${line:0:$(( limit - 1 ))}…"
    fi
  fi
  REPLY="$line"
}

sl_profile "segments+render"

# ── Render ───────────────────────────────────────────────────
# Print each non-empty line; a newline separates printed lines (never trailing,
# never a blank row for an empty line — preserving the pre-2.19 "line 2 only
# when there's data" behaviour). Metric content prints with %b; the activity
# tail is untrusted transcript text and always prints with %s.
# Start every background job queued during this render with one detached
# spawn, before printing so a cancelled render (killed once the next one
# starts) has already handed its work off.
flush_jobs
emitted=0
for ln in 1 2 3; do
  case "$ln" in
    1) line_plan="$line1_plan"; line_act="$line1_act" ;;
    2) line_plan="$line2_plan"; line_act="$line2_act" ;;
    3) line_plan="$line3_plan"; line_act="$line3_act" ;;
  esac

  # line_has_act: the activity line shares this line (assemble_line weighs
  # the moving bars hint by it).
  line_has_act=0
  if [ "$line_act" = "1" ] && [ -n "${activity_line:-}" ]; then line_has_act=1; fi

  metric="" act_hint=""
  [ -n "$line_plan" ] && { assemble_line "$line_plan" "$line_has_act"; metric="$REPLY"; }

  act_str=""
  if [ "$line_has_act" = "1" ]; then
    if [ -z "$metric" ]; then
      # Activity alone on this line: trim to the whole row (act_cols:
      # COLUMNS less the row margin where Claude Code is the one that asks,
      # or a narrower max_width).
      trim_activity "$act_cols"; act_str="$REPLY"
      # The moving bars hint, where its own line had no room: only behind an
      # activity line that is whole with it.
      if [ -n "$mod_hint_idx" ] && [ -n "$mod_hint_auto" ] && [ -z "$mod_hint_shown" ] && [ "$act_str" = "$activity_line" ]; then
        activity_visible_width "$act_str"
        # A letter that may take two cells (a file name in Chinese) is counted
        # as one, so with any the hint waits: only the line's own signs pass.
        if hint_width_known "$act_str" && [ $(( REPLY + 2 + ${seg_widths[$mod_hint_idx]:-0} )) -le "$act_cols" ] 2>/dev/null; then
          act_hint="  ${seg_vals[$mod_hint_idx]}"; mod_hint_shown=1
        fi
      fi
    else
      # Activity sharing a line with metrics: trim to the leftover budget.
      case "$act_cols" in
        ''|*[!0-9]*) act_str="$activity_line" ;;
        *) visible_width "$metric"; budget=$(( act_cols - REPLY - 2 ))
           for ix in $line_plan; do
             [ -n "${seg_above[$ix]:-}" ] || continue
             visible_width "${seg_vals[$ix]}"; budget=$(( budget + REPLY + 2 ))
           done
           # Under 2 cells of room the activity is left out of this line: a
           # limit that small would give it back whole (see trim_activity).
           if [ "$budget" -ge 2 ]; then trim_activity "$budget"; act_str="$REPLY"; fi ;;
      esac
    fi
  fi

  [ -z "$metric" ] && [ -z "$act_str" ] && continue
  [ "$emitted" -gt 0 ] && printf '\n'
  emitted=$(( emitted + 1 ))
  # Print with %s, NEVER %b: the script's own colours / OSC 8 links already
  # carry real ESC bytes (set at their source), so an untrusted field holding
  # the printable text "\033" (or "\e", "\x1b", ...) can never be decoded into
  # a live control sequence here. sanitize() strips any raw ESC bytes upstream.
  [ -n "$metric" ] && printf '%s' "$metric"
  if [ -n "$act_str" ]; then
    [ -n "$metric" ] && printf '%s' "  "
    printf '%s%s%s%s' "${CLR_DIM}" "${act_str}" "${CLR_RESET}" "$act_hint"
  fi
done
# The hint on a second row of its own, while the bar has only one. It never
# makes a third.
if [ -n "$mod_hint_idx" ] && [ -n "$mod_hint_auto" ] && [ -z "$mod_hint_shown" ] && [ "$emitted" = "1" ] \
  && [ "${seg_widths[$mod_hint_idx]:-0}" -le "$term_width" ] 2>/dev/null; then
  printf '\n%s' "${seg_vals[$mod_hint_idx]}"; mod_hint_shown=1
fi

# ── Moving bars hint: its week starts once it was printed ────
# mod_hint_new: there is no stamp with a time in it yet. mod_hint_shown: this
# render put the hint out (a narrow one drops it, and then the week has not
# started). The write comes after the print, with its errors dropped, so it
# can never change the bar or its exit status.
if [ -n "$mod_hint_new" ] && [ -n "$mod_hint_shown" ]; then
  { printf '%s\n' "$NOW_EPOCH" > "$MOD_HINT_FILE"; } 2>/dev/null || true
fi

# ── Session file (opt-in, session_file=true) ─────────────────
# Keeps ~/.claude/.statusline-sessions/<session_id>.json up to date for other
# local tools (a terminal panel showing each session's context use). Claude
# Code tells only the status line the real context window size (1M vs
# 200k/400k); hooks never see it. One line of JSON:
#   {"session_id":"…","context_window_size":1000000,"total_input_tokens":257000,
#    "used_percentage":26,"compact_at":967000,"cwd":"C:\\…","at":<epoch>}
# Values are the ones already extracted above, and a missing one is null. Only
# compact_at is worked out (resolve_context_window), so it can be off in the
# first few percent; it is null when compaction is off or the window is unknown.
# It runs after the bar has printed, so it can never change the output, and
# any failure is swallowed. Hot path: an unchanged render reads the old file
# with the read builtin, compares, and stops (no fork, no write; `at` is the
# time of the last change). A change writes a temp file (printf, a builtin)
# and renames it over the old one (one mv), so a reader never sees half a
# file; a failed rename just retries on the next render. Swept after 7 days
# untouched (sweep_old_caches); --uninstall removes the folder.

# JSON number for $1 into REPLY, or null when empty. extract_num_from only
# ever captures digits with an optional fraction; a trailing "." is dropped.
json_num_or_null() {
  REPLY="${1%.}"
  case "$REPLY" in ''|*[!0-9.]*) REPLY=null ;; esac
}

# JSON string body for $1 into REPLY: escapes backslash and double quote, so
# the Windows path C:\a becomes C:\\a. sanitize() has already stripped every
# control byte, so nothing else needs escaping. Fork-free left-to-right scan,
# like json_unescape; fast path when neither character is present.
json_escape() {
  local s="$1" out="" chunk
  case $s in
    *[\\\"]*) ;;
    *) REPLY=$s; return 0 ;;
  esac
  while [ -n "$s" ]; do
    chunk=${s%%[\\\"]*}            # text before the next \ or "
    if [ "$chunk" = "$s" ]; then out+=$s; break; fi
    out+=$chunk'\'${s:${#chunk}:1}
    s=${s:${#chunk}+1}
  done
  REPLY=$out
}

write_session_file() {
  local dir="${SCRIPT_DIR}/.statusline-sessions" f tmp body old="" size tok pct ca win dir_json=null
  f="${dir}/${session_id}.json"
  json_num_or_null "$context_size"; size=$REPLY
  tok=""
  if [ -n "$cw_block" ]; then extract_num_from "$cw_block" "total_input_tokens"; tok=$REPLY; fi
  json_num_or_null "$tok"; tok=$REPLY
  json_num_or_null "$used"; pct=$REPLY
  if [ "$show_context_bar" = "true" ]; then
    ca=$compact_tokens            # already resolved for the bar's marker
  else
    win=""
    if [ -n "$context_size" ] && [ "$context_size" != "0" ]; then win="${context_size%%.*}"; fi
    resolve_context_window "$win" "${used%%.*}" "${tok%%.*}"; ca=$compact_tokens
  fi
  json_num_or_null "$ca"; ca=$REPLY
  if [ -n "$cwd" ]; then json_escape "$cwd"; dir_json="\"${REPLY}\""; fi
  body="{\"session_id\":\"${session_id}\",\"context_window_size\":${size},\"total_input_tokens\":${tok},\"used_percentage\":${pct},\"compact_at\":${ca},\"cwd\":${dir_json}"
  # Unchanged since the last write (everything but "at"): nothing to do.
  if [ -f "$f" ]; then read -r old < "$f" || true; fi
  case $old in "$body",\"at\":*) return 0 ;; esac
  if [ ! -d "$dir" ]; then mkdir "$dir" || return 0; fi
  # Not *.json, so a reader listing the folder never picks up a temp file.
  tmp="${dir}/.${session_id}.$$.tmp"
  if ! printf '%s,"at":%s}\n' "$body" "$NOW_EPOCH" > "$tmp"; then rm -f "$tmp"; return 0; fi
  mv -f "$tmp" "$f" || rm -f "$tmp"
  return 0
}

if [ "$session_file" = "true" ] && [ -n "$session_id" ]; then
  write_session_file 2>/dev/null || true
fi
