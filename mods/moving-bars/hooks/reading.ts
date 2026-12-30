// What one bar has to say: how full it is, where its upright line stands and
// the words after it. The terminal, the desktop app and VS Code all ask here.

import type { Gauge } from '../types'
import { clockOf, duration, forecast, pacingTarget, WINDOW_SECS } from './pacing'
import { USUAL } from './theme'
import type { Says } from './theme'

export type Reading = {
  name: string
  /** In percent, or null while nobody knows. */
  used: number | null
  percent: string
  /** Where the upright line stands, in percent: an even spend, or for the context the point where Claude Code compacts. */
  marker: number | null
  /** Empty where another bar says the same. */
  note: string
  /** `note` is a warning. */
  isOver: boolean
  /** So close to the end that the whole bar warns. */
  isHigh: boolean
}

const NAMES: Record<Exclude<Gauge['kind'], 'model_week'>, string> = { context: 'ctx', five_hour: '5h', seven_day: 'wk' }
/** The status bar warns this many tokens before the compact point too, as Claude Code does. */
export const NEAR = 20_000
/** Without a compact point, in percent. */
const FULL = 80
export const HIGH = 90

const within = (n: number): number => Math.max(0, Math.min(100, n))
/** 200000 is `200k`, 1500000 is `1.5M`, as the status bar writes them. */
export function size(tokens: number): string {
  if (tokens < 1e6) return `${Math.floor(tokens / 1000)}k`
  const tenths = Math.floor((tokens % 1e6) / 1e5)
  return `${Math.floor(tokens / 1e6)}${tenths > 0 ? `.${tenths}` : ''}M`
}

export function readingOf(gauge: Gauge, now: number, says: Says = USUAL): Reading {
  if (gauge.kind === 'context') {
    const { tokens, window, compactAt } = gauge
    const used = tokens === null ? null : within((tokens / window) * 100)
    const left = tokens === null || compactAt === null ? null : compactAt - tokens
    const isHigh = used !== null && (says.warnAt !== null ? Math.round(used) >= says.warnAt : left === null ? used >= FULL : left <= NEAR)
    return {
      name: NAMES.context,
      used,
      // Rounded, as Claude Code does it for the status line and `/context`.
      percent: used === null ? '–' : `${Math.round(used)}%`,
      marker: compactAt === null ? null : Math.min(99, (compactAt / window) * 100),
      note: left !== null && isHigh ? `▲ ${left < 1000 ? 'now' : size(left)}` : `of ${size(window)}`,
      isOver: left !== null && isHigh,
      isHigh,
    }
  }
  const secs = Math.floor(now / 1000)
  const reset = Math.floor(gauge.resetAt / 1000)
  const whole = Math.floor(gauge.used)
  const runsOut = !says.hasForecast ? null : forecast(reset, WINDOW_SECS[gauge.kind], whole, secs)
  const isModel = gauge.kind === 'model_week'
  return {
    name: isModel ? gauge.model.toLowerCase() : NAMES[gauge.kind],
    used: within(gauge.used),
    percent: `${whole}%`,
    marker: pacingTarget(reset, WINDOW_SECS[gauge.kind], secs),
    // The week of one model ends with the other one's.
    note: runsOut !== null ? `▲ ${runsOut}` : isModel ? '' : says.isClock ? clockOf(reset, WINDOW_SECS[gauge.kind]) : duration(reset - secs),
    isOver: runsOut !== null,
    isHigh: gauge.used >= HIGH,
  }
}
