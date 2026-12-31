// The status bar under the message box has the same three bars, and the usage
// promotion that a limit's card tells. What already stands above the box is
// taken out of it, and nothing else. All its other words can go up too, and the
// line of what Claude is doing.

import type { Above, Gauge, Raised } from '../types'

/** Colours, and the two ends of a link. */
const STYLES = /\x1b\[[0-9;]*m|\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)/g
/** How the status bar writes each. A weekly limit for one model has its name in front (`wk:Opus`). A context without its size stays too, as many a status line has a bar with a percentage. tests/moving_bars.bats in the repo holds these against the script. */
export const WRITTEN: Record<Gauge['kind'], RegExp> = {
  context: /^(▲ )?(█|░|│)+ [0-9]+% of [0-9.]+[kM]$/,
  five_hour: /^5hr( \([^()]*\))? (█|░|│)+ [0-9]+%~?$/,
  seven_day: /^wk( \([^()]*\))? (█|░|│)+ [0-9]+%~?$/,
  model_week: /^wk:[^\s█░│][^█░│]* (█|░|│)+ [0-9]+%~?$/,
}

/** `2x usage (6d12h)`. Known by its own label, as another status line may have a `Monthly usage (3d)`. */
function isPromo(part: string, label: string): boolean {
  const name = `${label} usage`
  return part === name || (part.startsWith(`${name} (`) && /^\([^()]*\)$/.test(part.slice(name.length + 1)))
}

/** What Claude is doing: a wheel or a mark and a tool's name, how often each was used, or how far the list of tasks is. */
const ACTIVITY = /^([\u2800-\u28ff▶→✗⚒] \S|\[[^\]]+ \d+\]|[█░]+ \d+\/\d+)/

/** What the status bar says beside its bars: the line of what Claude is doing, and all the others. Null where there is no bar of ours, as that is somebody else's status line. */
export function saidBy(text: string): Raised | null {
  const lines = text.split('\n')
  if (!lines.some(line => line.split(/ {2,}/).some(part => Object.values(WRITTEN).some(like => like.test(part.replace(STYLES, '')))))) return null
  // It can share a line with others, and then it is the last of them.
  let busy = ''
  const words = lines.flatMap(line => {
    if (busy !== '') return [line]
    const pieces = line.split(/( {2,})/)
    const at = pieces.findIndex((piece, i) => i % 2 === 0 && ACTIVITY.test(piece.replace(STYLES, '')))
    if (at < 0) return [line]
    busy = pieces.slice(at).join('')
    return at === 0 ? [] : [pieces.slice(0, at - 1).join('')]
  })
  return { words: words.join('\n'), busy }
}

/** How far the list of tasks is, from that line. */
export const todoOf = (busy: string): string => busy.split('  │  ').find(part => /^[█░]+ \d+\/\d+/.test(part.replace(STYLES, ''))) ?? ''

/** What stays in the status bar under the message box. */
export function leftBelow(text: string, kinds: readonly Above[], label?: string): string {
  const said = saidBy(text)
  if (said === null || !(kinds.includes('words') || kinds.includes('busy'))) return withoutBars(text, kinds, label)
  if (kinds.includes('words')) return kinds.includes('busy') ? '' : said.busy
  return withoutBars(said.words, kinds, label)
}

/** `↑ 2.33.0`, or without icons `update 2.33.0`. */
const NEWS = /^(↑|update) \d+(\.\d+)+$/

/** Which new version the status bar tells of. It stands in its text until the next time it is written. */
export const toldIn = (text: string): string | null => text.replace(STYLES, '').split(/ {2,}|\n/).find(part => NEWS.test(part))?.split(' ')[1] ?? null

/** `label` is that of the promotion, if there is one. */
export function withoutBars(text: string, kinds: readonly Above[], label?: string): string {
  const isDouble = (part: string): boolean => {
    const plain = part.replace(STYLES, '')
    return kinds.some(kind => (kind === 'promo' ? label !== undefined && isPromo(plain, label) : kind === 'news' ? NEWS.test(plain) : kind !== 'words' && kind !== 'busy' && WRITTEN[kind].test(plain)))
  }
  const lines = text.split('\n').flatMap(line => {
    // Two blanks stand between its parts: a part, the blanks after it, the next part, and so on.
    const pieces = line.split(/( {2,})/)
    const parts = pieces.flatMap((part, i) => (i % 2 === 1 ? [] : [{ part, before: pieces[i - 1] ?? '' }]))
    const left = parts.filter(({ part }) => !isDouble(part))
    if (left.length === parts.length) return [line]
    // A line with nothing else on it goes too.
    return left.every(({ part }) => part === '') ? [] : [left.map(({ part, before }, i) => (i === 0 ? '' : before) + part).join('')]
  })
  return lines.join('\n')
}
