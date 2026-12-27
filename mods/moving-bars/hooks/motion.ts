// What moves, and until when. Told the time, so that it can be tested without one.

import type { Gauge } from '../types'
import { rowOf } from './cells'
import type { Run } from './cells'
import { demoAt } from './demo'
import { readingOf } from './reading'
import { boxesOf } from './smooth'
import type { Smooth } from './smooth'
import type { Look } from './theme'
import type { Bar } from './view'

/** `isSmooth` where parts of a cell can be drawn, `isPlain` where there are no colours. */
export type Props = { gauges: Gauge[]; demoFrom: number; isWorking: boolean; columns: number; look: Look; isSmooth: boolean; isPlain: boolean; isStill: boolean }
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

/** One bar as it was last drawn. */
type Kept = { shown: number; alarm: string; warnsUntil: number }
export type Life = { props: Props; kept: Map<string, Kept>; last: number; wasWorking: boolean }
export const begin = (props: Props, now: number): Life => ({ props, kept: new Map(), last: now, wasWorking: false })

/** Moves everything on to now. Says what there is to draw, and whether anything still moves. */
export function step(life: Life, columns: number, isStill: boolean, now: number): { drawn: Drawn; isMoving: boolean } {
  const { props, kept } = life
  const demo = demoAt(now - props.demoFrom, now)
  const isWorking = demo?.isWorking ?? props.isWorking
  const by = isStill ? 1 : 1 - Math.exp(-Math.max(0, Math.min(250, now - life.last)) / EASE_MS)
  life.last = now
  const isDone = life.wasWorking && !isWorking
  life.wasWorking = isWorking
  let isMoving = demo !== null || isWorking

  const bars = (demo?.gauges ?? props.gauges).flatMap((gauge): Bar[] => {
    const { kind } = gauge
    if (gauge.kind !== 'context' && gauge.resetAt <= now) {
      kept.delete(kind)
      return []
    }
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
    return [{ kind, reading, shown: one.shown, beat: alarm === '' ? 0 : isWorking ? 1 : Math.max(0, Math.min(1, left / FADES_MS)) }]
  })
  const scene = { bars, columns, t: now, isWorking, isStill, look: props.look }

  return { drawn: props.isSmooth ? { runs: [], boxes: boxesOf(scene) } : { runs: rowOf(scene, props.isPlain), boxes: [] }, isMoving: isMoving && !isStill }
}
