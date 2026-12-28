// What moves, and until when. Told the time, so that it can be tested without one.

import type { Card, Gauge, Promo } from '../types'
import { wordsOf } from './card'
import { rowOf } from './cells'
import type { Run } from './cells'
import { demoAt } from './demo'
import { placed, rowsOf } from './frame'
import { isRunning } from './promo'
import { readingOf } from './reading'
import { boxesOf, MOST } from './smooth'
import type { Smooth } from './smooth'
import type { Look } from './theme'
import { readAll } from './view'
import type { Bar } from './view'

/** `isFramed` where there is room for the frame round the limits, `isSmooth` where parts of a cell can be drawn, `isPlain` where there are no colours. */
export type Props = { gauges: Gauge[]; promo: Promo | null; isFramed: boolean; demoFrom: number; isWorking: boolean; columns: number; look: Look; isSmooth: boolean; isPlain: boolean; isStill: boolean }
/** `rows` is there in place of `runs` where the limits have a frame. */
export type Drawn = { runs: Run[]; rows?: Run[][]; boxes: Smooth[] }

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
/** The lights go round the frame once, in so long, when the promotion is new here. More was too busy. */
const LAP_MS = 6400

/** One bar as it was last drawn. */
type Kept = { shown: number; alarm: string; warnsUntil: number }
/** `pointer` is where the pointer rests, and since when. `litFor` is the start of the promotion that the lights ran for, and `litAt` when they did. */
export type Life = { props: Props; kept: Map<string, Kept>; last: number; wasWorking: boolean; pointer: { x: number; at: number } | null; litFor: number | null; litAt: number }
export const begin = (props: Props, now: number): Life => ({ props, kept: new Map(), last: now, wasWorking: false, pointer: null, litFor: null, litAt: 0 })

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
  const { bars } = placed(readAll(known(props, now).gauges, now), columns, props.isSmooth ? MOST : undefined, props.isFramed && isRunning(props.promo, now))
  const i = bars.findLastIndex(({ left }) => left <= pointer.x)
  const on = bars[i]
  if (on === undefined || (i === bars.length - 1 && pointer.x >= on.end)) return null
  return on
}
export function cardAt(life: Life, columns: number, now: number): Card | null {
  const on = pointedAt(life, columns, now)
  return on && { ...wordsOf(on.bar, now, life.props.promo), left: on.left, columns }
}

/** Moves everything on to now. Says what there is to draw, and whether anything still moves. */
export function step(life: Life, columns: number, isStill: boolean, now: number): { drawn: Drawn; isMoving: boolean } {
  const { props, kept } = life
  const { gauges, isWorking, isDemo } = known(props, now)
  const by = isStill ? 1 : 1 - Math.exp(-Math.max(0, Math.min(250, now - life.last)) / EASE_MS)
  life.last = now
  const isDone = life.wasWorking && !isWorking
  life.wasWorking = isWorking
  let isMoving = isDemo || isWorking

  for (const kind of kept.keys()) if (!gauges.some(one => one.kind === kind)) kept.delete(kind)
  const bars = gauges.map((gauge): Bar => {
    const { kind } = gauge
    const reading = readingOf(gauge, now)
    const used = reading.used ?? 0
    const one = kept.get(kind) ?? { shown: 0, alarm: '', warnsUntil: 0 }
    const alarm = reading.isOver || reading.isHigh ? `${reading.isHigh} ${reading.percent}` : ''
    if (alarm !== one.alarm || isDone) {
      one.alarm = alarm
      one.warnsUntil = alarm === '' ? 0 : now + WARNS_MS
    }
    one.shown = Math.abs(used - one.shown) < 0.05 ? used : one.shown + (used - one.shown) * by
    kept.set(kind, one)
    const left = one.warnsUntil - now
    if (one.shown !== used || left > 0) isMoving = true
    return { kind, reading, shown: one.shown, beat: alarm === '' ? 0 : isWorking ? 1 : Math.max(0, Math.min(1, left / FADES_MS)) }
  })
  const scene = { bars, columns, t: now, isWorking, isStill, look: props.look, pointed: pointedAt(life, columns, now)?.bar.kind }

  // Not again each time that the room for the frame comes back.
  if (props.isFramed && props.promo !== null && life.litFor !== props.promo.from) {
    life.litFor = props.promo.from
    life.litAt = now
  }
  if (!props.isFramed) return { drawn: props.isSmooth ? { runs: [], boxes: boxesOf(scene) } : { runs: rowOf(scene, props.isPlain), boxes: [] }, isMoving: isMoving && !isStill }

  const ran = now - life.litAt
  const lit = Math.max(0, Math.min(1, ran / FADES_MS, (LAP_MS - ran) / FADES_MS))
  if (ran < LAP_MS) isMoving = true
  return { drawn: { runs: [], rows: rowsOf(scene, props.promo, now, { lap: ran / LAP_MS, lit: isStill ? 0 : lit }, props.isPlain), boxes: [] }, isMoving: isMoving && !isStill }
}
