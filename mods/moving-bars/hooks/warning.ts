// The one message for a limit that is nearly used up: when it is time, and
// what it says. Every session knows the limits, so they agree on who tells it.

import type { Limit, ModelLimit } from '../types'
import { momentOf, titleOf } from './card'
import { isSameWindow } from './known'
import { forecast, hasJustBegun, WINDOW_SECS } from './pacing'
import { HIGH } from './reading'

/** Per limit, the reset of the window it was last told for. */
type Any = Limit | ModelLimit
export type Told = { [kind in Any['kind']]?: number }

/** What was written down, if it is what it should be. */
export function toldFrom(kept: unknown): Told {
  const all = (typeof kept === 'object' && kept !== null ? kept : {}) as Record<string, unknown>
  return Object.fromEntries((['five_hour', 'seven_day', 'model_week'] as const).flatMap(kind => (Number.isFinite(all[kind]) ? [[kind, all[kind]]] : []))) as Told
}

export const without = (told: Told, kind: Any['kind']): Told => ({ ...told, [kind]: undefined })
export const isTold = (told: Told, { kind, resetAt }: Any): boolean => isSameWindow(told[kind], resetAt)
export const isClose = ({ used, resetAt }: Any, now: number): boolean => used >= HIGH && resetAt > now

export function warningOf(limit: Any, now: number): string {
  const { kind, used, resetAt } = limit
  const resets = `It resets ${momentOf(resetAt, now)}.`
  if (used >= 100) return `${titleOf(limit)} used up. ${resets}`
  const [reset, secs] = [Math.floor(resetAt / 1000), Math.floor(now / 1000)]
  const runsOut = forecast(reset, WINDOW_SECS[kind], Math.floor(used), secs)
  const speed = runsOut !== null ? ` At this speed it runs out in ${runsOut}.` : hasJustBegun(reset, WINDOW_SECS[kind], secs) ? '' : ' It should last until it resets.'
  return `${titleOf(limit)} at ${Math.floor(used)}%.${speed} ${resets}`
}
