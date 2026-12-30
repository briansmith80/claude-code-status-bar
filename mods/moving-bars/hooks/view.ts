// What one bar looks like at one moment, before it is drawn: where its fill
// ends, where the upright line stands and which colour each cell has. No clock
// and no drawing in here, so the same input gives the same picture. `cells.ts`
// makes a row of text of it, `smooth.ts` boxes with parts of a cell.

import type { Gauge } from '../types'
import { readingOf } from './reading'
import type { Reading } from './reading'
import type { Look, Says } from './theme'
import { fillFor } from './theme'

/**
 * `shown` is how far the fill is, on its way to `reading.used`: only the fill moves, the words are right at once. `beat` is
 * how much of the pulse there is, from 0 to 1. `shine` is how far the shine is along the fill, from 0 to 1, or null without one.
 */
export type Bar = { kind: Gauge['kind']; reading: Reading; shown: number; beat: number; shine: number | null }
/** `t` drives the motion, in milliseconds. `isStill` holds everything where it is. The name of the bar that is `pointed` at lights up. */
export type Scene = { bars: readonly Bar[]; columns: number; t: number; isStill: boolean; look: Look; pointed?: Gauge['kind'] }
export type View = {
  name: string
  isPointed: boolean
  /** How many cells are filled, with the part of the last one. */
  filled: number
  /** Where the upright line stands, in cells. */
  marker: number | null
  colorAt: (cell: number) => string
  percent: string
  /** Null where there is no room for it. */
  note: string | null
  isOver: boolean
  isHigh: boolean
  /** The colour of a warning in words, which breathes with the bar. */
  alarm: string
}

/** What stands beside a bar next to its name: a blank and ` 100%`. After that comes its note. */
const WORDS = 6
/** A shorter note keeps so much room, or the bars would move each time a countdown loses a figure. */
export const NOTE = 5
export const GAP = 2
/** So many cells a bar keeps for as long as there is anything else that can go. */
export const GOOD = 10
/** With nothing left to go but a whole bar. */
const LEAST = 6
/** What stays when there is no room for all. */
const FIRST: readonly Gauge['kind'][] = ['five_hour', 'context', 'seven_day', 'model_week']
/** Whose note stays the longest, when the bars need the room. The card has them all. */
const NOTED: readonly Gauge['kind'][] = ['five_hour', 'seven_day', 'context', 'model_week']

export type Rgb = [number, number, number]
export const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const mix = ([r, g, b]: Rgb, [x, y, z]: Rgb, by: number): Rgb => [r + (x - r) * by, g + (y - g) * by, b + (z - b) * by]
export const hex = (c: Rgb): string => `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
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

export function viewOf({ kind, reading, shown, beat, shine }: Bar, width: number, hasNote: boolean, { t, isStill, look, pointed }: Scene): View {
  const { name, percent, note, isOver, isHigh } = reading
  const filled = (shown / 100) * width
  const marker = reading.marker === null ? null : (reading.marker / 100) * width
  // A full limit stops the work, a full context only gets compacted: that one stays calm.
  const pulse = isStill ? 0 : beat * breath(t, isHigh && kind !== 'context' ? 800 : 1500)
  // It comes in before the fill and goes out after it.
  const lit = shine === null || isStill ? null : shine * (filled + 12) - 6
  const stops = fillFor(look, shown).map(rgb)

  return {
    name,
    isPointed: kind === pointed,
    filled,
    marker,
    colorAt: cell => {
      let c = along(stops, cell / Math.max(1, width - 1))
      if (isHigh || (isOver && marker !== null && cell + 1 > marker)) c = mix(c, WHITE, 0.5 * pulse)
      const near = lit === null ? 0 : Math.exp(-(((cell - lit) / 2.4) ** 2))
      return hex(near > 0.02 ? mix(c, WHITE, 0.6 * near) : c)
    },
    percent,
    note: hasNote ? note : null,
    isOver,
    // Without the note its warning is told by the number.
    isHigh: isHigh || (isOver && !hasNote),
    alarm: hex(mix(rgb(look.theme.high), WHITE, 0.35 * pulse)),
  }
}

/** How long its note is decides where a bar goes. */
export type Fit = { kind: Gauge['kind']; reading: { name: string; note: string } }
export const readAll = <T extends Gauge>(gauges: readonly T[], now: number, says?: Says): (T & { reading: Reading })[] => gauges.map(gauge => ({ ...gauge, reading: readingOf(gauge, now, says) }))
/** Where a bar goes with its words, and if its note is one of them. */
export type Place<T> = { bar: T; left: number; end: number; hasNote: boolean }
/** The bars that fit side by side in so many columns, and how wide each is, `most` at most. First they all get shorter, then the notes go, and a bar goes last. */
export function fitting<T extends Fit>(bars: readonly T[], columns: number, most = Infinity): { bars: Place<T>[]; width: number } {
  const kinds = FIRST.filter(kind => bars.some(bar => bar.kind === kind))
  const noted = NOTED.filter(kind => bars.some(bar => bar.kind === kind && bar.reading.note !== ''))
  for (let n = kinds.length; n > 0; n -= 1) {
    const some = bars.filter(({ kind }) => kinds.indexOf(kind) < n)
    for (let notes = n; notes >= 0; notes -= 1) {
      const all = noted.filter(kind => kinds.indexOf(kind) < n)
      const withNote = all.slice(0, notes)
      // The limit of one model costs the others nothing but length, and does without its own note.
      const isExtra = kinds[n - 1] === 'model_week'
      if (isExtra && withNote.length < all.filter(kind => kind !== 'model_week').length) break
      const words = some.map(({ kind, reading }) => reading.name.length + WORDS + (withNote.includes(kind) ? Math.max(NOTE, reading.note.length) + 1 : 0))
      const width = Math.min(most, Math.floor((columns - words.reduce((a, b) => a + b, 0) - (n - 1) * GAP) / n))
      if (width < (notes > 0 || isExtra ? GOOD : LEAST)) continue
      let next = 0
      // The cells that are left over go after the first one, so that the last one ends where the row does.
      const rest = most === Infinity ? columns - words.reduce((a, b) => a + b, 0) - (n - 1) * GAP - n * width : 0
      const placed = some.map((bar, i) => {
        const left = next + (i === 1 ? rest : 0)
        next = left + words[i]! + width + GAP
        return { bar, left, end: next - GAP, hasNote: withNote.includes(bar.kind) }
      })
      return { bars: placed, width }
    }
  }
  return { bars: [], width: 0 }
}
