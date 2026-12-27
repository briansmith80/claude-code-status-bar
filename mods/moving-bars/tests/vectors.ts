// Shared pacing vectors, run against the TypeScript maths here (bars.test.tsx)
// and against the bash functions in statusline-command.sh (tests/moving_bars.bats
// at the repo root parses this file, one case per line). Keep one case per
// line in exactly this shape.
//
// [resetOffsetSecs, windowSecs, usedPct, expectedPace, expectedForecast]
export const VECTORS: [number, number, number, number, string | null][] = [
  [7200, 18000, 80, 60, '45m'],
  [518400, 604800, 8, 14, null],
  [60, 18000, 50, 100, null],
  [17900, 18000, 10, 1, null],
  [3600, 18000, 100, 80, 'now'],
  [-10, 18000, 50, 100, null],
  [86400, 604800, 95, 86, '7h34m'],
  [90000, 604800, 70, 85, null],
  [200000, 604800, 70, 67, '2d0h'],
  [7200, 18000, 0, 60, null],
]

// [window, tokens, what the status bar writes after the percent, whether it warns]
// The compact point is where the status bar puts it: 33000 before the window's end.
export const CONTEXTS: [number, number, string, boolean][] = [
  [200000, 146999, 'of 200k', false],
  [200000, 147000, 'of 200k', true],
  [1000000, 400000, 'of 1M', false],
  [1000000, 950000, 'of 1M', true],
  [1500000, 90000, 'of 1.5M', false],
]
