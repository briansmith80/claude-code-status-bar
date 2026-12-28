// The status bar under the message box has the same three bars, and the usage
// promotion that a limit's card tells. What already stands above the box is
// taken out of it, and nothing else. The words before the bars and the lines
// after them can go up too, just as they are written.

import type { Above, Gauge, Raised } from '../types'

const STYLES = /\x1b\[[0-9;]*m/g
/** How the status bar writes each. A weekly limit for one model has its name in front (`wk:Opus`) and stays: this mod doesn't know that one. A context without its size stays too, as many a status line has a bar with a percentage. tests/moving_bars.bats in the repo holds these against the script. */
const WRITTEN: Record<Gauge['kind'], RegExp> = {
  context: /^(▲ )?(█|░|│)+ [0-9]+% of [0-9.]+[kM]$/,
  five_hour: /^5hr( \([^()]*\))? (█|░|│)+ [0-9]+%~?$/,
  seven_day: /^wk( \([^()]*\))? (█|░|│)+ [0-9]+%~?$/,
}

/** `2x usage (6d12h)`. Known by its own label, as another status line may have a `Monthly usage (3d)`. */
function isPromo(part: string, label: string): boolean {
  const name = `${label} usage`
  return part === name || (part.startsWith(`${name} (`) && /^\([^()]*\)$/.test(part.slice(name.length + 1)))
}

const isBar = (part: string): boolean => Object.values(WRITTEN).some(like => like.test(part.replace(STYLES, '')))
/** The first line with a bar on it, and where on that line the first one starts. */
function firstBar(lines: readonly string[]): { line: number; at: number } | null {
  for (const [line, text] of lines.entries()) {
    let at = 0
    for (const piece of text.split(/( {2,})/)) {
      if (isBar(piece)) return { line, at }
      at += piece.length
    }
  }
  return null
}

/** What can stand beside the bars: the words before them, and each line after theirs. Null where there are no bars to stand beside. */
export function raisedFrom(text: string): Raised | null {
  const lines = text.split('\n')
  const first = firstBar(lines)
  return first && { lead: lines[first.line]!.slice(0, first.at).trimEnd(), under: lines.slice(first.line + 1).filter(line => line.trim() !== '') }
}

/** Without what stands beside the bars. */
export function withoutRaised(text: string, kinds: readonly Above[]): string {
  const lines = text.split('\n')
  const first = firstBar(lines)
  if (first === null) return text
  if (kinds.includes('under')) lines.length = first.line + 1
  if (kinds.includes('lead')) lines[first.line] = lines[first.line]!.slice(first.at)
  return lines.join('\n')
}

/** `label` is that of the promotion, if there is one. */
export function withoutBars(text: string, kinds: readonly Above[], label?: string): string {
  const isDouble = (part: string): boolean => {
    const plain = part.replace(STYLES, '')
    return kinds.some(kind => (kind === 'promo' ? label !== undefined && isPromo(plain, label) : kind !== 'lead' && kind !== 'under' && WRITTEN[kind].test(plain)))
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
