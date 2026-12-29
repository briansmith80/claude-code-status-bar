// The status bar's own words in the row under the moving bars: where you are on
// the left, what the chat has used and a limit without a bar on the right. In a
// narrow window the folder gets short first, then the least needed goes, one at a
// time. What the chat has used is told in the panel too.

import { cutTo } from './cells'
import { GAP } from './view'
import { styled, wideOf } from './styled'
import type { Styled } from './styled'

type Kind = 'model' | 'effort' | 'fast' | 'status' | 'place' | 'lines' | 'repo' | 'tokens' | 'time' | 'cost' | 'rate' | 'limit' | 'promo' | 'update' | 'other'
export type Part = { kind: Kind; runs: Styled[] }

/** How the status bar writes them. What is none of these is `other`, and stays with the folder. */
const LIKE: readonly (readonly [Kind, RegExp])[] = [
  ['status', /^\S* ?Claude: /],
  // Without its icon it is known by its name.
  ['model', /^(◆ |(Claude |Opus|Sonnet|Haiku|Fable|Mythos)\b)/],
  ['effort', /^eff:/],
  ['fast', /^\S* ?fast$/],
  // One that has no bar above: the limit of a single model, or one there was no room for.
  ['limit', /(█|░|│)+ \d+%/],
  ['promo', / usage( \([^()]*\))?$/],
  // In a narrow window the status bar has only the folder's own name, too.
  ['place', /^(\S )?(~|\/|[A-Za-z]:[\\/])| on (\S )?\S+$/],
  ['lines', /^\S* ?\+\d+ -\d+$/],
  ['repo', /stash:\d|\d dirty$|^[↓↑]\d+( ↑\d+)?$/],
  ['tokens', / in .+ out$/],
  ['rate', /^\$[\d.,]+\/hr$/],
  ['cost', /^\$[\d.,]+$/],
  ['time', /^(\S ?)?(\d+h)?\d+m$/],
  ['update', /^(↑ |update )/],
]
/** How one kind is written there. */
export const likeOf = (kind: Kind): RegExp => LIKE.find(([one]) => one === kind)![1]
const OF_CHAT: readonly Kind[] = ['tokens', 'time', 'cost', 'rate']
/** Whether a part of a line tells what the chat has used. */
export const isOfChat = (words: string): boolean => OF_CHAT.includes(LIKE.find(([, like]) => like.test(words))?.[0] ?? 'other')
const ON_THE_RIGHT: readonly Kind[] = ['limit', 'promo', ...OF_CHAT]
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

/** `lead` can stand beside the bars, the rest under them. What is like one of `gone` is in none of them, nor what the chat has used without `hasChat`. */
export function sorted(text: string, gone: readonly RegExp[] = [], hasChat = true): { lead: Part[]; left: Part[]; right: Part[] } {
  const all = text
    .split('\n')
    .flatMap(partsIn)
    .filter(({ kind, runs }) => (hasChat || !OF_CHAT.includes(kind)) && !gone.some(like => like.test(plain(runs))))
  const of = (kinds: readonly Kind[]): Part[] => all.filter(({ kind }) => kinds.includes(kind))
  return { lead: of(BESIDE_BARS), left: all.filter(({ kind }) => !BESIDE_BARS.includes(kind) && !ON_THE_RIGHT.includes(kind)), right: of(ON_THE_RIGHT) }
}

/** What the status bar says of the chat, as it writes it. Each is null where it says nothing. */
export type Chat = { time: string | null; cost: string | null; rate: string | null; out: string | null }
export function chatIn(text: string): Chat {
  const all = text.split('\n').flatMap(partsIn)
  const find = (kind: Kind, like: RegExp): string | null => like.exec(plain(all.find(one => one.kind === kind)?.runs ?? []))?.[1] ?? null
  return { time: find('time', /((?:\d+h)?\d+m)$/), cost: find('cost', /(.+)/), rate: find('rate', /(.+)\/hr$/), out: find('tokens', / in (.+) out$/) }
}

/** Side by side, with the gap that the bars have too. */
export const sideBySide = (parts: readonly Part[]): Styled[] => parts.flatMap(({ runs }, i) => (i === 0 ? runs : [{ text: ' '.repeat(GAP) }, ...runs]))

type Shorter = (part: Part) => Part
const splitPlace = ({ runs: [first, ...rest] }: Part): [path: string, branch: string] => {
  // Without colours the branch is in the same run, and has slashes of its own.
  const cut = rest.length === 0 ? (/^(.*?)( on .*)$/.exec(first?.text ?? '') ?? undefined) : undefined
  return [cut?.[1] ?? first?.text ?? '', cut?.[2] ?? '']
}
const withPath = (part: Part, path: string): Part => ({ ...part, runs: part.runs.map((run, i) => (i === 0 ? { ...run, text: path + splitPlace(part)[1] } : run)) })
/** Only the folder's own name of where it is. */
const nameOnly: Shorter = part => {
  const [path] = splitPlace(part)
  const name = path.split(/[\\/]/).filter(one => one !== '').at(-1)
  return name === undefined || /^[A-Za-z]:$/.test(name) ? part : withPath(part, name)
}
/** And not all of that. */
const NAME_WIDE = 14
const cutName: Shorter = part => withPath(part, cutTo(splitPlace(part)[0], NAME_WIDE))
/** `wk 40%`, without its bar and its time. The context has no name of its own there. */
const numberOnly: Shorter = part => {
  const words = plain(part.runs)
  const percent = / \d+%/.exec(words)?.[0]
  if (percent === undefined) return part
  const name = /^(5hr|wk(?::.*?)?)(?= \(\S+\) [█░│]| [█░│])/.exec(words)?.[1] ?? 'ctx'
  return { ...part, runs: [{ text: name, dim: true }, { ...part.runs.findLast(({ text }) => /\d%/.test(text))!, text: percent }] }
}

/** What the chat has used is no alarm, and where the folder lies is the same all day: so they are grey, and the folder's own name is not. */
function calmed(part: Part): Part {
  if (OF_CHAT.includes(part.kind)) return { ...part, runs: [{ text: plain(part.runs), dim: true }] }
  if (part.kind !== 'place') return part
  const [path] = splitPlace(part)
  const name = path.search(/[^\\/]+[\\/]*$/)
  const [first, ...rest] = part.runs
  return name <= 0 || first === undefined ? part : { ...part, runs: [{ text: first.text.slice(0, name), dim: true }, { ...first, text: first.text.slice(name) }, ...rest] }
}

/** What happens when room is short, one after the other: a part gets shorter, or goes. The first of these is missed the least. */
const STEPS: readonly (readonly [Kind, Shorter?])[] = [['place', nameOnly], ['update'], ['rate'], ['time'], ['tokens'], ['limit', numberOnly], ['fast'], ['effort'], ['repo'], ['lines'], ['cost'], ['place', cutName], ['other'], ['promo'], ['model'], ['place'], ['limit']]

/** One row of so many columns, the right part at its end. */
export function wordsRow(left: readonly Part[], right: readonly Part[], columns: number): Styled[] {
  let some = [...left.map(part => ({ part, isRight: false })), ...right.map(part => ({ part, isRight: true }))]
  const side = (isRight: boolean): Styled[] => sideBySide(some.filter(one => one.isRight === isRight).map(({ part }) => calmed(part)))
  const isTooWide = (): boolean => {
    const [a, b] = [wideOf(side(false)), wideOf(side(true))]
    return a + b + (a > 0 && b > 0 ? GAP : 0) > columns
  }
  for (const [kind, shorter] of STEPS) {
    if (shorter !== undefined) {
      if (isTooWide()) some = some.map(one => (one.part.kind === kind ? { ...one, part: shorter(one.part) } : one))
      continue
    }
    // The last one of a kind first. Something always stays, and is cut by whoever draws it.
    for (let i = some.length - 1; i >= 0 && some.length > 1 && isTooWide(); i -= 1) if (some[i]!.part.kind === kind) some = some.filter((_, n) => n !== i)
  }
  const [a, b] = [side(false), side(true)]
  if (b.length === 0) return a
  return [...a, { text: ' '.repeat(Math.max(0, columns - wideOf(a) - wideOf(b))) }, ...b]
}
