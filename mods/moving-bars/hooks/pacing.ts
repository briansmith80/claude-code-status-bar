// Pacing maths. Mirrors calc_pacing_target / calc_forecast / format_reset_label
// in statusline-command.sh (integer maths, same floors), so this bar and the
// status bar never disagree. tests/vectors.ts holds the shared cases;
// tests/moving_bars.bats in the repo runs them through the bash functions.

import type { Limit, ModelLimit } from '../types'

export const WINDOW_SECS: Record<(Limit | ModelLimit)['kind'], number> = { five_hour: 5 * 3600, seven_day: 7 * 86400, model_week: 7 * 86400 }

/** Percent of the window gone by, rounded: where an even spend would be. */
export function pacingTarget(resetEpoch: number, windowSecs: number, now: number): number {
  const elapsed = Math.max(0, Math.min(windowSecs, now - (resetEpoch - windowSecs)))
  return Math.floor((elapsed * 100 + Math.floor(windowSecs / 2)) / windowSecs)
}

/** The first two minutes say nothing about the speed. */
export const hasJustBegun = (resetEpoch: number, windowSecs: number, now: number): boolean => now - (resetEpoch - windowSecs) < 120

/** Time to 100% at this rate, only when that comes before the reset. */
export function forecast(resetEpoch: number, windowSecs: number, usedPct: number, now: number): string | null {
  if (!Number.isInteger(usedPct) || usedPct <= 0) return null
  const toReset = resetEpoch - now
  if (toReset <= 0) return null
  const elapsed = Math.min(windowSecs, now - (resetEpoch - windowSecs))
  if (elapsed < 120) return null
  if (usedPct >= 100) return 'now'
  const secs = Math.floor(((100 - usedPct) * elapsed) / usedPct)
  return secs < toReset ? duration(secs) : null
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
/** When it resets, to the nearest hour: `2pm`, or `fri,3am` for a week. As `usage_label=clock` has it. */
export function clockOf(resetEpoch: number, windowSecs: number): string {
  const then = new Date(Math.floor((resetEpoch + 1800) / 3600) * 3600e3)
  const hours = then.getHours()
  const time = `${hours % 12 || 12}${hours < 12 ? 'am' : 'pm'}`
  return windowSecs > 86400 ? `${DAYS[then.getDay()]},${time}` : time
}

export function duration(secs: number): string {
  if (secs <= 0) return 'now'
  const d = Math.floor(secs / 86400)
  const h = Math.floor((secs % 86400) / 3600)
  const m = Math.floor((secs % 3600) / 60)
  if (d > 0) return `${d}d${h}h`
  if (h > 0) return `${h}h${m}m`
  return m > 0 ? `${m}m` : '<1m'
}
