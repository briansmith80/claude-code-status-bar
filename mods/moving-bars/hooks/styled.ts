// The status bar's own text for a place that takes no escape codes: the colours
// and links it is written with become runs. Any other code is dropped.

import { cellsIn } from './cells'
import type { Run } from './cells'

export type Styled = Run & { href?: string }

const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
const BRIGHT = ['gray', 'redBright', 'greenBright', 'yellowBright', 'blueBright', 'magentaBright', 'cyanBright', 'whiteBright']
const STEPS = [0, 95, 135, 175, 215, 255]
const hex = (...rgb: number[]): string => `#${rgb.map(n => Math.min(255, n).toString(16).padStart(2, '0')).join('')}`

/** One of the 256: the terminal's own sixteen by name, then the cube and the greys. */
function indexed(n: number): string {
  if (n < 16) return (n < 8 ? NAMES[n] : BRIGHT[n - 8])!
  if (n >= 232) return hex(...Array<number>(3).fill(8 + 10 * (n - 232)))
  const at = n - 16
  return hex(STEPS[Math.floor(at / 36)]!, STEPS[Math.floor(at / 6) % 6]!, STEPS[at % 6]!)
}

type Pen = { color?: string; isDim: boolean; isBold: boolean }
function dipped(pen: Pen, codes: readonly number[]): Pen {
  let now = pen
  for (let i = 0; i < codes.length; i += 1) {
    const code = codes[i]!
    if (code === 0) now = { isDim: false, isBold: false }
    else if (code === 1) now = { ...now, isBold: true }
    else if (code === 2) now = { ...now, isDim: true }
    else if (code === 22) now = { ...now, isDim: false, isBold: false }
    else if (code === 39) now = { isDim: now.isDim, isBold: now.isBold }
    else if (code >= 30 && code <= 37) now = { ...now, color: NAMES[code - 30]! }
    else if (code >= 90 && code <= 97) now = { ...now, color: BRIGHT[code - 90]! }
    else if (code === 38 || code === 48) {
      const isFull = codes[i + 1] === 2
      const values = codes.slice(i + 2, i + (isFull ? 5 : 3))
      if (code === 38 && values.length === (isFull ? 3 : 1)) now = { ...now, color: isFull ? hex(...values) : indexed(Math.min(255, values[0]!)) }
      i += isFull ? 4 : 2
    }
  }
  return now
}

/** A style, a link's start or end, any other sequence, a lone control character. */
const CODES = /\x1b\[([0-9;]*)m|\x1b\]8;[^;\x07\x1b]*;([^\x07\x1b]*)(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|[\x00-\x1f\x7f-\x9f]/g

/** What has no colour of its own is dim, as Claude Code draws the status bar. */
export function styled(text: string): Styled[] {
  const runs: Styled[] = []
  let pen: Pen = { isDim: false, isBold: false }
  let href = ''
  let from = 0
  const put = (to: number): void => {
    const words = text.slice(from, to)
    if (words === '') return
    const run: Styled = { text: words, ...(pen.color !== undefined && { color: pen.color }), ...((pen.isDim || (pen.color === undefined && !pen.isBold)) && { dim: true }), ...(pen.isBold && { bold: true }), ...(href !== '' && { href }) }
    const last = runs.at(-1)
    if (last && last.color === run.color && last.dim === run.dim && last.bold === run.bold && last.href === run.href) last.text += words
    else runs.push(run)
  }
  for (const found of text.matchAll(CODES)) {
    put(found.index)
    from = found.index + found[0].length
    if (found[1] !== undefined) pen = dipped(pen, found[1].split(';').map(Number))
    else if (found[2] !== undefined) href = found[2]
  }
  put(text.length)
  return runs
}

/** How many columns it takes. */
export const wideOf = (runs: readonly { text: string }[]): number => runs.reduce((n, { text }) => n + cellsIn(text), 0)
