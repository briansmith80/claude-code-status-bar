// The status bar's own words in the row under the moving bars: where you are on
// the left, what the chat has used on the right. In a narrow window the folder
// gets short first, then the least needed goes, one at a time.

import { GAP } from './view'
import { styled, wideOf } from './styled'
import type { Styled } from './styled'

type Kind = 'model' | 'effort' | 'fast' | 'status' | 'place' | 'lines' | 'repo' | 'tokens' | 'time' | 'cost' | 'rate' | 'limit' | 'promo' | 'update' | 'other'
export type Part = { kind: Kind; runs: Styled[] }

/** How the status bar writes them. What is none of these is `other`, and stays with the folder. */
const LIKE: readonly (readonly [Kind, RegExp])[] = [
  ['model', /^◆ /],
  ['effort', /^eff:/],
  ['fast', /^\S* ?fast$/],
  ['status', /^\S* ?Claude: /],
  // One that has no bar above: the limit of a single model, or one there was no room for.
  ['limit', /(█|░|│)+ \d+%/],
  ['promo', / usage( \([^()]*\))?$/],
  ['place', /^(~|\/|[A-Za-z]:[\\/])/],
  ['lines', /^\S* ?\+\d+ -\d+$/],
  ['repo', /stash:\d|\d dirty$|^[↓↑]\d+( ↑\d+)?$/],
  ['tokens', / in .+ out$/],
  ['rate', /^\$[\d.,]+\/hr$/],
  ['cost', /^\$[\d.,]+$/],
  ['time', /^(\S ?)?(\d+h)?\d+m$/],
  ['update', /^(↑ |update )/],
]
/** What goes first when room is short: the highest number. */
const GOES: Record<Kind, number> = { status: 0, place: 1, model: 2, limit: 3, cost: 4, lines: 5, repo: 6, other: 6, effort: 7, fast: 7, promo: 7, tokens: 8, time: 9, rate: 10, update: 11 }
const ON_THE_RIGHT: readonly Kind[] = ['limit', 'promo', 'tokens', 'time', 'cost', 'rate']
const BESIDE_BARS: readonly Kind[] = ['model', 'effort', 'fast']

const plain = (runs: readonly Styled[]): string => runs.map(({ text }) => text).join('')

/** The parts of a line, which two blanks keep apart. */
function partsIn(line: string): Part[] {
  const all: Styled[][] = [[]]
  for (const run of styled(line)) {
    run.text.split(/ {2,}/).forEach((text, i) => {
      if (i > 0) all.push([])
      if (text !== '') all.at(-1)!.push({ ...run, text })
    })
  }
  return all
    .filter(runs => plain(runs).trim() !== '')
    .map(runs => {
      const words = plain(runs)
      return { kind: LIKE.find(([, like]) => like.test(words))?.[0] ?? 'other', runs }
    })
}

/** `lead` can stand beside the bars, the rest under them. */
export function sorted(text: string): { lead: Part[]; left: Part[]; right: Part[] } {
  const all = text.split('\n').flatMap(partsIn)
  const of = (kinds: readonly Kind[]): Part[] => all.filter(({ kind }) => kinds.includes(kind))
  return { lead: of(BESIDE_BARS), left: all.filter(({ kind }) => !BESIDE_BARS.includes(kind) && !ON_THE_RIGHT.includes(kind)), right: of(ON_THE_RIGHT) }
}

/** Side by side, with the gap that the bars have too. */
export const sideBySide = (parts: readonly Part[]): Styled[] => parts.flatMap(({ runs }, i) => (i === 0 ? runs : [{ text: ' '.repeat(GAP) }, ...runs]))

/** Only the folder's own name of where it is. Without colours the branch is in the same run, and has slashes of its own. */
function shortened(part: Part): Part {
  const [first, ...rest] = part.runs
  const [, path = '', branch = ''] = (rest.length === 0 && /^(.*?)( on .*)$/.exec(first?.text ?? '')) || [null, first?.text]
  const name = path.split(/[\\/]/).filter(one => one !== '').at(-1)
  return first === undefined || name === undefined || /^[A-Za-z]:$/.test(name) ? part : { ...part, runs: [{ ...first, text: name + branch }, ...rest] }
}

/** One row of so many columns, the right part at its end. */
export function wordsRow(left: readonly Part[], right: readonly Part[], columns: number): Styled[] {
  let some = [...left.map(part => ({ part, isRight: false })), ...right.map(part => ({ part, isRight: true }))]
  const side = (isRight: boolean): Styled[] => sideBySide(some.filter(one => one.isRight === isRight).map(({ part }) => part))
  const isTooWide = (): boolean => {
    const [a, b] = [wideOf(side(false)), wideOf(side(true))]
    return a + b + (a > 0 && b > 0 ? GAP : 0) > columns
  }
  if (isTooWide()) some = some.map(one => (one.part.kind === 'place' ? { ...one, part: shortened(one.part) } : one))
  while (some.length > 1 && isTooWide()) {
    const first = Math.max(...some.map(({ part }) => GOES[part.kind]))
    const i = some.findLastIndex(({ part }) => GOES[part.kind] === first)
    some = some.filter((_, n) => n !== i)
  }
  const [a, b] = [side(false), side(true)]
  if (b.length === 0) return a
  return [...a, { text: ' '.repeat(Math.max(0, columns - wideOf(a) - wideOf(b))) }, ...b]
}
