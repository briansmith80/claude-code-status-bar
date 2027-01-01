// What the card says while the pointer rests on a bar: the numbers the row has
// no room for, in words. It reckons with the same maths as the bar.

import type { Gauge, Promo } from '../types'
import { duration, forecast, hasJustBegun, pacingTarget, WINDOW_SECS } from './pacing'
import { bonusOf } from './promo'
import { readingOf, size } from './reading'
import type { Says } from './theme'

export type Line = { text: string; isAlarm: boolean }
/** `note` and `bonus` are left out where there is no row for them. */
export type Words = { title: string; percent: string; isHigh: boolean; lines: Line[]; note: string | null; bonus: string | null }

const TITLES = { context: 'Context', five_hour: '5-hour limit', seven_day: 'Weekly limit' }
export const titleOf = (gauge: Gauge): string => (gauge.kind === 'model_week' ? `Weekly ${gauge.model} limit` : TITLES[gauge.kind])
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** So many columns hold every line there is. */
export const WORDS_WIDE = 36

/** One model's limit is no extra room: what it uses comes out of the week of all models too. */
const IN_THE_WEEK = 'Also counts in your weekly limit'

const line = (text: string): Line => ({ text, isAlarm: false })
const alarm = (text: string): Line => ({ text: `▲ ${text}`, isAlarm: true })

/** Less than this ahead, the time alone says which one is meant. */
const SOON_MS = 20 * 3600e3
export function timeOf(at: number): string {
  const then = new Date(at)
  return [then.getHours(), then.getMinutes()].map(n => `${n}`.padStart(2, '0')).join(':')
}
/** `at 17:40`, or `Thu 17:40` when that is days away. */
export const momentOf = (at: number, now: number): string => `${at - now < SOON_MS ? 'at' : DAYS[new Date(at).getDay()]} ${timeOf(at)}`

function linesOf(gauge: Gauge, now: number, isHigh: boolean): Line[] {
  if (gauge.kind === 'context') {
    const { tokens, window, compactAt } = gauge
    if (tokens === null) return [line("Known after Claude's next answer")]
    const used = line(`${size(tokens)} of ${size(window)} tokens used`)
    if (compactAt === null) return [used, line(`${size(Math.max(0, window - tokens))} left`)]
    const left = compactAt - tokens
    const toGo = left < 1000 ? alarm('Compacts any moment now') : (isHigh ? alarm : line)(`${size(left)} to go until then`)
    return [used, line(`Compacts at ${size(compactAt)} (upright line)`), toGo]
  }
  const secs = Math.floor(now / 1000)
  const reset = Math.floor(gauge.resetAt / 1000)
  const span = WINDOW_SECS[gauge.kind]
  const used = Math.floor(gauge.used)
  const runsOut = forecast(reset, span, used, secs)
  const speed =
    used >= 100
      ? alarm('Used up until it resets')
      : runsOut !== null
        ? alarm(`Runs out in ${runsOut} at this speed`)
        : line(hasJustBegun(reset, span, secs) ? 'It has only just started' : 'Lasts until it resets at this speed')
  return [line(`Resets in ${duration(reset - secs)}, ${momentOf(gauge.resetAt, now)}`), line(`Even pace now: ${pacingTarget(reset, span, secs)}% (upright line)`), speed]
}

/** A promotion counts for both limits, and says nothing of the context. Nobody says if it does for one model's. */
export function wordsOf(gauge: Gauge, now: number, promo: Promo | null, says?: Says): Words {
  const { percent, isHigh } = readingOf(gauge, now, says)
  return { title: titleOf(gauge), percent, isHigh, lines: linesOf(gauge, now, isHigh), note: gauge.kind === 'model_week' ? IN_THE_WEEK : null, bonus: gauge.kind === 'context' || gauge.kind === 'model_week' ? null : bonusOf(promo, now) }
}
