// What moves, and until when. Told the time, so that it can be tested without one.

import type { Limit } from '../types'
import { rowOf } from './cells'
import type { Run } from './cells'
import { demoAt } from './demo'
import { boxesOf } from './smooth'
import type { Smooth } from './smooth'
import type { Look } from './theme'
import { alarmOf } from './view'
import type { Bar } from './view'

/** `isSmooth` where parts of a cell can be drawn, `isPlain` where there are no colours. */
export type Props = { limits: Limit[]; demoFrom: number; isWorking: boolean; columns: number; look: Look; isSmooth: boolean; isPlain: boolean; isStill: boolean }
export type Drawn = { runs: Run[]; boxes: Smooth[] }

/** How fast the fill goes to a new value. */
const EASE_MS = 420
/** While Claude is idle a warning pulses for so long after it came or grew, and then it stands. */
const WARNS_MS = 6000
const FADES_MS = 800

/** One limit as it was last drawn. */
type Kept = { shown: number; alarm: string; warnsUntil: number }
export type Life = { props: Props; kept: Map<string, Kept>; last: number }
export const begin = (props: Props, now: number): Life => ({ props, kept: new Map(), last: now })

/** Moves everything on to now. Says what there is to draw, and whether anything still moves. */
export function step(life: Life, columns: number, isStill: boolean, now: number): { drawn: Drawn; isMoving: boolean } {
  const { props, kept } = life
  const demo = demoAt(now - props.demoFrom, now)
  const isWorking = demo?.isWorking ?? props.isWorking
  const by = isStill ? 1 : 1 - Math.exp(-Math.max(0, Math.min(250, now - life.last)) / EASE_MS)
  life.last = now
  let isMoving = demo !== null || isWorking

  const bars = (demo?.limits ?? props.limits).flatMap((limit): Bar[] => {
    if (limit.resetAt <= now) {
      kept.delete(limit.kind)
      return []
    }
    const { runsOut, isHigh } = alarmOf(limit, now)
    const one = kept.get(limit.kind) ?? { shown: 0, alarm: '', warnsUntil: 0 }
    const alarm = runsOut !== null || isHigh ? `${isHigh} ${Math.floor(limit.used)}` : ''
    if (alarm !== one.alarm) {
      one.alarm = alarm
      one.warnsUntil = alarm === '' ? 0 : now + WARNS_MS
    }
    one.shown = Math.abs(limit.used - one.shown) < 0.05 ? limit.used : one.shown + (limit.used - one.shown) * by
    kept.set(limit.kind, one)
    const left = one.warnsUntil - now
    if (one.shown !== limit.used || left > 0) isMoving = true
    return [{ limit, shown: one.shown, beat: alarm === '' ? 0 : isWorking ? 1 : Math.max(0, Math.min(1, left / FADES_MS)) }]
  })
  const scene = { bars, columns, now, t: now, isWorking, isStill, look: props.look }

  return { drawn: props.isSmooth ? { runs: [], boxes: boxesOf(scene) } : { runs: rowOf(scene, props.isPlain), boxes: [] }, isMoving: isMoving && !isStill }
}
