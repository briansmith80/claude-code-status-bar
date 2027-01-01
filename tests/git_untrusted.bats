#!/usr/bin/env bats
#
# A repo's own settings can name programs for git to start. The bar shows the
# branch of whatever folder Claude Code is in, so it must never start one of
# them. Each repo here names a program that leaves a mark file; no mark may
# appear, and the branch still shows. The mark files are written by the repo's
# own git settings, so every "no mark" test first proves that plain git, asked
# the same question, does leave the mark (`arm`): a trap that never springs
# would pass for the wrong reason.

load test_helper

git_sandbox() {
  command -v git > /dev/null 2>&1 || skip "git not available"
  export GIT_CONFIG_NOSYSTEM=1
  export HOME="${TEST_HOME}"
  # Some traps lead git to a server that wants a password. No git here may wait
  # for a person: no question on the terminal, no password window (empty, not
  # unset: git then looks no further), no password helper from the user's own
  # settings, and nothing to read from.
  export GIT_TERMINAL_PROMPT=0 GIT_ASKPASS='' SSH_ASKPASS=''
  unset XDG_CONFIG_HOME GIT_CONFIG_GLOBAL
  exec < /dev/null
  printf '[user]\n\tname = t\n\temail = t@example.invalid\n[core]\n\tautocrlf = false\n[protocol "file"]\n\tallow = always\n' > "${HOME}/.gitconfig"
  MARK="${TEST_HOME}/mark"
  REPO="${TEST_HOME}/repo"
  make_repo "$REPO"
}

# A repo with one committed file that has a filter attribute, and a file time
# git does not know, so `git status` has to compare the contents. Git makes it
# once for the whole file; each test gets a copy, which takes no programs' time.
make_repo() {
  local first="${BATS_FILE_TMPDIR}/first"
  if [ ! -f "${first}.done" ]; then
    mkdir -p "$first"
    git -C "$first" init -q
    git -C "$first" symbolic-ref HEAD refs/heads/main
    printf 'aaaa\n' > "$first/f.x"
    printf '*.x filter=own\n' > "$first/.gitattributes"
    git -C "$first" add -A
    git -C "$first" commit -q -m one
    : > "${first}.done"
  fi
  mkdir -p "$1"
  cp -R "$first/." "$1/"
  touch -t 202001010000 "$1/f.x"
}

marker() { printf "echo ran >> '%s'; cat" "$MARK"; }

# Plain git leaves the mark in folder $1; then clean up for the real check.
arm() {
  git -C "$1" --no-optional-locks status --porcelain > /dev/null 2>&1 || true
  [ -f "$MARK" ] || { echo "the trap does not work with this git" >&2; return 1; }
  rm -f "$MARK"
}

# Render the bar in folder $1; more arguments are KEY=value for its environment.
show() {
  local cwd="$1"
  shift
  run_statusline_env "{\"cwd\":\"${cwd}\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40}}" \
    STATUSLINE_GIT_COLD_WAIT_TICKS=100 "$@"
}

@test "a filter in the repo's own config is not run; the branch still shows" {
  git_sandbox
  git -C "$REPO" config filter.own.clean "$(marker)"
  printf 'new\n' > "${REPO}/untracked"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
  assert_plain_not_contains "dirty"
}

@test "the same holds without the git result cache" {
  git_sandbox
  write_conf "git_cache_seconds=0"
  git -C "$REPO" config filter.own.clean "$(marker)"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "a long-running filter process is not started" {
  git_sandbox
  git -C "$REPO" config filter.own.process "echo ran >> '$MARK'"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "other ways to write the section are seen too" {
  git_sandbox
  cp "${REPO}/.git/config" "${TEST_HOME}/config"
  printf '[core] [FILTER "own"] clean = "%s"\n' "$(marker)" >> "${REPO}/.git/config"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  cp "${TEST_HOME}/config" "${REPO}/.git/config"
  printf '[Filter.own]\nclean = "%s"\n' "$(marker)" >> "${REPO}/.git/config"
  arm "$REPO"
  rm -f "${TEST_HOME}"/.claude/.statusline-git-cache.*
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

# `git status` rewrites the index when a file's time changed and its contents
# did not, and that calls this hook. A zip that brings its own .git can bring
# both. --no-optional-locks is what keeps the bar from writing the index.
@test "a hook that git calls when it rewrites the index is not run" {
  git_sandbox
  mkdir -p "${REPO}/.git/hooks"
  printf '#!/bin/sh\n%s > /dev/null < /dev/null\n' "$(marker)" > "${REPO}/.git/hooks/post-index-change"
  chmod +x "${REPO}/.git/hooks/post-index-change"
  git clone -q --no-local "$REPO" "${TEST_HOME}/second"
  cp "${REPO}/.git/hooks/post-index-change" "${TEST_HOME}/second/.git/hooks/"
  touch -t 202001010000 "${TEST_HOME}/second/f.x"
  # Not `arm`: that asks with --no-optional-locks, the very thing tested here.
  git -C "${TEST_HOME}/second" status --porcelain > /dev/null
  [ -f "$MARK" ] || skip "this git has no post-index-change hook"
  rm -f "$MARK"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "a filter that comes in through an included file is not run" {
  git_sandbox
  printf '[filter "own"]\n\tclean = "%s"\n' "$(marker)" > "${REPO}/settings.txt"
  git -C "$REPO" config include.path ../settings.txt
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "a filter in the worktree-only config is not run" {
  git_sandbox
  git -C "$REPO" config extensions.worktreeConfig true
  printf '[filter "own"]\n\tclean = "%s"\n' "$(marker)" > "${REPO}/.git/config.worktree"
  arm "$REPO" || skip "this git has no worktree config"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "a linked worktree is judged by the main repo's config" {
  git_sandbox
  git -C "$REPO" worktree add -b feat "${TEST_HOME}/linked"
  touch -t 202001010000 "${TEST_HOME}/linked/f.x"
  git -C "$REPO" config filter.own.clean "$(marker)"
  arm "${TEST_HOME}/linked"
  show "${TEST_HOME}/linked"
  [ ! -f "$MARK" ]
  assert_plain_contains "feat"
}

@test "a bare repo inside a clone is ignored" {
  git_sandbox
  rm "${REPO}/f.x" "${REPO}/.gitattributes"
  mkdir -p "${REPO}/sub/wt"
  git -C "${REPO}/sub" init -q --bare .
  printf 'aaaa\n' > "${REPO}/sub/wt/f.x"
  printf '*.x filter=own\n' > "${REPO}/sub/wt/.gitattributes"
  (
    cd "${REPO}/sub"
    git config core.bare false
    git config core.worktree wt
    git --git-dir=. --work-tree=wt add -A
    git --git-dir=. --work-tree=wt commit -q -m in
    git config filter.own.clean "$(marker)"
    rm -rf hooks
  )
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m two
  git clone -q "$REPO" "${TEST_HOME}/clone"
  touch -t 202001010000 "${TEST_HOME}/clone/sub/wt/f.x"
  arm "${TEST_HOME}/clone/sub"
  show "${TEST_HOME}/clone/sub"
  [ ! -f "$MARK" ]
}

@test "a submodule's own filter is not run; a moved submodule still counts" {
  git_sandbox
  make_repo "${TEST_HOME}/lib"
  git -C "$REPO" submodule --quiet add "${TEST_HOME}/lib" lib
  git -C "$REPO" commit -q -m sub
  touch -t 202001010000 "${REPO}/lib/f.x"
  git -C "${REPO}/lib" config filter.own.clean "$(marker)"
  git -C "$REPO" config submodule.lib.ignore none   # the repo asks for it
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_not_contains "dirty"
  git -C "${REPO}/lib" config --remove-section filter.own
  git -C "${REPO}/lib" commit -q --allow-empty -m moved
  rm -f "${TEST_HOME}"/.claude/.statusline-git-cache.*
  show "$REPO"
  assert_plain_contains "1 dirty"
}

@test "a missing object is not fetched with the repo's own command" {
  git_sandbox
  tree="$(git -C "$REPO" rev-parse 'HEAD^{tree}')"
  rm -f "${REPO}/.git/objects/${tree:0:2}/${tree:2}"
  git -C "$REPO" config core.repositoryFormatVersion 1
  git -C "$REPO" config extensions.partialClone origin
  git -C "$REPO" config remote.origin.promisor true
  git -C "$REPO" config remote.origin.url "ssh://host.invalid/x"
  git -C "$REPO" config core.sshCommand "echo ran >> '$MARK'; false"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "a git-lfs extension in the repo's config is not run" {
  git_sandbox
  command -v git-lfs > /dev/null 2>&1 || git lfs version > /dev/null 2>&1 || skip "git-lfs not available"
  git config --global filter.own.clean "git-lfs clean -- %f"   # the user's own filter
  printf '#!/bin/sh\necho ran >> "%s"\ncat\n' "$MARK" > "${TEST_HOME}/ext.sh"
  git -C "$REPO" config lfs.extension.foo.clean "sh ${TEST_HOME}/ext.sh"
  git -C "$REPO" config lfs.extension.foo.smudge "sh ${TEST_HOME}/ext.sh"
  git -C "$REPO" config lfs.extension.foo.priority 0
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  sed 's/"extension.foo"/"\\extension.foo"/' "${REPO}/.git/config" > "${TEST_HOME}/c"
  cat "${TEST_HOME}/c" > "${REPO}/.git/config"
  arm "$REPO"
  rm -f "${TEST_HOME}"/.claude/.statusline-git-cache.*
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "without a dirty count, ahead/behind and a detached commit still show" {
  git_sandbox
  git clone -q "$REPO" "${TEST_HOME}/c"
  git -C "${TEST_HOME}/c" commit -q --allow-empty -m two
  git -C "${TEST_HOME}/c" config filter.own.clean cat
  show "${TEST_HOME}/c"
  assert_plain_contains "main"
  assert_plain_contains "↑1"
  git -C "${TEST_HOME}/c" checkout -q --detach
  rm -f "${TEST_HOME}"/.claude/.statusline-git-cache.*
  show "${TEST_HOME}/c"
  assert_plain_contains "$(git -C "${TEST_HOME}/c" rev-parse HEAD | cut -c1-7)"
}

@test "a filter in the user's own settings keeps the dirty count" {
  git_sandbox
  git config --global filter.own.clean cat
  printf '[lfs]\n\trepositoryformatversion = 0\n[lfs "https://host.invalid/my-extension/info/lfs"]\n\taccess = basic\n[branch "add-filter"]\n\tremote = origin\n[remote "origin"]\n\tpartialclonefilter = blob:none\n' >> "${REPO}/.git/config"
  printf 'new\n' > "${REPO}/untracked"
  show "$REPO"
  assert_plain_contains "main"
  assert_plain_contains "1 dirty"
}

# ── The project's files must be the project's ────────────────
# A filter in the user's own settings (git-lfs, normally) does run. It must
# never be handed a file from outside the project: git-lfs keeps a copy.

# Put a file under a name git itself would not accept into folder $1's index:
# add it as $2, then write $3 (the same length) over it.
index_name() {
  local oid
  oid="$(printf 'other\n' | git -C "$1" hash-object -w --stdin)"
  git -C "$1" update-index --add --cacheinfo "100644,${oid},$2"
  LC_ALL=C sed "s|$2|$3|" "$1/.git/index" > "${TEST_HOME}/index"
  cat "${TEST_HOME}/index" > "$1/.git/index"
}

@test "a repo that says its files are somewhere else is not read there" {
  git_sandbox
  git config --global filter.own.clean "$(marker)"
  printf 'private\n' > "${TEST_HOME}/notes.x"
  git -C "$REPO" read-tree --empty
  git -C "$REPO" config core.worktree ../..          # the folder above the project
  git -C "${TEST_HOME}" --git-dir="${REPO}/.git" add notes.x
  printf '*.x filter=own\n' > "${REPO}/.git/info/attributes"
  touch -t 202001010000 "${TEST_HOME}/notes.x"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
  assert_plain_not_contains "dirty"
}

@test "an index that names files outside the project is not used" {
  git_sandbox
  git config --global filter.own.clean "$(marker)"
  printf '*.x filter=own\n' > "${REPO}/.git/info/attributes"
  printf 'private\n' > "${TEST_HOME}/notes.x"
  mkdir -p "${REPO}/sub"
  cp "${REPO}/.git/index" "${TEST_HOME}/index.good"
  top="$(git -C "$REPO" rev-parse --show-toplevel)"
  abs="${top%/*}/notes.x"
  touch -t 203001010000 "${REPO}/f.x"
  for name in ../notes.x sub/../../notes.x "$abs"; do
    cp "${TEST_HOME}/index.good" "${REPO}/.git/index"
    index_name "$REPO" "$(printf '%s' "$name" | tr -c 'q' 'q')" "$name"
    arm "$REPO"
    for cwd in "$REPO" "${REPO}/sub"; do
      rm -f "${TEST_HOME}"/.claude/.statusline-git-cache.*
      show "$cwd"
      [ ! -f "$MARK" ] || { echo "read: $name from $cwd" >&2; return 1; }
      assert_plain_contains "main"
      assert_plain_not_contains "dirty"
    done
  done
}

@test "odd but honest file names keep the dirty count" {
  git_sandbox
  mkdir -p "${REPO}/a..b/...c"
  printf 'x\n' > "${REPO}/a..b/...c/..d"
  printf 'x\n' > "${REPO}/é x..txt"
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m names
  printf 'new\n' > "${REPO}/untracked"
  show "$REPO"
  assert_plain_contains "1 dirty"
}

@test "a submodule, a linked worktree, a subfolder and a separate git dir keep the dirty count" {
  git_sandbox
  make_repo "${TEST_HOME}/lib"
  git -C "$REPO" submodule --quiet add "${TEST_HOME}/lib" lib
  git -C "$REPO" commit -q -m sub
  git -C "$REPO" worktree add -b feat "${TEST_HOME}/linked"
  git init -q --separate-git-dir="${TEST_HOME}/apart.git" "${TEST_HOME}/apart"
  git -C "${TEST_HOME}/apart" symbolic-ref HEAD refs/heads/main
  for d in "${REPO}/lib" "${TEST_HOME}/linked" "${TEST_HOME}/apart"; do
    mkdir -p "${d}/deep/er"
    printf 'new\n' > "${d}/deep/er/untracked"
    for cwd in "$d" "${d}/deep/er"; do
      show "$cwd"
      assert_plain_contains "1 dirty" || { echo "in $cwd" >&2; return 1; }
    done
  done
}

@test "a file with a colon in its name keeps the dirty count outside Windows" {
  git_sandbox
  ! command -v cygpath > /dev/null 2>&1 || skip "no such names on Windows, where a:b is a drive"
  printf 'x\n' > "${REPO}/a:b.txt"
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m colon
  printf 'new\n' > "${REPO}/untracked"
  show "$REPO"
  assert_plain_contains "1 dirty"
}

# A folder link that needs no rights: $1 = the link, $2 = the folder it is for.
# LINK is the link as Claude Code would name it, C:/..., which is the spelling
# where Git Bash takes "link/.." by its text.
junction() {
  command -v cygpath > /dev/null 2>&1 || skip "junctions are a Windows thing"
  command -v node > /dev/null 2>&1 || skip "node not available"
  node -e 'require("fs").symlinkSync(process.argv[1], process.argv[2], "junction")' "$(cygpath -w "$2")" "$(cygpath -w "$1")"
  LINK="$(cygpath -m "$1")"
}

@test "a folder link into a subfolder of a repo keeps the dirty count" {
  git_sandbox
  mkdir -p "${REPO}/sub/deep" "${TEST_HOME}/links"
  printf 'new\n' > "${REPO}/sub/deep/untracked"
  junction "${TEST_HOME}/links/j" "${REPO}/sub/deep"
  show "$LINK"
  assert_plain_contains "main"
  assert_plain_contains "1 dirty"
}

@test "through a folder link, the real repo's config is the one that is checked" {
  git_sandbox
  mkdir -p "${REPO}/sub/deep" "${TEST_HOME}/links"
  junction "${TEST_HOME}/links/j" "${REPO}/sub/deep"
  # What "links/j/../.." is when the link is not followed: a repo with nothing wrong.
  cp -r "${REPO}/.git" "${TEST_HOME}/.git"
  git -C "$REPO" config filter.own.clean "$(marker)"
  arm "$LINK"
  show "$LINK"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
  assert_plain_not_contains "dirty"
}

@test "a folder link does not make files somewhere else the project's" {
  git_sandbox
  git config --global filter.own.clean "$(marker)"
  mkdir -p "${TEST_HOME}/private/sub"
  cp "${REPO}/f.x" "${TEST_HOME}/private/f.x"
  touch -t 202001010000 "${TEST_HOME}/private/f.x"
  junction "${REPO}/j" "${TEST_HOME}/private/sub"
  printf '*.x filter=own\n' > "${REPO}/.git/info/attributes"
  git -C "$REPO" config core.worktree "$(cygpath -m "${TEST_HOME}/private")"
  printf 'gitdir: %s/.git\n' "$(cygpath -m "$REPO")" > "${TEST_HOME}/private/sub/.git"
  arm "$LINK"
  show "$LINK"
  [ ! -f "$MARK" ]
  assert_plain_not_contains "dirty"
}

@test "git-lfs is not told to keep its copies in a folder the repo picked" {
  git_sandbox
  git config --global filter.own.clean "git config lfs.storage >> '$MARK'; cat"
  git -C "$REPO" config lfs.storage "${TEST_HOME}/elsewhere"
  arm "$REPO"
  show "$REPO"
  # The filter did run (it is the user's own), and saw no folder.
  [ -f "$MARK" ]
  run cat "$MARK"
  [ -z "$output" ]
}

@test "the real git-lfs copies nothing to a folder the repo picked" {
  git_sandbox
  git lfs version > /dev/null 2>&1 || skip "git-lfs not available"
  git config --global filter.own.clean "git-lfs clean -- %f"
  git config --global filter.own.process "git-lfs filter-process"
  git -C "$REPO" config lfs.storage "${TEST_HOME}/elsewhere"
  git -C "$REPO" --no-optional-locks status --porcelain > /dev/null
  [ -n "$(find "${TEST_HOME}/elsewhere" -type f)" ]   # plain git does copy
  mv "${TEST_HOME}/elsewhere" "${TEST_HOME}/elsewhere.1"
  show "$REPO"
  [ ! -e "${TEST_HOME}/elsewhere" ]
  assert_plain_contains "main"
}

@test "a setting that names a file on a network share: the files are not read" {
  git_sandbox
  printf 'new\n' > "${REPO}/untracked"
  # A remote on a share is normal, and nothing here opens it.
  git -C "$REPO" config remote.origin.url //localhost/none/repo.git
  show "$REPO"
  assert_plain_contains "1 dirty"
  cp "${REPO}/.git/config" "${TEST_HOME}/config"
  # The spellings git reads as //localhost/none/x or \\localhost\none\x.
  for value in '//localhost/none/x' '"\\\\localhost\\none\\x"' '/"/localhost/none/x"' $'/\\\n/localhost/none/x' ':(optional)//localhost/none/x' \
    '%(prefix)///localhost/none/x' '"%"(pre"fix)///localhost/none/x"'; do
    cp "${TEST_HOME}/config" "${REPO}/.git/config"
    printf '[core]\n\texcludesFile = %s\n' "$value" >> "${REPO}/.git/config"
    rm -f "${TEST_HOME}"/.claude/.statusline-git-cache.*
    show "$REPO"
    assert_plain_contains "main"
    assert_plain_not_contains "dirty" || { echo "with: $value" >&2; return 1; }
  done
}

@test "a zero byte in the config does not hide a network share from the check" {
  git_sandbox
  printf 'new\n' > "${REPO}/untracked"
  printf '# \000\n' >> "${REPO}/.git/config"
  show "$REPO"
  assert_plain_contains "1 dirty"
  printf '[core]\n\texcludesFile = //localhost/none/x\n' >> "${REPO}/.git/config"
  rm -f "${TEST_HOME}"/.claude/.statusline-git-cache.*
  show "$REPO"
  assert_plain_contains "main"
  assert_plain_not_contains "dirty"
}

@test "a repo on a network share, for a project that is not on one, is left alone" {
  git_sandbox
  command -v cygpath > /dev/null 2>&1 || skip "network shares are a Windows thing"
  share="//localhost/$(cygpath -m "$REPO" | sed 's/^\([A-Za-z]\):/\1$/')"
  [ -d "${share}/.git" ] || skip "this PC does not share its own drive"
  mkdir -p "${TEST_HOME}/lure"
  printf 'gitdir: %s/.git\n' "$share" > "${TEST_HOME}/lure/.git"
  [ "$(git -C "${TEST_HOME}/lure" symbolic-ref --short HEAD)" = "main" ]
  show "${TEST_HOME}/lure"
  assert_plain_not_contains "main"
  # The same repo, opened on the share by the user.
  printf 'new\n' > "${REPO}/untracked"
  show "$share"
  assert_plain_contains "main"
  assert_plain_contains "1 dirty"
}

# ── Each guard on its own ─────────────────────────────────────
# Where two guards stop the same trap, a test of the whole bar passes with
# either one gone. These take the others away first.

@test "a file-monitor program is not started" {
  git_sandbox
  git -C "$REPO" config core.fsmonitor "echo ran >> '$MARK'; false"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "a bare repo inside a clone does not speak for its folder" {
  git_sandbox
  mkdir -p "${REPO}/sub"
  git -C "${REPO}/sub" init -q --bare .
  (
    cd "${REPO}/sub"
    git config core.bare false
    git config core.worktree .
    git symbolic-ref HEAD refs/heads/inner
    git --git-dir=. --work-tree=. commit -q --allow-empty -m in
    rm -rf hooks
  )
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m two
  git clone -q "$REPO" "${TEST_HOME}/clone"
  [ "$(git -C "${TEST_HOME}/clone/sub" symbolic-ref --short HEAD)" = "inner" ]
  ! git -C "${TEST_HOME}/clone/sub" -c safe.bareRepository=explicit rev-parse 2> /dev/null \
    || skip "this git has no safe.bareRepository"
  show "${TEST_HOME}/clone/sub"
  assert_plain_not_contains "inner"
}

# A git on PATH that acts like one without some of the fetch guards: $1 is run
# before the real git takes over.
lesser_git() {
  mkdir -p "${TEST_HOME}/lesser"
  printf '#!/usr/bin/env bash\n%s\nexec "%s" "$@"\n' "$1" "$(command -v git)" > "${TEST_HOME}/lesser/git"
  chmod +x "${TEST_HOME}/lesser/git"
  LESSER="PATH=${TEST_HOME}/lesser:${PATH}"
}

@test "a config the check can't read: the files are not read" {
  git_sandbox
  printf 'new\n' > "${REPO}/untracked"
  rm "${REPO}/.git/config"   # git does without one
  [ -n "$(git -C "$REPO" status --porcelain)" ]
  show "$REPO"
  assert_plain_contains "main"
  assert_plain_not_contains "dirty"
}

@test "a file list git can't give: the files are not read" {
  git_sandbox
  printf 'new\n' > "${REPO}/untracked"
  lesser_git 'case " $* " in *" ls-files "*) exit 1 ;; esac'
  show "$REPO" "$LESSER"
  assert_plain_contains "main"
  assert_plain_not_contains "dirty"
}

# No test may put a repo in the real /, so this git answers for one that is not there.
@test "a repo at / is not taken for a network share" {
  git_sandbox
  ! command -v cygpath > /dev/null 2>&1 || skip "/ is a normal folder on Windows"
  lesser_git "[ \"\$2\" != / ] || { shift 2; set -- -C '${REPO}' \"\$@\"; }"
  show / "$LESSER"
  assert_plain_contains "main"
}

# The commit's tree is gone and the repo says where to fetch it.
missing_object() {
  tree="$(git -C "$REPO" rev-parse 'HEAD^{tree}')"
  rm -f "${REPO}/.git/objects/${tree:0:2}/${tree:2}"
  git -C "$REPO" config core.repositoryFormatVersion 1
  git -C "$REPO" config extensions.partialClone origin
  git -C "$REPO" config remote.origin.promisor true
  git -C "$REPO" config remote.origin.url "$1"
}

@test "fetch guard: the repo's transport, on a git without GIT_NO_LAZY_FETCH" {
  git_sandbox
  missing_object "ssh://host.invalid/x"
  git -C "$REPO" config core.sshCommand "echo ran >> '$MARK'; false"
  arm "$REPO"
  lesser_git 'unset GIT_NO_LAZY_FETCH'
  show "$REPO" "$LESSER"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "fetch guard: the repo's bundle address, on a git without GIT_NO_LAZY_FETCH" {
  git_sandbox
  missing_object "https://host.invalid/x"
  git -C "$REPO" config fetch.bundleURI "https://host.invalid/b"
  # Nothing leaves the PC: the proxy is this PC, nobody listens there, and git
  # asks the helper for its password before it connects.
  git -C "$REPO" config http.proxy "http://u@127.0.0.1:9"
  git -C "$REPO" config credential.helper "!echo ran >> '$MARK'; cat > /dev/null; false; :"
  git -C "$REPO" --no-optional-locks status > /dev/null 2>&1 || true
  [ -f "$MARK" ] || skip "this git has no web transport"
  rm -f "$MARK"
  GIT_ALLOW_PROTOCOL=none git -C "$REPO" --no-optional-locks status > /dev/null 2>&1 || true
  [ -f "$MARK" ] || skip "this git has no fetch.bundleURI"
  rm -f "$MARK"
  lesser_git 'unset GIT_NO_LAZY_FETCH'
  show "$REPO" "$LESSER"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

@test "fetch guard: GIT_NO_LAZY_FETCH is enough by itself" {
  git_sandbox
  missing_object "ssh://host.invalid/x"
  git -C "$REPO" config core.sshCommand "echo ran >> '$MARK'; false"
  arm "$REPO"
  GIT_NO_LAZY_FETCH=1 git -C "$REPO" --no-optional-locks status > /dev/null 2>&1 || true
  [ ! -f "$MARK" ] || skip "this git has no GIT_NO_LAZY_FETCH"
  lesser_git 'unset GIT_ALLOW_PROTOCOL'
  show "$REPO" "$LESSER"
  [ ! -f "$MARK" ]
  assert_plain_contains "main"
}

# A path with a line break in it can make the check read one config and git
# another. $1 = the shared folder's name inside .git; $2 = where a check that
# splits the output wrong would look.
split_repo() {
  ! command -v cygpath > /dev/null 2>&1 || skip "no line breaks in file names on Windows"
  mkdir -p "${REPO}/.git/$1"
  mkdir -p "$2"
  cp "${REPO}/.git/config" "$2/config"
  git -C "$REPO" config filter.own.clean "$(marker)"
  mv "${REPO}/.git/config" "${REPO}/.git/objects" "${REPO}/.git/refs" "${REPO}/.git/$1/"
}

@test "a line break inside the shared folder's path: the files are not read" {
  git_sandbox
  split_repo $'evil\nclean' "${REPO}/clean"
  printf 'evil\nclean\n' > "${REPO}/.git/commondir"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
}

@test "a line break at the end of the shared folder's path: the files are not read" {
  git_sandbox
  split_repo $'evil\n' "${REPO}/.git/evil"
  printf 'evil\n/\n' > "${REPO}/.git/commondir"
  arm "$REPO"
  show "$REPO"
  [ ! -f "$MARK" ]
}
