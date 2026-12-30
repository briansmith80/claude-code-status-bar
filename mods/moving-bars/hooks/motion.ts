// What moves, and until when. Told the time, so that it can be tested without one.

import type { Card, Gauge, Promo } from '../types'
import { wordsOf } from './card'
import { rowOf } from './cells'
import type { Run } from './cells'
import { demoAt } from './demo'
import { readingOf } from './reading'
import type { Reading } from './reading'
import { boxesOf, MOST } from './smooth'
import type { Smooth } from './smooth'
import type { Look } from './theme'
import { fitting, readAll } from './view'
import type { Bar } from './view'

/** `isSmooth` where parts of a cell can be drawn, `isPlain` where there are no colours. */
export type Props = { gauges: Gauge[]; promo: Promo | null; demoFrom: number; isWorking: boolean; columns: number; look: Look; isSmooth: boolean; isPlain: boolean; isStill: boolean }
export type Drawn = { runs: Run[]; boxes: Smooth[] }

/** About sixteen a second. Fewer, or fewer colours, made no difference to the load that could be measured. */
export const FRAME_MS = 60
/** At rest only the countdown can change, so there is one look a second and no other timer. */
export const REST_MS = 1000
/** Calls `look`, which says whether something moves: at every frame while it does, else once a second. */
export function keepUp(every: (ms: number, fn: () => void) => () => void, look: () => boolean): void {
  let stop: (() => void) | undefined
  const turn = (): void => {
    if (look()) stop ??= every(FRAME_MS, turn)
    else {
      stop?.()
      stop = undefined
    }
  }
  every(REST_MS, turn)
  stop = every(FRAME_MS, turn)
}

/** How fast the fill goes to a new value. */
const EASE_MS = 420
/** While Claude is idle a warning pulses for so long after it came or grew, or after the work was done, and then it stands. */
const WARNS_MS = 6000
const FADES_MS = 800
/** A shine runs along a bar once when that bar moved: each for itself, so they don't all go together. */
export const SHINE_MS = 1500
/** In percent. Less can hardly be seen, so it adds up until it can. */
const MOVED = 0.5

/** One bar as it was last drawn. `told` is what it said when it last shone, or would have. */
type Kept = { shown: number; alarm: string; warnsUntil: number; told: number; shinesFrom: number }
/** What moves on from one drawing to the next. */
export type Pace = { kept: Map<string, Kept>; last: number; wasWorking: boolean }
/** `pointer` is where the pointer rests, and since when. */
export type Life = Pace & { props: Props; pointer: { x: number; at: number } | null }
export const begin = (props: Props, now: number): Life => ({ props, kept: new Map(), last: now, wasWorking: false, pointer: null })

/** What there is to show now, made up or real. A limit whose window is over is not. */
function known({ demoFrom, gauges, isWorking }: Props, now: number): { gauges: Gauge[]; isWorking: boolean; isDemo: boolean } {
  const demo = demoAt(now - demoFrom, now)
  const all = demo ?? { gauges, isWorking }
  return { gauges: all.gauges.filter(one => one.kind === 'context' || one.resetAt > now), isWorking: all.isWorking, isDemo: demo !== null }
}

/** A terminal doesn't say when the pointer leaves its window, so a card goes by itself once the pointer rests for so long. */
export const CARD_MS = 15_000
/** The bar under the pointer, if it is on one. The gap after a bar counts as that bar, or the card would blink on the way to the next. */
function pointedAt(life: Life, columns: number, now: number): { bar: Gauge; left: number } | null {
  const { pointer, props } = life
  if (pointer === null || now - pointer.at >= CARD_MS) return null
  const { bars } = fitting(readAll(known(props, now).gauges, now, props.look.says), columns, props.isSmooth ? MOST : undefined)
  const i = bars.findLastIndex(({ left }) => left <= pointer.x)
  const on = bars[i]
  if (on === undefined || (i === bars.length - 1 && pointer.x >= on.end)) return null
  return on
}
export function cardAt(life: Life, columns: number, now: number): Card | null {
  const on = pointedAt(life, columns, now)
  return on && { ...wordsOf(on.bar, now, life.props.promo, life.props.look.says), left: on.left, columns }
}

/** What a bar has to say, whoever worked it out. */
export type Told = { kind: Gauge['kind']; reading: Reading }
/** Moves every fill and every warning on to now. Says where they are, and whether anything still moves. */
export function advance(life: Pace, told: readonly Told[], isWorking: boolean, hasShine: boolean, isStill: boolean, now: number): { bars: Bar[]; isMoving: boolean } {
  const { kept } = life
  const by = isStill ? 1 : 1 - Math.exp(-Math.max(0, Math.min(250, now - life.last)) / EASE_MS)
  life.last = now
  const isDone = life.wasWorking && !isWorking
  life.wasWorking = isWorking
  let isMoving = false

  for (const kind of kept.keys()) if (!told.some(one => one.kind === kind)) kept.delete(kind)
  const bars = told.map(({ kind, reading }): Bar => {
    const used = reading.used ?? 0
    const one = kept.get(kind) ?? { shown: 0, alarm: '', warnsUntil: 0, told: used, shinesFrom: -Infinity }
    const alarm = reading.isOver || reading.isHigh ? `${reading.isHigh} ${reading.percent}` : ''
    if (alarm !== one.alarm || isDone) {
      one.alarm = alarm
      one.warnsUntil = alarm === '' ? 0 : now + WARNS_MS
    }
    if (Math.abs(used - one.told) >= MOVED) {
      one.told = used
      // One that runs is not started again.
      if (hasShine && !isStill && now - one.shinesFrom >= SHINE_MS) one.shinesFrom = now
    }
    one.shown = Math.abs(used - one.shown) < 0.05 ? used : one.shown + (used - one.shown) * by
    kept.set(kind, one)
    const left = one.warnsUntil - now
    const shine = (now - one.shinesFrom) / SHINE_MS
    const beat = alarm === '' ? 0 : isWorking ? 1 : Math.max(0, Math.min(1, left / FADES_MS))
    if (one.shown !== used || beat > 0 || shine < 1) isMoving = true
    return { kind, reading, shown: one.shown, beat, shine: shine < 1 && hasShine ? shine : null }
  })
  return { bars, isMoving }
}

/** Moves everything on to now. Says what there is to draw, and whether anything still moves. */
export function step(life: Life, columns: number, isStill: boolean, now: number): { drawn: Drawn; isMoving: boolean } {
  const { props } = life
  const { gauges, isWorking, isDemo } = known(props, now)
  const { bars, isMoving } = advance(life, gauges.map(gauge => ({ kind: gauge.kind, reading: readingOf(gauge, now, props.look.says) })), isWorking, props.look.hasShine, isStill, now)
  const scene = { bars, columns, t: now, isStill, look: props.look, pointed: pointedAt(life, columns, now)?.bar.kind }

  return { drawn: props.isSmooth ? { runs: [], boxes: boxesOf(scene) } : { runs: rowOf(scene, props.isPlain), boxes: [] }, isMoving: (isMoving || isDemo) && !isStill }
}
