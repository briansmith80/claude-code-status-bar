#!/usr/bin/env bash
#
# Claude Code Status Bar — Installer
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.sh | bash

set -euo pipefail

# Overridable so forks / CI / offline installs can point at another source
# (e.g. a local file:// or http:// mirror). The integrity check below still
# verifies every download against that source's SHA256SUMS.
REPO_RAW="${STATUSLINE_REPO_RAW:-https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main}"
SCRIPT_NAME="statusline-command.sh"

# Claude Code's config dir: CLAUDE_CONFIG_DIR when set, else ~/.claude (the
# same rule the runtime script uses, so it finds what we install).
target_dir="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
case "${OSTYPE:-}" in msys*|cygwin*) target_dir="${target_dir//\\//}" ;; esac
[ "${#target_dir}" -gt 1 ] && target_dir="${target_dir%/}"
target_file="${target_dir}/${SCRIPT_NAME}"
settings_file="${target_dir}/settings.json"

# ── Download files ─────────────────────────────────────────────
version_file="${target_dir}/.statusline-version"

mkdir -p "$target_dir"

if ! command -v curl > /dev/null 2>&1 && ! command -v wget > /dev/null 2>&1; then
  echo "Error: curl or wget is required."
  exit 1
fi

# Download $1 -> $2 using curl (preferred) or wget. Returns non-zero on failure.
fetch() {
  if command -v curl > /dev/null 2>&1; then
    curl -fsSL "$1" -o "$2"
  else
    wget -qO "$2" "$1"
  fi
}

# SHA-256 of $1 into REPLY (hash field only). sha256sum (Linux/MSYS2) then
# `shasum -a 256` (macOS); non-zero if no tool / unreadable file.
have_sha256() { command -v sha256sum > /dev/null 2>&1 || command -v shasum > /dev/null 2>&1; }
sha256_of() {
  REPLY=""
  if command -v sha256sum > /dev/null 2>&1; then REPLY="$(sha256sum "$1" 2>/dev/null)" || return 1
  elif command -v shasum > /dev/null 2>&1; then REPLY="$(shasum -a 256 "$1" 2>/dev/null)" || return 1
  else return 1; fi
  REPLY="${REPLY%% *}"; [ -n "$REPLY" ]
}

# Everything is downloaded to a temp dir first and moved into place at the end.
stage_dir="$(mktemp -d "${TMPDIR:-/tmp}/ccsb-install-XXXXXX")"
cleanup_stage() { [ -n "${stage_dir:-}" ] && rm -rf "$stage_dir"; }
trap cleanup_stage EXIT

# Download VERSION first so we can display it. It is put in place last: when a
# later step stops the install, the bar must not call the old script the new
# version, or --update would answer "already up to date".
fetch "${REPO_RAW}/VERSION" "${stage_dir}/VERSION"
VERSION=$(tr -d '[:space:]' < "${stage_dir}/VERSION")
if [ -f "$target_file" ]; then
  echo "Updating claude-code-status-bar to v${VERSION}..."
else
  echo "Installing claude-code-status-bar v${VERSION}..."
fi

# Stage the runtime files to a temp dir, verify each against the release's
# SHA256SUMS, and only THEN move them into ~/.claude — mirroring the runtime
# self-updater (security finding G1). This installer doubles as the documented
# update path, so it must not write or chmod+x a tampered / truncated / MITM'd
# download. On a checksum mismatch we abort leaving ~/.claude untouched; when no
# sha256 tool exists or the manifest can't be fetched (older fork) the check is
# skipped gracefully so those installs still work, exactly like --update.
runtime_files="${SCRIPT_NAME} statusline-helper.js statusline-subagent.js"

for f in $runtime_files; do
  if ! fetch "${REPO_RAW}/${f}" "${stage_dir}/${f}" 2>/dev/null || [ ! -s "${stage_dir}/${f}" ]; then
    rm -f "${stage_dir}/${f}"
    if [ "$f" = "$SCRIPT_NAME" ] || [ -f "$target_dir/$f" ]; then
      echo "Error: failed to download ${f} — aborting (nothing installed)." >&2
      exit 1
    fi
  fi
done

# Check staged file $1 against its SHA256SUMS entry. Fails when the entry is
# missing or the hash can't be made or differs.
sums_match() {
  local actual="" expected="" h n
  if sha256_of "${stage_dir}/$1"; then actual="$REPLY"; fi
  while read -r h n _; do
    n="${n#\*}"; n="${n##*/}"   # drop binary marker; compare basenames
    if [ "$n" = "$1" ]; then expected="$h"; break; fi
  done < "${stage_dir}/SHA256SUMS"
  [ -n "$actual" ] && [ "$actual" = "$expected" ]
}

have_sums=false
if have_sha256 && fetch "${REPO_RAW}/SHA256SUMS" "${stage_dir}/SHA256SUMS" 2>/dev/null \
   && [ -s "${stage_dir}/SHA256SUMS" ]; then
  have_sums=true
  for f in $runtime_files; do
    [ -f "${stage_dir}/${f}" ] || continue   # optional helper not downloaded
    if ! sums_match "$f"; then
      echo "Error: checksum verification failed for ${f} — aborting (nothing installed)." >&2
      exit 1
    fi
  done
  echo "  Integrity verified against SHA256SUMS."
else
  echo "  No SHA256SUMS to check against, so the files were not verified."
fi

# Verified (or skipped gracefully) — move staged files into place.
mv -f "${stage_dir}/${SCRIPT_NAME}" "$target_file"
[ -f "${stage_dir}/statusline-helper.js" ]   && mv -f "${stage_dir}/statusline-helper.js"   "${target_dir}/statusline-helper.js"
[ -f "${stage_dir}/statusline-subagent.js" ] && mv -f "${stage_dir}/statusline-subagent.js" "${target_dir}/statusline-subagent.js"

chmod +x "$target_file"
mv -f "${stage_dir}/VERSION" "$version_file"
echo "  Script installed to: ${target_file}"
echo "  Version: ${VERSION}"

# ── Config template ────────────────────────────────────────────
# Ship a commented reference template (always refreshed) and create the live
# statusline.conf from it on first install ONLY — never overwrite an existing
# one (user config survives updates). Every line in it is commented, so a fresh
# copy changes nothing; it just makes the options discoverable and editable.
# Checked like the other files: seeded as statusline.conf, it is run as shell.
template_installed=false
conf_example="${target_dir}/statusline.conf.example"
conf_file="${target_dir}/statusline.conf"
if fetch "${REPO_RAW}/statusline.conf.example" "${stage_dir}/statusline.conf.example" 2>/dev/null \
   && [ -s "${stage_dir}/statusline.conf.example" ]; then
  if [ "$have_sums" = "false" ] || sums_match statusline.conf.example; then
    mv -f "${stage_dir}/statusline.conf.example" "$conf_example"
    template_installed=true
  else
    echo "  Config template skipped (it does not match SHA256SUMS)."
  fi
fi
if [ "$template_installed" = true ] && [ ! -f "$conf_file" ]; then
  cp "$conf_example" "$conf_file"
  echo "  Config created: ${conf_file} (commented — edit to customise)"
elif [ -f "$conf_file" ]; then
  echo "  Config kept: ${conf_file} (new options are in statusline.conf.example)"
fi

# ── Update settings.json ─────────────────────────────────────
# On Windows, settings.json needs native paths (C:/...): Claude Code spawns
# these commands via PowerShell or cmd when Git Bash is missing, and native
# node resolves an MSYS path like /c/Users/... to C:\c\Users\... and dies.
settings_script_path="$target_file"
settings_subagent_path="${target_dir}/statusline-subagent.js"
if command -v cygpath > /dev/null 2>&1; then
  settings_script_path=$(cygpath -m "$settings_script_path" 2>/dev/null || echo "$settings_script_path")
  settings_subagent_path=$(cygpath -m "$settings_subagent_path" 2>/dev/null || echo "$settings_subagent_path")
fi

# Quote the script paths so the commands survive profile dirs with spaces
# (e.g. C:/Users/John Smith) under every spawn shell (bash, PowerShell, cmd)
command_value="bash \"${settings_script_path}\""
# The subagentStatusLine command this installer wrote before the agent rows
# became a mod; used below only to recognise (and retire) that entry.
subagent_value="node \"${settings_subagent_path}\""
# Several steps below may rewrite settings.json. Keep it as it was; the copy is
# removed again at the end when nothing changed.
settings_backup=""
if [ -f "$settings_file" ]; then
  settings_backup="${settings_file}.backup-$(date +%Y%m%d-%H%M%S)"
  cp -p "$settings_file" "$settings_backup"
fi
# JSON-escaped copy for contexts that write raw JSON text
command_value_json=${command_value//\"/\\\"}

# How every node step below reads settings.json. Reading it as 'utf8' would turn
# each byte that is not valid UTF-8 into a "?" sign, and the step would save it
# that way. This stops instead, and the file stays as it was. A byte-order mark
# is dropped. Node 8 has TextDecoder in util only.
node_read="const fs = require('fs');
  const readSettings = (f) => {
    const data = JSON.parse(new (require('util').TextDecoder)('utf-8', { fatal: true }).decode(fs.readFileSync(f)));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a settings object');
    return data;
  };"

settings_by_hand() {
  echo ""
  echo "  Could not update settings automatically.${1:-}"
  echo "  Unless it has a \"statusLine\" already, add this to ${settings_file} manually:"
  echo ""
  echo "    \"statusLine\": { \"type\": \"command\", \"command\": \"${command_value_json}\", \"refreshInterval\": 60 }"
}
unreadable=" It may not be plain JSON in UTF-8, or it may be read-only."

if [ ! -f "$settings_file" ]; then
  cat > "$settings_file" <<EOF
{
  "statusLine": {
    "type": "command",
    "command": "${command_value_json}",
    "refreshInterval": 60
  }
}
EOF
  echo "  Created settings: ${settings_file}"
elif command -v node > /dev/null 2>&1; then
  node -e "$node_read
    const data = readSettings(process.argv[1]);
    if (Object.prototype.hasOwnProperty.call(data, 'statusLine')) {
      console.log('  settings.json already configured, skipped.');
      process.exit(0);
    }
    data.statusLine = { type: 'command', command: process.argv[2], refreshInterval: 60 };
    fs.writeFileSync(process.argv[1], JSON.stringify(data, null, 2) + '\n');
    console.log('  Updated settings (statusLine): ' + process.argv[1]);
  " "$settings_file" "$command_value" 2>/dev/null || settings_by_hand "$unreadable"
# The python fallbacks name the encoding: on Windows python otherwise reads the
# file in the PC's old code page and garbles accented letters.
elif command -v python3 > /dev/null 2>&1; then
  python3 -c "
import io, json, sys
path, cmd = sys.argv[1], sys.argv[2]
with io.open(path, encoding='utf-8-sig') as f: data = json.load(f)
if 'statusLine' in data:
    print('  settings.json already configured, skipped.')
    sys.exit(0)
data['statusLine'] = {'type': 'command', 'command': cmd, 'refreshInterval': 60}
with open(path, 'w') as f: json.dump(data, f, indent=2); f.write('\n')
print('  Updated settings: ' + path)
" "$settings_file" "$command_value" 2>/dev/null || settings_by_hand "$unreadable"
elif command -v python > /dev/null 2>&1; then
  python -c "
import io, json, sys
path, cmd = sys.argv[1], sys.argv[2]
with io.open(path, encoding='utf-8-sig') as f: data = json.load(f)
if 'statusLine' in data:
    print('  settings.json already configured, skipped.')
    sys.exit(0)
data['statusLine'] = {'type': 'command', 'command': cmd, 'refreshInterval': 60}
with open(path, 'w') as f: json.dump(data, f, indent=2); f.write('\n')
print('  Updated settings: ' + path)
" "$settings_file" "$command_value" 2>/dev/null || settings_by_hand "$unreadable"
elif grep -q '"statusLine"' "$settings_file"; then
  echo "  settings.json already configured, skipped."
else
  settings_by_hand
fi

# ── Migrate: ensure the statusLine block carries a refreshInterval ──
# Installs predating v2.10.1 created a statusLine block with no refreshInterval,
# so the bar only updated on a new message — countdown labels and the live
# activity line went stale while idle, and statusline.conf edits didn't show
# until the next message. Add the default to an existing block that lacks one;
# a refreshInterval the user already set is never touched. Idempotent.
if [ -f "$settings_file" ] && grep -q '"statusLine"' "$settings_file"; then
  if command -v node > /dev/null 2>&1; then
    node -e "$node_read
      const f = process.argv[1];
      const data = readSettings(f);
      const sl = data.statusLine;
      if (sl && typeof sl === 'object' && sl.refreshInterval === undefined) {
        sl.refreshInterval = 60;
        fs.writeFileSync(f, JSON.stringify(data, null, 2) + '\n');
        console.log('  Added statusLine.refreshInterval (60): ' + f);
      }
    " "$settings_file" 2>/dev/null || true
  elif command -v python3 > /dev/null 2>&1 || command -v python > /dev/null 2>&1; then
    py=python3; command -v python3 > /dev/null 2>&1 || py=python
    "$py" -c "
import io, json, sys
path = sys.argv[1]
with io.open(path, encoding='utf-8-sig') as f: data = json.load(f)
sl = data.get('statusLine')
if isinstance(sl, dict) and 'refreshInterval' not in sl:
    sl['refreshInterval'] = 60
    with open(path, 'w') as f: json.dump(data, f, indent=2); f.write('\n')
    print('  Added statusLine.refreshInterval (60): ' + path)
" "$settings_file" 2>/dev/null || true
  fi
fi

# ── Migrate commands written by older installs (Windows) ─────
# Pre-2.6.1 installs wrote MSYS-style paths (e.g. "node /c/Users/..."), which
# fail when Claude Code spawns the command via PowerShell or cmd instead of
# Git Bash, and unquoted paths, which break on profile dirs with spaces.
# Rewrite only exact matches of this installer's own old commands; customised
# entries are never touched.
if [ -f "$settings_file" ] && command -v node > /dev/null 2>&1 \
  && command -v cygpath > /dev/null 2>&1; then
  node -e "$node_read
    const [file, newBash, oldBash1, oldBash2] = process.argv.slice(1);
    const data = readSettings(file);
    const entry = data.statusLine;
    if (entry && [oldBash1, oldBash2].includes(entry.command)) {
      entry.command = newBash;
      fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
      console.log('  Migrated to Windows-native quoted paths (statusLine): ' + file);
    }
  " "$settings_file" \
    "$command_value" "bash ${target_file}" "bash ${settings_script_path}" 2>/dev/null \
    || echo "  Settings migration check skipped (could not parse settings.json)."
fi

# ── Retire subagentStatusLine (now a mod) ────────────────────
# Claude Code deprecated the subagentStatusLine setting in favour of mods and
# warns about it at startup; the agent panel rows now ship as the
# status-bar-agent-rows mod (mods/agent-rows). Remove only an entry this
# installer wrote (any of its path forms), and only once Claude Code draws the
# rows through a mod (2.1.326+). A custom entry is never touched.
mods_min="2.1.326"
cc_version=$(claude --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1) || cc_version=""
oldest=$(printf '%s\n%s\n' "$mods_min" "${cc_version:-0.0.0}" | sort -t. -k1,1n -k2,2n -k3,3n | head -n 1)
if [ -n "$cc_version" ] && [ "$oldest" = "$mods_min" ] \
  && [ -f "$settings_file" ] && grep -q '"subagentStatusLine"' "$settings_file"; then
  own_forms=("$subagent_value" "node ${settings_subagent_path}" "node ${target_dir}/statusline-subagent.js" "node ~/.claude/statusline-subagent.js")
  retire_py='
import io, json, sys
path, own = sys.argv[1], sys.argv[2:]
with io.open(path, encoding="utf-8-sig") as f: data = json.load(f)
entry = data.get("subagentStatusLine")
if isinstance(entry, dict) and entry.get("command") in own:
    del data["subagentStatusLine"]
    with open(path, "w") as f: json.dump(data, f, indent=2); f.write("\n")
    print("  Removed the deprecated subagentStatusLine entry: " + path)
'
  if command -v node > /dev/null 2>&1; then
    node -e "$node_read
      const [file, ...own] = process.argv.slice(1);
      const data = readSettings(file);
      const entry = data.subagentStatusLine;
      if (entry && own.includes(entry.command)) {
        delete data.subagentStatusLine;
        fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
        console.log('  Removed the deprecated subagentStatusLine entry: ' + file);
      }
    " "$settings_file" "${own_forms[@]}" 2>/dev/null || true
  elif command -v python3 > /dev/null 2>&1; then
    python3 -c "$retire_py" "$settings_file" "${own_forms[@]}" || true
  elif command -v python > /dev/null 2>&1; then
    python -c "$retire_py" "$settings_file" "${own_forms[@]}" || true
  fi
fi

if [ -n "$settings_backup" ]; then
  # cksum, not cmp: cmp is not part of coreutils, and a small system may not
  # have it. Without an answer the copy stays.
  backup_sum=$(cksum < "$settings_backup" 2>/dev/null) || backup_sum=""
  if [ -n "$backup_sum" ] && [ "$backup_sum" = "$(cksum < "$settings_file" 2>/dev/null)" ]; then
    rm -f "$settings_backup"
  else
    echo "  Settings backup: ${settings_backup}"
  fi
fi

# ── Clear update cache ────────────────────────────────────────
rm -f "${target_dir}/.statusline-update-cache"

echo ""
echo "Done! Your status bar should appear automatically."

# ── The moving bars (an add-on for Claude Code) ──────────────
# Asked once at the end, and only where a person can answer: there is a
# terminal, no CI and no Claude Code that runs this. `curl | bash` has the
# script on stdin, so the answer comes from the terminal itself. No answer in
# a minute counts as no. STATUSLINE_MOVING_BARS=yes or =no answers beforehand.
# STATUSLINE_TTY is for the tests.
bars_min="2.1.358"
bars_source="briansmith80/claude-code-status-bar"
bars_state="tell"   # tell | there | added | failed | quiet

oldest=$(printf '%s\n%s\n' "$bars_min" "${cc_version:-0.0.0}" | sort -t. -k1,1n -k2,2n -k3,3n | head -n 1)
if [ "$oldest" = "$bars_min" ]; then
  for f in "${target_dir}"/plugins/store/usage-bars_*.json; do
    if [ -e "$f" ]; then bars_state="there"; fi
    break
  done
  bars_answer="${STATUSLINE_MOVING_BARS:-}"
  # show_mod_hint=false: they asked not to hear of it. The last one counts, as
  # the file is sourced, and a yes given beforehand is a yes.
  if [ "$bars_state" = "tell" ]; then
    hint_line=$(grep -sE '^[[:space:]]*show_mod_hint=' "${target_dir}/statusline.conf" | tail -n 1) || hint_line=""
    case "$bars_answer:${hint_line#*=}" in
      [yY]*) ;;
      *:false*|*:\"false\"*|*:\'false\'*) bars_state="quiet" ;;
    esac
  fi
  bars_tty="${STATUSLINE_TTY:-/dev/tty}"
  if [ "$bars_state" = "tell" ] && [ -z "$bars_answer" ] && [ -z "${CI:-}" ] && [ -z "${CLAUDECODE:-}" ] \
     && { exec 3< "$bars_tty"; } 2>/dev/null; then
    {
      echo ""
      echo "  There is more: the moving bars. Your context and limits as bars that fill"
      echo "  while Claude works, above the message box. Click one for a side panel with"
      echo "  your usage, your agents and all settings."
      echo "  It is an add-on from this same project: code of its own that runs inside"
      echo "  Claude Code. It sends nothing anywhere, and /bars off hides it."
      printf '  Add the moving bars too? [Y/n] '
    } >> "$bars_tty" 2>/dev/null || true
    # In the background a read from the terminal would stop this script for
    # good. With the signal ignored it fails, and that is a no.
    trap '' TTIN TTOU
    if IFS= read -r -t 60 bars_answer <&3; then
      bars_answer="${bars_answer:-yes}"
    else
      bars_answer="no"
      echo ""
    fi
    exec 3<&-
  fi
  case "$bars_state:$bars_answer" in
    tell:[yY]*)
      echo ""
      echo "  Adding the moving bars..."
      bars_state="failed"
      # A marketplace that was added earlier can be an older list without the
      # add-on: fetch the new one and try once more.
      if claude plugin install usage-bars --marketplace "$bars_source" < /dev/null; then
        bars_state="added"
      elif claude plugin marketplace update claude-code-status-bar < /dev/null \
        && claude plugin install usage-bars --marketplace "$bars_source" < /dev/null; then
        bars_state="added"
      fi ;;
  esac
fi

echo ""
case "$bars_state" in
  added)
    echo "  The moving bars are in. Start Claude Code again, then type:"
    echo "    /bars demo       see them move"
    echo "    /bars settings   pick what you see"
    echo "    /bars off        hide them" ;;
  tell|failed)
    if [ "$bars_state" = "failed" ]; then
      echo "  The moving bars could not be added from here. The status bar works without them."
      echo "  To try again, run in Claude Code:"
    else
      echo "  The moving bars: your context and limits as bars that fill while Claude works,"
      echo "  above the message box, with a side panel. For Claude Code ${bars_min} or later."
      echo "  To add them, run in Claude Code:"
    fi
    echo "    /plugin install usage-bars --marketplace briansmith80/claude-code-status-bar"
    echo "  If Claude Code does not find the add-on, type this and try again:"
    echo "    /plugin marketplace update claude-code-status-bar"
    echo "  Then type /bars demo. If it shows nothing, start Claude Code again."
    echo ""
    echo "  Only want the rows of the agent list in the status bar's look (2.1.326 or later)?"
    echo "    /plugin marketplace add briansmith80/claude-code-status-bar"
    echo "    /plugin install status-bar-agent-rows@claude-code-status-bar" ;;
esac
case "$bars_state" in quiet|there) ;; *) echo "" ;; esac
echo "  If it helps you, a star on GitHub helps other people find it:"
echo "    https://github.com/briansmith80/claude-code-status-bar"
