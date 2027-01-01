#!/bin/bash
#
# Runs the tests, several files at once. Shows what failed and one line at the
# end, and exits 1 when a test failed or did not run.
#
#   scripts/test.sh            everything, and the add-ons' tests where `claude` is
#   scripts/test.sh quick      without the slow files (they start git, the installer
#                              or many bars): for between two edits, not for a release
#   scripts/test.sh git usage  the files with one of these words in their name
#
# JOBS=8 runs 8 files at once instead of 4. BATS=<path> says where bats is.

cd "$(dirname "$0")/.." || exit 1

# Slowest first, so that none of them is left to run alone at the end.
SLOW="git_untrusted git_cache row_margin context_window install_settings mod_hint activity moving_bars"

bats="${BATS:-$(command -v bats || echo "$HOME/bats-core/bin/bats")}"
[ -f "$bats" ] || { echo "bats not found, see tests/README.md" >&2; exit 1; }

files=""
for name in $SLOW; do files="$files tests/$name.bats"; done
for f in tests/*.bats; do
  case " $files " in *" $f "*) ;; *) files="$files $f" ;; esac
done

mods=""
picked=""
if [ $# -eq 0 ]; then
  picked="$files"
  command -v claude > /dev/null 2>&1 && mods="mods/moving-bars mods/agent-rows"
else
  for f in $files; do
    name="${f#tests/}"; name="${name%.bats}"
    if [ "$1" = quick ]; then
      case " $SLOW " in *" $name "*) ;; *) picked="$picked $f" ;; esac
    else
      for word in "$@"; do
        case "$name" in *"$word"*) picked="$picked $f"; break ;; esac
      done
    fi
  done
fi
[ -n "$picked" ] || { echo "no test file is named like: $*" >&2; exit 1; }

# A short name: some tests look at how a long folder fits in a narrow window.
out="$(mktemp -d "${TMPDIR:-/tmp}/sl-XXXXXX")" || exit 1
# A bar's background job may hold a file for a moment after the last test, and
# Windows deletes no open file.
clean() { rm -rf "$out" 2> /dev/null || { sleep 2; rm -rf "$out"; }; }
trap clean EXIT

# Each worker takes the next file nobody has yet. The claim is a file that bash
# makes only when it is new: `mkdir` lets two win on Ubuntu 26.04 (uutils 0.10).
work() {
  local f name nr=0
  for f in $picked; do
    name="${f#tests/}" nr=$(( nr + 1 ))
    ( set -C; : > "$out/$name.taken" ) 2> /dev/null || continue
    bash "$bats" --tap --tempdir "$out/$nr" "$f" > "$out/$name.tap" 2>&1
    echo "$?" > "$out/$name.tap.status"
  done
}

began=$SECONDS
i=0
while [ "$i" -lt "${JOBS:-4}" ]; do work & i=$(( i + 1 )); done
for mod in $mods; do
  log="$out/${mod#mods/}.mod"
  ( claude plugin test "$mod" > "$log" 2>&1; echo "$?" > "$log.status" ) &
done
wait

failed=0 ran=0 skipped=0
for f in $picked; do
  tap="$out/${f#tests/}.tap"
  planned="$(sed -n 's/^1\.\.\([0-9]*\).*/\1/p' "$tap" | head -n 1)"
  good="$(grep -c '^ok ' "$tap")"
  ran=$(( ran + good ))
  skipped=$(( skipped + $(grep -c '^ok .*# skip' "$tap") ))
  if ! grep -qx 0 "$tap.status" || [ "$good" != "${planned:-none}" ]; then
    failed=$(( failed + 1 ))
    echo "── $f: $good of ${planned:-?} passed"
    if grep -q '^not ok ' "$tap"; then
      awk '/^not ok /{on=1} /^ok /{on=0} on' "$tap"
    else
      tail -n 20 "$tap"
    fi
  fi
done
for mod in $mods; do
  log="$out/${mod#mods/}.mod"
  if grep -qx 0 "$log.status" && grep -q '^ *0 fail' "$log"; then
    ran=$(( ran + $(sed -n 's/^ *\([0-9]*\) pass$/\1/p' "$log") ))
  else
    failed=$(( failed + 1 ))
    echo "── $mod"
    grep -A 12 '^(fail)' "$log" || tail -n 20 "$log"
  fi
done

echo "$ran passed ($skipped of them skipped), $failed files with a failure, $(( SECONDS - began )) s"
[ "$failed" -eq 0 ]
