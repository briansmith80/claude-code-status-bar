// The bars as one row of text, for a terminal: an eighth of a cell is the
// smallest step, drawn with a part block over the empty track.

import { fitting, GAP, viewOf } from './view'
import type { Bar, Place, Scene, View } from './view'

export type Run = { text: string; color?: string; back?: string; dim?: boolean; bold?: boolean }

export const TRACK = 'userMessageBackground'
const PARTS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']

/** `isPlain` is for a terminal without colours, where a background shows nothing. */
export function barOf(view: View, width: number, pace: string, isPlain: boolean): Run[] {
  const eighths = Math.round(view.filled * 8)
  const full = Math.floor(eighths / 8)
  const marker = view.marker === null ? null : Math.min(width - 1, Math.floor(view.marker))
  const track: Run = isPlain ? { text: '░' } : { text: ' ', back: TRACK }

  return Array.from({ length: width }, (_, i): Run => {
    const color = view.colorAt(i)
    if (i === marker) return isPlain ? { text: '┃' } : { text: '┃', color: pace, back: i < full ? color : TRACK, bold: true }
    if (i < full) return isPlain ? { text: '█' } : { text: '█', color }
    if (i > full || eighths % 8 === 0) return track
    return isPlain ? { text: '▌' } : { text: PARTS[eighths % 8]!, color, back: TRACK }
  })
}

function withWords(view: View, runs: readonly Run[], isPlain: boolean): Run[] {
  const alarm: Run = { text: '', bold: true, ...(isPlain ? {} : { color: view.alarm }) }
  return [
    { text: `${view.name} `, ...(view.isPointed ? { bold: true } : { dim: true }) },
    ...runs,
    { ...(view.isHigh ? alarm : {}), text: ` ${view.percent.padStart(4)}` },
    ...(view.note === null ? [] : [{ ...(view.isOver ? alarm : { dim: true }), text: ` ${view.note.padEnd(8)}` }]),
  ]
}

/** Neighbours that look the same become one run. */
export function joined(runs: readonly Run[]): Run[] {
  const out: Run[] = []
  for (const run of runs) {
    const last = out[out.length - 1]
    if (last && last.color === run.color && last.back === run.back && last.dim === run.dim && last.bold === run.bold) last.text += run.text
    else out.push({ ...run })
  }
  return out
}

/** One bar with its name and its words. */
export function runsOf({ bar, hasNote }: Pick<Place<Bar>, 'bar' | 'hasNote'>, width: number, scene: Scene, isPlain: boolean): Run[] {
  const view = viewOf(bar, width, hasNote, scene)
  return withWords(view, barOf(view, width, scene.look.theme.pace, isPlain), isPlain)
}

export function rowOf(scene: Scene, isPlain = false): Run[] {
  const { bars, width } = fitting(scene.bars, scene.columns)
  return joined(bars.flatMap((one, i) => [...(i > 0 ? [{ text: ' '.repeat(GAP) }] : []), ...runsOf(one, width, scene, isPlain)]))
}
