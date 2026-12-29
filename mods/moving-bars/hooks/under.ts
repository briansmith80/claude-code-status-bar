// The status bar's own text with its bars set moving, for the place under the
// message box. Every word stays as the status bar wrote it, and only the cells
// of a bar are drawn here: so a bar always says what the number beside it says,
// and where this can't tell, the status bar's own drawing stands.

import type { Gauge } from '../types'
import { WRITTEN } from './below'
import { joined, PARTS } from './cells'
import { HIGH } from './reading'
import type { Reading } from './reading'
import { styled } from './styled'
import type { Styled } from './styled'
import type { View } from './view'

type Style = Omit<Styled, 'text'>
/**
 * One bar in the text: how many cells it has, what it says, and how the status bar draws its parts. `marker` is the cell of
 * the upright line. `fill` is null where the theme colours it, and `line` where there is none in the text.
 */
export type Spot = { kind: Gauge['kind']; width: number; used: number; marker: number | null; isOver: boolean; isHigh: boolean; fill: Style | null; track: Style; line: Style | null }
/** A row is words as they are, the cells of a bar, and that bar's number. */
type Piece = { is: 'words'; runs: Styled[] } | { is: 'cells'; spot: Spot } | { is: 'number'; spot: Spot; run: Styled }
export type Row = Piece[]

const KINDS = Object.keys(WRITTEN) as Gauge['kind'][]
const CELLS = /[█░│]+/

/** The runs from one letter of the row to another. */
function sliced(runs: readonly Styled[], from: number, to: number): Styled[] {
  const out: Styled[] = []
  let at = 0
  for (const run of runs) {
    const end = at + run.text.length
    if (end > from && at < to) out.push({ ...run, text: run.text.slice(Math.max(0, from - at), to - at) })
    at = end
  }
  return out
}
const styleAt = (runs: readonly Styled[], at: number): Style => {
  const { text: _, ...style } = sliced(runs, at, at + 1)[0] ?? { text: '' }
  return style
}

/** A line without the parts that are not wanted, each with the blanks before it. Null where nothing is left of it. */
function without(runs: Styled[], isGone: (part: string) => boolean): Styled[] | null {
  const parts = runs.map(run => run.text).join('').split(/( {2,})/)
  const gone = parts.map((part, i) => i % 2 === 0 && part !== '' && isGone(part.trim()))
  if (!gone.some(Boolean)) return runs
  const out: Styled[] = []
  let [at, hasPart] = [0, false]
  parts.forEach((part, i) => {
    const from = at
    at += part.length
    // The blanks a line starts with are its own. Others stand before a part, and go with it.
    const isKept = i % 2 === 0 ? !gone[i] : (i === 1 && parts[0] === '') || (hasPart && gone[i + 1] === false && parts[i + 1] !== '')
    if (isKept) out.push(...sliced(runs, from, at))
    if (i % 2 === 0 && part !== '' && !gone[i]) hasPart = true
  })
  return hasPart ? out : null
}

/** The text's rows. A bar that is there twice only moves the first time. A part that `isGone` says so of is left out, and a row with it where it has nothing else. */
export function rowsIn(text: string, isGone?: (part: string) => boolean): Row[] {
  const seen = new Set<string>()
  return text.split('\n').flatMap(line => {
    const all = styled(line)
    const runs = isGone === undefined ? all : without(all, isGone)
    if (runs === null) return []
    const plain = runs.map(run => run.text).join('')
    const row: Row = []
    let [at, done] = [0, 0]
    // Two blanks stand between its parts, as in `withoutBars`.
    plain.split(/( {2,})/).forEach((part, i) => {
      const from = at
      at += part.length
      const kind = i % 2 === 1 ? undefined : KINDS.find(one => WRITTEN[one].test(part))
      const cells = CELLS.exec(part)
      if (kind === undefined || cells === null || seen.has(kind)) return
      const [start, width] = [from + cells.index, cells[0].length]
      const number = /\d+(?=%)/.exec(part.slice(cells.index + width))
      if (number === null) return
      seen.add(kind)
      const used = Number(number[0])
      const marker = cells[0].indexOf('│')
      const filled = [...cells[0]].flatMap((cell, n) => (cell === '█' ? [styleAt(runs, start + n)] : []))
      const empty = cells[0].indexOf('░')
      // The status bar's own warning, and for a limit a fill that is past its line too.
      const isWarned = part.includes('▲')
      const spot: Spot = {
        kind,
        width,
        used,
        marker: marker < 0 ? null : marker,
        isOver: isWarned || (kind !== 'context' && marker >= 0 && Math.floor((used * width) / 100) > marker),
        isHigh: kind === 'context' ? isWarned : used >= HIGH,
        // Without colours there, none here.
        fill: filled.length > 0 && filled.every(({ color }) => color === undefined) ? filled[0]! : null,
        track: empty < 0 ? { dim: true } : styleAt(runs, start + empty),
        line: marker < 0 ? null : styleAt(runs, start + marker),
      }
      const digits = start + width + number.index
      row.push({ is: 'words', runs: sliced(runs, done, start) }, { is: 'cells', spot }, { is: 'words', runs: sliced(runs, start + width, digits) }, { is: 'number', spot, run: { ...styleAt(runs, digits), text: number[0] } })
      done = digits + number[0].length
    })
    row.push({ is: 'words', runs: sliced(runs, done, plain.length) })
    return [row]
  })
}

export const spotsIn = (rows: readonly Row[]): Spot[] => rows.flatMap(row => row.flatMap(piece => (piece.is === 'cells' ? [piece.spot] : [])))

/** What the text says of a bar, for whoever moves it. */
export const toldBy = ({ used, marker, width, isOver, isHigh }: Spot): Reading => ({ name: '', used, percent: `${used}%`, marker: marker === null ? null : ((marker + 0.5) / width) * 100, note: '', isOver, isHigh })

/** The cells of one bar as the status bar draws them, but to an eighth of a cell. `pace` colours a line that the text has none of. */
export function cellsOf(spot: Spot, view: View, pace: string, isPlain: boolean): Styled[] {
  const { width } = spot
  const eighths = Math.round(Math.max(0, Math.min(width, view.filled)) * 8)
  const full = Math.floor(eighths / 8)
  const marker = view.marker === null ? null : Math.min(width - 1, Math.floor(view.marker))
  const fill = (cell: number): Style => spot.fill ?? (isPlain ? {} : { color: view.colorAt(cell) })
  return joined(
    Array.from({ length: width }, (_, i): Styled => {
      if (i === marker) return { ...(spot.line ?? (isPlain ? {} : { color: pace })), text: '│' }
      if (i < full) return { ...fill(i), text: '█' }
      if (i > full || eighths % 8 === 0) return { ...spot.track, text: '░' }
      return { ...fill(i), text: PARTS[eighths % 8]! }
    }),
  )
}

/** A row with its bars as they are now. `number` is another one to say, or null for the text's own. */
export const drawnRow = (row: Row, cells: (spot: Spot) => Styled[], number: (spot: Spot) => string | null): Styled[] => row.flatMap(piece => (piece.is === 'words' ? piece.runs : piece.is === 'cells' ? cells(piece.spot) : [{ ...piece.run, text: number(piece.spot) ?? piece.run.text }]))
