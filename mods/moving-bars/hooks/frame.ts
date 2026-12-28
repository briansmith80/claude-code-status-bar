// The frame round the two limits while a usage promotion runs, as it counts for
// both. Only in the terminal, where it takes three rows in place of one. It is a
// dull green, and two lights that bring the green back run round it once.

import type { Promo } from '../types'
import { joined, runsOf } from './cells'
import type { Run } from './cells'
import { bonusOf, isRunning } from './promo'
import type { Look } from './theme'
import { fitting, GOOD, hex, mix, rgb } from './view'
import type { Fit, Place, Rgb, Scene } from './view'

/** The rows it takes, the bars in the middle one. */
export const FRAME_HIGH = 3
/** The line and a blank, on each side. */
const SIDE = 2

type Placed<T> = { bars: Place<T>[]; width: number; isFramed: boolean }
/** Where each bar goes, with the frame if it is wanted. It is left away where it would cost a bar or make them too short, or where there is no limit. */
export function placed<T extends Fit>(bars: readonly T[], columns: number, most: number | undefined, isWanted: boolean): Placed<T> {
  const bare = fitting(bars, columns, most)
  if (!isWanted) return { ...bare, isFramed: false }
  // The limit of one model makes room for it.
  const count = (all: readonly Place<T>[]): number => all.filter(({ bar }) => bar.kind !== 'model_week').length
  const some = fitting(bars, columns - 2 * SIDE, most)
  if (count(some.bars) !== count(bare.bars) || some.width < GOOD || some.bars.every(({ bar }) => bar.kind === 'context')) return { ...bare, isFramed: false }
  // The context comes first and stays outside.
  return { ...some, isFramed: true, bars: some.bars.map(one => (one.bar.kind === 'context' ? one : { ...one, left: one.left + SIDE, end: one.end + SIDE })) }
}

const GREY: Rgb = [104, 116, 106]
/** How much of the grey is in it where no light is. */
const DULL = 0.8
/** How many cells a light fades over behind it. */
const TAIL = 26
/** How much light is on one of its cells, counted clockwise from the top left, `lap` from 0 to 1 of the way round. Two lights, as it is twice the usage. */
function glow(cell: number, all: number, lap: number): number {
  const head = lap * all
  const from = (light: number): number => {
    const behind = (light - cell + 2 * all) % all
    return behind < TAIL ? (1 - behind / TAIL) ** 1.2 : 0
  }
  // In steps, so that neighbours can be drawn as one.
  return Math.round(Math.max(from(head), from(head + all / 2)) * 12) / 12
}

/** What the border round all the rows takes: a line and a blank on each side, and a row above and below. */
export const BORDER = { sides: 2 * SIDE, rows: 2 }
/** The rows above and below, and what stands at the sides. A promotion is told in the upper one, which is green then. */
export function borderOf(columns: number, look: Look, promo: Promo | null, now: number, isPlain: boolean): { top: Run[]; bottom: Run; side: Run } {
  const isOn = isRunning(promo, now)
  const paint = (text: string): Run => ({ text, ...(isPlain || !isOn ? { dim: true } : { color: hex(mix(rgb(look.theme.ok), GREY, DULL)) }) })
  const label = isOn ? ([bonusOf(promo, now)!, promo.label].map(one => ` ${one} `).find(one => one.length + 4 <= columns) ?? '') : ''
  return {
    top: [paint('╭─'), ...(label === '' ? [] : [{ text: label, bold: true, ...(!isPlain && { color: look.theme.ok }) }]), paint(`${'─'.repeat(Math.max(0, columns - 3 - label.length))}╮`)],
    bottom: paint(`╰${'─'.repeat(Math.max(0, columns - 2))}╯`),
    side: paint('│'),
  }
}

/** The three rows. `lap` is how far round the lights are and `lit` how bright, both from 0 to 1. */
export function rowsOf(scene: Scene, promo: Promo | null, now: number, { lap, lit }: { lap: number; lit: number }, isPlain: boolean): Run[][] {
  const { bars, width, isFramed } = placed(scene.bars, scene.columns, undefined, isRunning(promo, now))
  const middle: Run[] = []
  let at = 0
  const put = (left: number, runs: Run[]): void => {
    if (left > at) middle.push({ text: ' '.repeat(left - at) })
    middle.push(...runs)
    at = left + runs.reduce((n, { text }) => n + [...text].length, 0)
  }
  const [first, last] = [bars.find(({ bar }) => bar.kind !== 'context'), bars.at(-1)]
  // The promotion ended since the rows were asked for, or the demo's bars leave no room.
  if (!isFramed || first === undefined || last === undefined) {
    for (const one of bars) put(one.left, runsOf(one, width, scene, isPlain))
    return [[], joined(middle), []]
  }

  const from = first.left - SIDE
  const wide = last.end + SIDE - from
  const all = 2 * wide + 2
  const green = rgb(scene.look.theme.ok)
  const paint = (text: string, color: Rgb, isBold = false): Run => ({ text, ...(!isPlain && { color: hex(color) }), ...(isBold && { bold: true }) })
  const line = (cell: number, text: string): Run => paint(text, mix(green, GREY, DULL * (1 - lit * glow(cell, all, lap))))
  const label = [bonusOf(promo, now)!, promo!.label].map(one => ` ${one} `).find(one => one.length + 4 <= wide) ?? ''
  const top = Array.from({ length: wide }, (_, x): Run => {
    const letter = label[x - 2]
    return letter === undefined ? line(x, x === 0 ? '╭' : x === wide - 1 ? '╮' : '─') : paint(letter, green, true)
  })
  const bottom = Array.from({ length: wide }, (_, x): Run => line(2 * wide - x, x === 0 ? '╰' : x === wide - 1 ? '╯' : '─'))
  for (const one of bars) {
    if (one === first) put(from, [line(all - 1, '│')])
    put(one.left, runsOf(one, width, scene, isPlain))
  }
  put(from + wide - 1, [line(wide, '│')])
  const outer = (runs: Run[]): Run[] => joined([{ text: ' '.repeat(from) }, ...runs])
  return [outer(top), joined(middle), outer(bottom)]
}
