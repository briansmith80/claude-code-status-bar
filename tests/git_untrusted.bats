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
  git config --global user.name t
  git config --global user.email t@example.invalid
  git config --global core.autocrlf false
  git config --global protocol.file.allow always
  MARK="${TEST_HOME}/mark"
  REPO="${TEST_HOME}/repo"
  make_repo "$REPO"
}

# A repo with one committed file that has a filter attribute, and a file time
# git does not know, so `git status` has to compare the contents.
make_repo() {
  mkdir -p "$1"
  git -C "$1" init -q
  git -C "$1" symbolic-ref HEAD refs/heads/main
  printf 'aaaa\n' > "$1/f.x"
  printf '*.x filter=own\n' > "$1/.gitattributes"
  git -C "$1" add -A
  git -C "$1" commit -q -m one
  touch -t 202001010000 "$1/f.x"
}

marker() { printf "echo ran >> '%s'; cat" "$MARK"; }

# Plain git leaves the mark in folder $1; then clean up for the real check.
arm() {
  git -C "$1" --no-optional-locks status --porcelain > /dev/null 2>&1 || true
  [ -f "$MARK" ] || { echo "the trap does not work with this git" >&2; return 1; }
  rm -f "$MARK"
}

show() {
  run_statusline_env "{\"cwd\":\"$1\",\"model\":{\"display_name\":\"Opus\"},\"context_window\":{\"used_percentage\":40}}" \
    STATUSLINE_GIT_COLD_WAIT_TICKS=100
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
