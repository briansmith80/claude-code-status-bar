// The bars as flat boxes, for the desktop app, which draws parts of a cell: the
// fill moves by the pixel there, and no letters are needed to draw it.
// Its warnings in words take the app's own red, which suits light and dark.

import { fitting, viewOf } from './view'
import type { Scene } from './view'

/** A box from `left`, so many cells wide. */
export type Slice = { left: number; width: number; color: string }
/** `track` is where the bar itself starts, after its name. */
export type Smooth = { left: number; track: number; width: number; slices: Slice[]; marker: number | null; name: string; percent: string; note: string; isOver: boolean; isHigh: boolean }

/** No use for more: past this the bar only gets longer. */
const MOST = 44
/** Two boxes that meet at part of a pixel would show a line between them. */
const HAIR = 0.04
export const MARKER = 0.28

const short = (n: number): number => Math.round(n * 1000) / 1000

export function boxesOf(scene: Scene): Smooth[] {
  const fit = fitting(scene.bars, scene.columns)
  const width = Math.min(MOST, fit.width)
  return fit.bars.map(({ bar, left }, n) => {
    const view = viewOf(bar, width, scene)
    const slices: Slice[] = []
    for (let i = 0; i < view.filled; i += 1) {
      const color = view.colorAt(i)
      const end = Math.min(view.filled, i + 1)
      const last = slices[slices.length - 1]
      const hair = end < view.filled ? HAIR : 0
      if (last && last.color === color) last.width = short(Math.min(view.filled, end + hair) - last.left)
      else slices.push({ left: i, width: short(Math.min(view.filled, end + hair) - i), color })
    }
    const { name, percent, note, isOver, isHigh } = view
    const marker = view.marker === null ? null : short(Math.max(0, Math.min(width - MARKER, view.marker - MARKER / 2)))
    // Bars that could be longer stand closer together.
    const start = left - n * (fit.width - width)
    return { left: start, track: start + name.length + 1, width, slices, marker, name, percent, note, isOver, isHigh }
  })
}
