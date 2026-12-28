// What Claude is doing: the tools that run, the last one that was done, and how
// often each was used. Heard as it happens, so nothing has to be read back.

import type { Busy, Doing, Helper } from '../types'
import { joined } from './cells'
import type { Run } from './cells'
import { styled, wideOf } from './styled'
import type { Look } from './theme'

export const IDLE: Busy = { now: [], last: null, counts: {} }

const LONGEST = 80
const clean = (text: string): string => text.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202f\u2066-\u2069]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, LONGEST)
const nameOnly = (path: string): string => path.split(/[\\/]/).filter(one => one !== '').at(-1) ?? path
/** What a call is about, in a few words: Claude's own, where it gave some. */
export function aboutOf(input: unknown): string {
  const of = (key: string): string | undefined => {
    const value = (input as Record<string, unknown> | null | undefined)?.[key]
    return typeof value === 'string' && value.trim() !== '' ? value : undefined
  }
  const file = of('file_path') ?? of('notebook_path')
  const url = of('url')
  return clean(of('description') ?? (file && nameOnly(file)) ?? of('pattern') ?? of('query') ?? (url && url.replace(/^\w+:\/\//, '').split(/[/?#]/)[0]) ?? of('skill') ?? of('subject') ?? of('command') ?? of('path') ?? '')
}
/** `mcp__server__tool` is long, and its end says enough. */
const nameOf = (tool: string): string => clean(tool.split('__').at(-1) || tool)

/** No more than anybody can read, in case an end is never heard. */
const MOST = 20
export const started = (busy: Busy, { id, tool, input }: { id: string; tool: string; input: unknown }, at: number): Busy => ({ ...busy, now: [...busy.now.filter(one => one.id !== id), { id, name: nameOf(tool), about: aboutOf(input), at }].slice(-MOST) })
export function ended(busy: Busy, id: string, isError: boolean, at: number): Busy {
  const one = busy.now.find(each => each.id === id)
  if (one === undefined) return busy
  return { now: busy.now.filter(each => each !== one), last: { ...one, ms: Math.max(0, at - one.at), isError, endedAt: at }, counts: { ...busy.counts, [one.name]: (busy.counts[one.name] ?? 0) + 1 } }
}

/** `4s`, `2m5s`, `1h3m`. */
export function lasted(ms: number): string {
  const s = Math.floor(ms / 1000)
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60}s` : `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m`
}

/** Less than this is not worth a number. */
const QUICK_MS = 2000
/** From here on it takes long, and from here very long. */
const [LONG_MS, STUCK_MS] = [30_000, 120_000]
/** How long the last one stays when nothing follows. */
const STAYS_MS = 5 * 60_000
const TURNS = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
const GAP = 3
const LEAST = 12
const isHelper = ({ name }: Doing): boolean => name === 'Agent' || name === 'Task'

type Scene = { busy: Busy; helpers: readonly Helper[]; todo: string; columns: number; look: Look; isPlain: boolean; isStill: boolean }
/** One row: what runs and what was done on the left, how often on the right. The counts go first when room is short, then the words get shorter. */
export function busyRow({ busy, helpers, todo, columns, look: { theme }, isPlain, isStill }: Scene, now: number): Run[] {
  const paint = (text: string, color: string): Run => (isPlain ? { text } : { text, color })
  const dim = (text: string): Run => ({ text, dim: true })
  const heat = (ms: number): string => (ms < LONG_MS ? theme.ok : ms < STUCK_MS ? theme.med : theme.high)
  const timed = (ms: number): Run[] => (ms < QUICK_MS ? [] : [dim(' '), paint(lasted(ms), heat(ms))])

  const running = busy.now.filter(one => helpers.length === 0 || !isHelper(one))
  const { last } = busy
  /** With so many letters for what each is about. */
  const doing = (most: number): Run[] => {
    const about = (text: string): Run[] => (text === '' || most < LEAST ? [] : [dim(` ${[...text].length > most ? `${[...text].slice(0, most - 1).join('')}…` : text}`)])
    if (running.length > 0) {
      const shown = running.slice(-2)
      const rest = running.length - shown.length
      const turn = [...TURNS][isStill ? 0 : Math.floor(now / 1000) % TURNS.length]!
      return [paint(`${turn} `, theme.ok), ...shown.flatMap((one, i) => [...(i > 0 ? [dim(', ')] : []), { text: one.name }, ...about(one.about), ...timed(now - one.at)]), ...(rest > 0 ? [dim(` and ${rest} more`)] : [])]
    }
    if (last === null || now - last.endedAt >= STAYS_MS || (helpers.length > 0 && isHelper(last))) return []
    return [last.isError ? paint('✗ ', theme.high) : paint('✓ ', theme.ok), dim(last.name), ...about(last.about), ...(last.isError ? [paint(' failed', theme.high)] : last.ms < QUICK_MS ? [] : [dim(` ${lasted(last.ms)}`)])]
  }
  const first = helpers[0]
  const others: Run[][] = [
    ...(first === undefined ? [] : [[paint('⚒ ', theme.med), { text: helpers.length === 1 ? first.about : `${helpers.length} agents` }, ...timed(now - Math.min(...helpers.map(({ at }) => at)))]]),
    ...(todo === '' ? [] : [styled(todo).map(({ href: _, ...run }) => (isPlain ? { text: run.text } : run))]),
  ]
  const often = Object.entries(busy.counts).sort(([, a], [, b]) => b - a)
  const counts = (n: number): Run[] => (n === 0 ? [] : [dim(often.slice(0, n).map(([name, times]) => `${name} ${times}`).join(' · '))])

  const leftOf = (most: number, some: Run[][]): Run[] => [doing(most), ...some].filter(runs => runs.length > 0).flatMap((runs, i) => (i === 0 ? runs : [{ text: ' '.repeat(GAP) }, ...runs]))
  const put = (left: Run[], right: Run[]): Run[] | null => {
    const [a, b] = [wideOf(left), wideOf(right)]
    if (a + b + (a > 0 && b > 0 ? GAP : 0) > columns) return null
    return joined(b === 0 ? left : [...left, { text: ' '.repeat(columns - a - b) }, ...right])
  }
  for (let n = Math.min(4, often.length); n >= 0; n -= 1) {
    const row = put(leftOf(LONGEST, others), counts(n))
    if (row !== null) return row
  }
  for (const some of [others, others.slice(0, 1), []]) {
    for (let most = LONGEST; most >= LEAST - 1; most -= 1) {
      const row = put(leftOf(most, some), [])
      if (row !== null) return row
    }
  }
  return []
}
