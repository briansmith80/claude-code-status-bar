// The one message for a limit that is nearly used up: when it is time, and
// what it says. Every session knows the limits, so they agree on who tells it.

import type { Limit } from '../types'
import { momentOf, TITLES } from './card'
import { isSameWindow } from './known'
import { forecast, WINDOW_SECS } from './pacing'
import { HIGH } from './reading'

/** Per limit, the reset of the window it was last told for. */
export type Told = { [kind in Limit['kind']]?: number }

/** What was written down, if it is what it should be. */
export function toldFrom(kept: unknown): Told {
  const { five_hour, seven_day } = (typeof kept === 'object' && kept !== null ? kept : {}) as Record<string, unknown>
  return { ...(Number.isFinite(five_hour) && { five_hour: five_hour as number }), ...(Number.isFinite(seven_day) && { seven_day: seven_day as number }) }
}

export const without = (told: Told, kind: Limit['kind']): Told => ({ ...told, [kind]: undefined })
export const isTold = (told: Told, { kind, resetAt }: Limit): boolean => isSameWindow(told[kind], resetAt)
export const isClose = ({ used, resetAt }: Limit, now: number): boolean => used >= HIGH && resetAt > now

export function warningOf({ kind, used, resetAt }: Limit, now: number): string {
  const resets = `It resets ${momentOf(resetAt, now)}.`
  if (used >= 100) return `${TITLES[kind]} used up. ${resets}`
  const runsOut = forecast(Math.floor(resetAt / 1000), WINDOW_SECS[kind], Math.floor(used), Math.floor(now / 1000))
  return `${TITLES[kind]} at ${Math.floor(used)}%. ${runsOut === null ? 'It should last until it resets' : `At this speed it runs out in ${runsOut}`}. ${resets}`
}
