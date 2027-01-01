// The bars as one row of text, for a terminal: an eighth of a cell is the
// smallest step, drawn with a part block over the empty track.

import { fitting, NOTE, viewOf } from './view'
import type { Bar, Place, Scene, View } from './view'

export type Run = { text: string; color?: string; back?: string; dim?: boolean; bold?: boolean }

/** Letters that take two cells, and marks that take none. */
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\u4dbf\u4e00-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1f64f}\u{1f680}-\u{1f6ff}\u{1f900}-\u{1faff}\u{20000}-\u{3fffd}]|\p{Emoji_Presentation}/u
const NONE = /[\p{Mn}\p{Me}\p{Cf}]/u
/** Asks for the picture of a sign, which is wide. */
const AS_PICTURE = '\ufe0f'
/** `before` is what the letter before it takes. */
const cellsOf = (letter: string, before: number): number => (letter < '\u0300' ? 1 : letter === AS_PICTURE ? (before === 1 ? 1 : 0) : NONE.test(letter) ? 0 : WIDE.test(letter) ? 2 : 1)
export function cellsIn(text: string): number {
  let [all, before] = [0, 0]
  for (const letter of text) all += before = cellsOf(letter, before)
  return all
}
/** As much of it as fits in so many cells, with a sign where some is missing. */
export function cutTo(text: string, most: number): string {
  if (cellsIn(text) <= most) return text
  let out = ''
  let [left, before] = [most - 1, 0]
  for (const letter of text) {
    left -= before = cellsOf(letter, before)
    if (left < 0) break
    out += letter
  }
  return `${out}…`
}

export const TRACK = 'userMessageBackground'
export const PARTS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']

/** `isPlain` is for a terminal without colours, where a background shows nothing. */
export function barOf(view: View, width: number, pace: string, isPlain: boolean): Run[] {
  const eighths = Math.round(view.filled * 8)
  const full = Math.floor(eighths / 8)
  const marker = view.marker === null ? null : Math.min(width - 1, Math.floor(view.marker))
  const track: Run = isPlain ? { text: '░' } : { text: ' ', back: TRACK }

  return Array.from({ length: width }, (_, i): Run => {
    const color = view.colorAt(i)
    // On the empty track always: on the fill some themes hide it, just when it says the most.
    if (i === marker) return isPlain ? { text: '┃' } : { text: '┃', color: pace, back: TRACK, bold: true }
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
    ...(view.note === null ? [] : [{ ...(view.isOver ? alarm : { dim: true }), text: ` ${view.note.padEnd(NOTE)}` }]),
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
function runsOf({ bar, hasNote }: Pick<Place<Bar>, 'bar' | 'hasNote'>, width: number, scene: Scene, isPlain: boolean): Run[] {
  const view = viewOf(bar, width, hasNote, scene)
  return withWords(view, barOf(view, width, scene.look.theme.pace, isPlain), isPlain)
}

export function rowOf(scene: Scene, isPlain = false): Run[] {
  const { bars, width } = fitting(scene.bars, scene.columns)
  return joined(bars.flatMap((one, i) => [...(i > 0 ? [{ text: ' '.repeat(one.left - bars[i - 1]!.end) }] : []), ...runsOf(one, width, scene, isPlain)]))
}
