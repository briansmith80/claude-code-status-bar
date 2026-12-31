#!/usr/bin/env bats
load test_helper

@test "complete TAP with a nonzero exit fails the run" {
  printf 'echo 1..1; echo ok 1; exit 3\n' > "$TEST_HOME/bats"
  run env BATS="$TEST_HOME/bats" bash "$REPO_ROOT/scripts/test.sh" basic
  [ "$status" = 1 ]
  [[ "$output" == *"1 of 1"* ]]
}

@test "zero failures from a mod still requires a clean exit" {
  mkdir "$TEST_HOME/scripts" "$TEST_HOME/tests"
  sed 's/^SLOW=.*/SLOW=""/' "$REPO_ROOT/scripts/test.sh" > "$TEST_HOME/scripts/test.sh"
  touch "$TEST_HOME/tests/one.bats"
  printf 'echo 1..1; echo ok 1\n' > "$TEST_HOME/bats"
  printf '#!/bin/bash\necho "0 fail"\nexit 3\n' > "$TEST_HOME/claude"
  chmod +x "$TEST_HOME/claude"
  run env PATH="$TEST_HOME:$PATH" BATS="$TEST_HOME/bats" bash "$TEST_HOME/scripts/test.sh"
  [ "$status" = 1 ]
  [[ "$output" == *"2 files with a failure"* ]]
}
