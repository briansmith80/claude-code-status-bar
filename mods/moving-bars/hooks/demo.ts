// `/bars demo`: 24 made-up seconds that go through everything the bars can do.

import type { Gauge } from '../types'
import { WINDOW_SECS } from './pacing'
import { HIGH } from './reading'

export const DEMO_MS = 24_000
const WINDOW = 200_000
const COMPACT_AT = 167_000
type Step = { from: number; tokens: number; used: number; week: number; isWorking: boolean }
const STEPS: readonly Step[] = [
  { from: 0, tokens: 38_000, used: 18, week: 31, isWorking: false },
  { from: 3500, tokens: 84_000, used: 34, week: 32, isWorking: true },
  // Close to where Claude Code compacts, and then it does.
  { from: 7000, tokens: 152_000, used: 47, week: 33, isWorking: true },
  { from: 12_000, tokens: 26_000, used: 63, week: 34, isWorking: true },
  { from: 17_000, tokens: 61_000, used: 94, week: 36, isWorking: true },
  { from: 21_500, tokens: 61_000, used: 94, week: 36, isWorking: false },
]

/** By then the demo's 5-hour limit is nearly used up. */
export const DEMO_CLOSE_MS = STEPS.find(({ used }) => used >= HIGH)!.from + 1000

/** What the demo shows so long after its start, or nothing once it is over. */
export function demoAt(ms: number, now: number): { gauges: Gauge[]; isWorking: boolean } | null {
  if (!(ms >= 0 && ms < DEMO_MS)) return null
  const { tokens, used, week, isWorking } = [...STEPS].reverse().find(({ from }) => ms >= from)!
  return {
    isWorking,
    gauges: [
      { kind: 'context', tokens, window: WINDOW, compactAt: COMPACT_AT },
      { kind: 'five_hour', used, resetAt: now + 550 * WINDOW_SECS.five_hour, at: now },
      { kind: 'seven_day', used: week, resetAt: now + 400 * WINDOW_SECS.seven_day, at: now },
    ],
  }
}
