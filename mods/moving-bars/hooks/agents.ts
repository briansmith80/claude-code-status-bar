// The rows of Claude Code's own agent list, which stands under the message box
// in a terminal and in the app's list of background tasks. Claude Code draws the
// pointer and the bullet; this is what stands after them. Nothing is read here.

import { clean, hushed, lasted } from './busy'
import { cellsIn, cutTo } from './cells'
import type { Run } from './cells'
import { size } from './reading'
import type { Theme } from './theme'

/** What is told of one agent. `tokenCount` is what its last request held and all it wrote: what is in its context. `level` is how many agents stand between it and the chat: none for one that the chat started itself. */
export type Agent = { status: string; label?: string; description?: string; name?: string; type?: string; startTime?: number; tokenCount?: number; contextWindowSize?: number; model?: string; cost?: { usd: number }; level?: number }

/** A name is no longer than this, so the numbers stay in sight. */
const NAME_WIDE = 44
const GAP = '  '
const FAMILY = /haiku|sonnet|opus|fable|mythos/i
/** `Haiku` of `claude-haiku-5-5`, or nothing where the name tells no family. */
export function familyOf(model: string | undefined): string {
  const found = FAMILY.exec(model ?? '')?.[0].toLowerCase()
  return found === undefined ? '' : found[0]!.toUpperCase() + found.slice(1)
}

type Mark = { sign: string; hue: 'ok' | 'high' }
/** One that runs has Claude Code's own bullet, and needs no second sign. */
const markOf = (status: string): Mark | null => (status === 'completed' ? { sign: '✓', hue: 'ok' } : status === 'failed' || status === 'killed' ? { sign: '✗', hue: 'high' } : null)
export const isOver = (status: string): boolean => markOf(status) !== null
/** Its latest words about itself, or what it was started for. One line. */
const nameOf = ({ label, description, name, type }: Agent): string => clean(hushed((label || description || name || type || 'task').split(/\r?\n/)[0]!)) || 'task'
const leadOf = (agent: Agent): string => `${markOf(agent.status) === null ? '' : `${markOf(agent.status)!.sign} `}${nameOf(agent)}`
/** Claude Code draws a connector before the row of an agent that another agent started, and it takes so many of the row's columns for each level. */
const STEP = 2
const inOf = ({ level = 0 }: Agent): number => STEP * Math.max(0, level)
/** Which agent started which. */
export const parentsIn = (all: readonly { id: string; parentId?: string }[]): ReadonlyMap<string, string | undefined> => new Map(all.map(({ id, parentId }) => [id, parentId]))
/** How deep an agent stands, by the agent that started it: each one that is known is a level. */
export function levelOf(parentId: string | undefined, parents: ReadonlyMap<string, string | undefined>): number {
  let level = 0
  // No line is longer than the list, whatever the list says.
  for (let at = parentId; at !== undefined && parents.has(at) && level < parents.size; at = parents.get(at)) level += 1
  return level
}
/** One width for the names of all the rows, so that their numbers stand under each other. It counts from where a top row starts. */
export const namesWide = (agents: readonly Agent[]): number => Math.min(NAME_WIDE, Math.max(8, ...agents.map(one => inOf(one) + cellsIn(leadOf(one)))))

type Dress = { theme: Theme; isPlain: boolean; hasCost: boolean }
/**
 * One row: the name, the model, how long it runs, how much is in its context, and what it cost.
 * In a narrow row the cost goes first, then the model, the context and the time, and the name is cut last.
 * `wide` and `columns` are those of a top row: one that stands further in has that much less of both.
 */
export function agentRow(agent: Agent, wide: number, top: number, { theme, isPlain, hasCost }: Dress, now: number): Run[] {
  const paint = (text: string, color: string): Run => ({ text, ...(!isPlain && { color }) })
  const dim = (text: string): Run => ({ text, dim: true })
  const mark = markOf(agent.status)
  const { startTime: from = 0, tokenCount: tokens = 0, contextWindowSize: window = 0 } = agent
  const share = window > 0 ? tokens / window : 0
  const family = familyOf(agent.model)
  const usd = agent.cost?.usd ?? 0
  // `goes` is its turn to go in a narrow row, and the order here is how they stand.
  const told: { run: Run; goes: number }[] = [
    ...(family === '' ? [] : [{ run: dim(family), goes: 1 }]),
    // Of one that is over nobody knows when it ended.
    ...(!isOver(agent.status) && from > 0 && now - from >= 1000 ? [{ run: dim(lasted(now - from)), goes: 3 }] : []),
    ...(tokens >= 1000 ? [{ run: share >= 0.8 ? paint(`${size(tokens)} ctx`, theme.high) : share >= 0.5 ? paint(`${size(tokens)} ctx`, theme.med) : dim(`${size(tokens)} ctx`), goes: 2 }] : []),
    ...(hasCost && usd >= 0.005 ? [{ run: dim(`$${usd.toFixed(2)}`), goes: 0 }] : []),
  ]
  const name = nameOf(agent)
  const columns = top - inOf(agent)
  const room = Math.max(1, wide - inOf(agent) - (mark === null ? 0 : 2))
  for (let gone = 0; gone <= 4; gone += 1) {
    const kept = told.filter(({ goes }) => goes >= gone).map(({ run }) => run)
    const lead = cutTo(name, room)
    const pad = kept.length === 0 ? '' : ' '.repeat(Math.max(0, room - cellsIn(lead)))
    const row: Run[] = [...(mark === null ? [] : [paint(`${mark.sign} `, theme[mark.hue])]), { text: `${lead}${pad}` }, ...kept.flatMap(one => [{ text: GAP }, one])]
    if (row.reduce((n, { text }) => n + cellsIn(text), 0) <= columns) return row
  }
  return [...(mark === null ? [] : [paint(`${mark.sign} `, theme[mark.hue])]), { text: cutTo(name, Math.max(1, columns - (mark === null ? 0 : 2))) }]
}
