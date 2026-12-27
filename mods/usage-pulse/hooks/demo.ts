// `/pulse demo`: 24 made-up seconds that go through everything the bar can do.

import type { Limit } from '../types'
import { WINDOW_SECS } from './pacing'

export const DEMO_MS = 24_000
type Step = { from: number; used: number; week: number; isWorking: boolean }
const STEPS: readonly Step[] = [
  { from: 0, used: 18, week: 31, isWorking: false },
  { from: 4000, used: 34, week: 32, isWorking: true },
  { from: 9000, used: 63, week: 34, isWorking: true },
  { from: 16_000, used: 94, week: 36, isWorking: true },
  { from: 21_000, used: 94, week: 36, isWorking: false },
]

/** What the demo shows so long after its start, or nothing once it is over. */
export function demoAt(ms: number, now: number): { limits: Limit[]; isWorking: boolean } | null {
  if (!(ms >= 0 && ms < DEMO_MS)) return null
  const step = [...STEPS].reverse().find(({ from }) => ms >= from)!
  return {
    isWorking: step.isWorking,
    limits: [
      { kind: 'five_hour', used: step.used, resetAt: now + 550 * WINDOW_SECS.five_hour, at: now },
      { kind: 'seven_day', used: step.week, resetAt: now + 400 * WINDOW_SECS.seven_day, at: now },
    ],
  }
}
