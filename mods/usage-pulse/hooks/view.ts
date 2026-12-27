// What one bar looks like at one moment, before it is drawn: where its fill
// ends, where the pace marker stands and which colour each cell has. No clock
// and no drawing in here, so the same input gives the same picture. `cells.ts`
// makes a row of text of it, `smooth.ts` boxes with parts of a cell.

import type { Limit } from '../types'
import { duration, forecast, pacingTarget, WINDOW_SECS } from './pacing'
import type { Look } from './theme'
import { fillFor } from './theme'

/**
 * `shown` is how far the fill is, on its way to `limit.used`: only the fill moves, the words are right at once. `beat` is how
 * much of the pulse there is, from 0 to 1.
 */
export type Bar = { limit: Limit; shown: number; beat: number }
/** `t` drives the motion, in milliseconds. `isStill` holds everything where it is. */
export type Scene = { bars: readonly Bar[]; columns: number; now: number; t: number; isWorking: boolean; isStill: boolean; look: Look }
export type View = {
  name: string
  /** How many cells are filled, with the part of the last one. */
  filled: number
  /** Where an even spend would be, in cells. */
  marker: number
  colorAt: (cell: number) => string
  percent: string
  time: string
  /** Over an even pace: `time` is when the limit runs out, not when it resets. */
  isOver: boolean
  /** Close to the limit. */
  isHigh: boolean
  /** The colour of a warning in words, which breathes with the bar. */
  alarm: string
}

const NAMES: Record<Limit['kind'], string> = { five_hour: '5h', seven_day: 'wk' }
/** The name and a blank, then ` 100%` and ` ▲ 14h20m`. */
export const WORDS = 17
export const GAP = 3
const LEAST = 8
const HIGH = 90

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const mix = ([r, g, b]: Rgb, [x, y, z]: Rgb, by: number): Rgb => [r + (x - r) * by, g + (y - g) * by, b + (z - b) * by]
const hex = (c: Rgb): string => `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
const WHITE: Rgb = [255, 255, 255]

/** A colour some way along the stops, 0 to 1. One stop is flat. */
function along(stops: readonly Rgb[], at: number): Rgb {
  const last = stops.length - 1
  if (last < 1) return stops[0] ?? WHITE
  const x = Math.max(0, Math.min(1, at)) * last
  const i = Math.min(last - 1, Math.floor(x))
  return mix(stops[i]!, stops[i + 1]!, x - i)
}
const breath = (t: number, ms: number): number => (1 - Math.cos((2 * Math.PI * t) / ms)) / 2

/** Whether a limit is one to look out for: past an even pace, or nearly used up. */
export function alarmOf({ kind, used, resetAt }: Limit, now: number): { runsOut: string | null; isHigh: boolean } {
  return { runsOut: forecast(Math.floor(resetAt / 1000), WINDOW_SECS[kind], Math.floor(used), Math.floor(now / 1000)), isHigh: used >= HIGH }
}

export function viewOf({ limit, shown, beat }: Bar, width: number, { now, t, isWorking, isStill, look }: Scene): View {
  const used = Math.max(0, Math.min(100, shown))
  const secs = Math.floor(now / 1000)
  const reset = Math.floor(limit.resetAt / 1000)
  const { runsOut, isHigh } = alarmOf(limit, now)
  const filled = (used / 100) * width
  const marker = (pacingTarget(reset, WINDOW_SECS[limit.kind], secs) / 100) * width
  const isOver = runsOut !== null
  const pulse = isStill ? 0 : beat * breath(t, isHigh ? 800 : 1500)
  // The shine runs along the fill, then rests a moment before the next one.
  const shine = isWorking && !isStill ? ((t % 2200) / 1500) * (filled + 12) - 6 : null
  const stops = fillFor(look, used).map(rgb)

  return {
    name: NAMES[limit.kind],
    filled,
    marker,
    colorAt: cell => {
      let c = along(stops, cell / Math.max(1, width - 1))
      if (isHigh || (isOver && cell + 1 > marker)) c = mix(c, WHITE, 0.5 * pulse)
      const near = shine === null ? 0 : Math.exp(-(((cell - shine) / 2.4) ** 2))
      return hex(near > 0.02 ? mix(c, WHITE, 0.6 * near) : c)
    },
    percent: `${Math.floor(limit.used)}%`,
    time: runsOut === null ? duration(reset - secs) : `▲ ${runsOut}`,
    isOver,
    isHigh,
    alarm: hex(mix(rgb(look.theme.high), WHITE, 0.35 * pulse)),
  }
}

/** The bars that fit side by side in so many columns, and how wide each is. */
export function fitting(count: number, columns: number): { count: number; width: number } {
  for (let n = Math.min(2, count); n > 0; n -= 1) {
    const width = Math.floor((columns - n * WORDS - (n - 1) * GAP) / n)
    if (width >= LEAST) return { count: n, width }
  }
  return { count: 0, width: 0 }
}
