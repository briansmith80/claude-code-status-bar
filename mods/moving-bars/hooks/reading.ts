// What one bar has to say: how full it is, where its upright line stands and
// the words after it. The terminal, the desktop app and VS Code all ask here.

import type { Gauge } from '../types'
import { duration, forecast, pacingTarget, WINDOW_SECS } from './pacing'

export type Reading = {
  /** In percent, or null while nobody knows. */
  used: number | null
  percent: string
  /** Where the upright line stands, in percent: an even spend, or for the context the point where Claude Code compacts. */
  marker: number | null
  note: string
  /** `note` is a warning. */
  isOver: boolean
  /** So close to the end that the whole bar warns. */
  isHigh: boolean
}

export const NAMES: Record<Gauge['kind'], string> = { context: 'ctx', five_hour: '5h', seven_day: 'wk' }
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

export function readingOf(gauge: Gauge, now: number): Reading {
  if (gauge.kind === 'context') {
    const { tokens, window, compactAt } = gauge
    const used = tokens === null ? null : within((tokens / window) * 100)
    const left = tokens === null || compactAt === null ? null : compactAt - tokens
    const isHigh = left === null ? used !== null && used >= FULL : left <= NEAR
    return {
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
  const runsOut = forecast(reset, WINDOW_SECS[gauge.kind], whole, secs)
  return {
    used: within(gauge.used),
    percent: `${whole}%`,
    marker: pacingTarget(reset, WINDOW_SECS[gauge.kind], secs),
    note: runsOut === null ? duration(reset - secs) : `▲ ${runsOut}`,
    isOver: runsOut !== null,
    isHigh: gauge.used >= HIGH,
  }
}
