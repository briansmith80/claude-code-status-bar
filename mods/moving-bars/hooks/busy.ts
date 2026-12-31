// What Claude is doing: what it is at now and for how long, a mark for each of
// its latest steps, and how often it used what. Heard as it happens, so nothing
// has to be read back.

import type { Busy, Card, Doing, Helper, Step, StepKind } from '../types'
import { WORDS_WIDE } from './card'
import { cellsIn, cutTo as cut, joined } from './cells'
import type { Run } from './cells'
import { styled, wideOf } from './styled'
import type { Look } from './theme'

export const IDLE: Busy = { now: [], steps: [], counts: {}, turn: null, waits: null, since: 0 }

// ---- What a call is about ----

const LONGEST = 80
export const clean = (text: string): string => text.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202f\u2066-\u2069]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, LONGEST)
const lastOf = (path: string): string => path.split(/[\\/]/).filter(one => one !== '').at(-1) ?? path
function fieldOf(input: unknown, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = (input as Record<string, unknown> | null | undefined)?.[key]
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return undefined
}
const FILE = ['file_path', 'notebook_path'] as const
/** As much of a command as the status bar shows of one. */
const COMMAND_WIDE = 30
const SECRET = 'pass(?:word|wd)?|pwd|secret|token|key|auth|credential'
const VALUE = `"[^"]*"|'[^']*'|[^\\s"']+`
/**
 * A command without what looks like a password in it: it is shown above the message box, where somebody else may read along.
 * This knows the usual ways to write one, not every way, so a command is cut short as well.
 */
export const hushed = (command: string): string =>
  command
    // `Authorization: Bearer abc`, to the end of its quotes.
    .replace(/(\bauthorization:\s*)[^"'\n]*/gi, '$1***')
    .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/g, '$1 ***')
    // `PGPASSWORD=abc`, `--token=abc` and `?api_key=abc`, then `--password abc`.
    .replace(new RegExp(`([\\w-]*(?:${SECRET})[\\w-]*=)(?:${VALUE})`, 'gi'), '$1***')
    .replace(new RegExp(`(--?[\\w-]*(?:${SECRET})[\\w-]*\\s+)(?!-)(?:${VALUE})`, 'gi'), '$1***')
    // `-u name:abc` and `https://name:abc@host`.
    .replace(/(\s-u\s+[^\s:]+:)\S+/g, '$1***')
    .replace(/(\/\/[^\s/:@]+:)[^\s/@]+@/g, '$1***@')
/** In a few words: Claude's own, where it gave some. */
export function aboutOf(input: unknown): string {
  const [file, url, command] = [fieldOf(input, ...FILE), fieldOf(input, 'url'), fieldOf(input, 'command')]
  return clean(
    fieldOf(input, 'description') ??
      (file && lastOf(file)) ??
      fieldOf(input, 'pattern', 'query') ??
      (url && url.replace(/^\w+:\/\//, '').split(/[/?#]/)[0]) ??
      fieldOf(input, 'skill', 'subject') ??
      (command && cut(clean(hushed(command)), COMMAND_WIDE)) ??
      fieldOf(input, 'path') ??
      '',
  )
}
/** `mcp__server__tool` is long, and its end says enough. */
const nameOf = (tool: string): string => clean(tool.split('__').at(-1) || tool)

const DOES: Record<string, readonly [StepKind, string]> = {
  Read: ['look', 'Reading'],
  Grep: ['look', 'Searching for'],
  Glob: ['look', 'Searching for'],
  WebFetch: ['look', 'Reading'],
  WebSearch: ['look', 'Searching the web for'],
  ToolSearch: ['look', 'Looking for a tool'],
  Edit: ['change', 'Editing'],
  MultiEdit: ['change', 'Editing'],
  NotebookEdit: ['change', 'Editing'],
  Write: ['change', 'Writing'],
  Bash: ['run', 'Running'],
  PowerShell: ['run', 'Running'],
  Skill: ['other', 'Using the skill'],
}

// ---- What happened ----

/** No more than anybody can read, in case an end is never heard. */
const MOST = 20
/** So many marks at most. */
const MARKS = 30
const FILES = 200

/** It goes on after a question. */
export const resumed = (busy: Busy, at: number): Busy => (busy.waits === null ? busy : { ...busy, waits: null, since: at })
/** A turn starts, or runs already. */
export const begun = (busy: Busy, at: number): Busy => (busy.turn !== null && busy.turn.until === null ? resumed(busy, at) : { ...busy, now: [], waits: null, since: at, turn: { from: at, until: null, steps: 0, fails: 0, files: [], isCut: false } })
/** Claude waits for the person, `why` is Claude Code's word for it. */
export const paused = (busy: Busy, why: string, at: number): Busy => (busy.waits === why ? busy : { ...busy, waits: why, since: at })
/** The end of a turn, also by Esc, which may be heard after the end itself. A tool whose end was not heard until then has none. A question stays, as an agent may ask it. */
export function stopped(busy: Busy, at: number, isCut = false): Busy {
  const { turn } = busy
  if (busy.now.length === 0 && (turn === null || (turn.until !== null && (turn.isCut || !isCut)))) return busy
  return { ...busy, now: [], turn: turn && { ...turn, until: turn.until ?? at, isCut: turn.isCut || isCut } }
}

export function started(was: Busy, { id, tool, input }: { id: string; tool: string; input: unknown }, at: number): Busy {
  // A question that is still open is not answered by the next call.
  const busy = was.turn?.until === null ? wentOn(was) : { ...begun(was, at), waits: was.waits }
  const [kind, verb] = DOES[tool] ?? (['other', 'Using'] as const)
  const name = nameOf(tool)
  const about = aboutOf(input)
  // Claude's own words for it are a sentence already.
  const says = fieldOf(input, 'description') !== undefined && about !== '' ? about : DOES[tool] ? `${verb} ${about}`.trim() : `${verb} ${name.replace(/[_-]+/g, ' ')} ${about}`.trim()
  const one: Doing = { id, name, kind, about, says, at, file: kind === 'change' ? (fieldOf(input, ...FILE) ?? null) : null }
  return { ...busy, now: [...busy.now.filter(each => each.id !== id), one].slice(-MOST) }
}
export function ended(busy: Busy, id: string, isError: boolean, at: number): Busy {
  const one = busy.now.find(each => each.id === id)
  if (one === undefined) return busy
  const { name, kind, about, file } = one
  const { turn } = busy
  const step: Step = { name, kind, about, at: one.at, ms: Math.max(0, at - one.at), isError }
  return {
    ...busy,
    now: busy.now.filter(each => each !== one),
    since: at,
    steps: [...busy.steps, step].slice(-MARKS),
    counts: { ...busy.counts, [name]: (busy.counts[name] ?? 0) + 1 },
    turn: turn && { ...turn, steps: turn.steps + 1, fails: turn.fails + (isError ? 1 : 0), files: file === null || isError || turn.files.includes(file) ? turn.files : [...turn.files, file].slice(-FILES) },
  }
}
/** The person said no, so the call never ran. Mostly that is the end of the turn, which Claude Code then calls an answer like any other. */
export function refused(busy: Busy, id: string, at: number): Busy {
  if (!busy.now.some(each => each.id === id)) return busy
  return { ...busy, now: busy.now.filter(each => each.id !== id), since: at, turn: busy.turn && { ...busy.turn, isCut: true } }
}
/** Unless Claude says or does something after it. */
export const wentOn = (busy: Busy): Busy => (busy.turn?.until === null && busy.turn.isCut ? { ...busy, turn: { ...busy.turn, isCut: false } } : busy)
/** The parts of the status bar's own line about it. Its counts are the end of one: `[Bash 22 · Edit 9]`, or `→ Read main.ts  [Bash 22 · Edit 9]`. Where room was short ` …` comes after it. */
const COUNTS = /(^|^→ .*  )\[([^[\]]+ \d+)\](?: …)?$/
const partsOf = (line: string): { part: string; plain: string }[] => line.split('  │  ').map(part => ({ part, plain: part.replace(/\x1b\[[0-9;]*m/g, '') }))
/** What the status bar counted, also before anything was heard here. */
export function countsIn(line: string): Record<string, number> {
  const list = partsOf(line).flatMap(({ plain }) => COUNTS.exec(plain)?.[2] ?? [])[0] ?? ''
  const counts: Record<string, number> = {}
  for (const [, tool, times] of list.matchAll(/([^·\s][^·]*?) (\d+)(?= ·|$)/g)) counts[nameOf(tool!)] = (counts[nameOf(tool!)] ?? 0) + Number(times)
  return counts
}

/** It counts since the chat began, so where it knows of more, it is right. */
export function recounted(busy: Busy, counts: Record<string, number>): Busy {
  const more = Object.entries(counts).filter(([name, times]) => times > (busy.counts[name] ?? 0))
  return more.length === 0 ? busy : { ...busy, counts: { ...busy.counts, ...Object.fromEntries(more) } }
}
/** That line without its counts. */
export const uncounted = (line: string): string => partsOf(line).flatMap(({ part, plain }) => (!COUNTS.test(plain) ? [part] : COUNTS.exec(plain)![1] === '' ? [] : [part.replace(/  (?:\x1b\[[0-9;]*m)*\[[^[\]]+ \d+\](?=(?:\x1b\[[0-9;]*m| …)*$)/, '')])).join('  │  ')

/** `4s`, `2m5s`, `1h3m`. */
export function lasted(ms: number): string {
  const s = Math.floor(ms / 1000)
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60}s` : `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m`
}

// ---- The row ----

/** Less than this is not worth a number. */
const QUICK_MS = 2000
/** From here on it takes long. */
const LONG_MS = 30_000
const TURNS = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
const GAP = 3
/** A mark is as high as its step took long: under so many seconds each. */
const HIGHER = [1, 3, 8, 20, 60, 180, 600]
const HEIGHTS = '▁▂▃▄▅▆▇█'
const heightOf = (ms: number): string => HEIGHTS[HIGHER.filter(s => ms >= s * 1000).length]!
const FAILED = '✗'
const WAITS: Record<string, string> = { 'permission prompt': 'Waiting for your OK', 'sandbox request': 'Waiting for your OK', 'worker request': 'Waiting for your OK' }
const isHelper = ({ name }: { name: string }): boolean => name === 'Agent' || name === 'Task'

type Scene = { busy: Busy; helpers: readonly Helper[]; todo: string; columns: number; look: Look; hasCounts: boolean; isPlain: boolean; isStill: boolean }
/** `marks` are the steps the row has a mark for, from the column `left` on. The last ones may still run. */
type Row = { runs: Run[]; left: number; marks: (Step | Doing)[] }

const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`

/** The left part takes what the right part leaves, whose size hangs on the window alone: so it stands still while the words change. */
export function rowAt({ busy, helpers, todo, columns, look: { theme }, hasCounts, isPlain, isStill }: Scene, now: number): Row {
  const paint = (text: string, color: string, isBold = false): Run => ({ text, ...(!isPlain && { color }), ...(isBold && { bold: true }) })
  const dim = (text: string): Run => ({ text, dim: true })
  const hue: Record<StepKind, string> = theme.ramp === null ? { look: theme.ok, change: theme.ok, run: theme.ok, other: theme.ok } : { look: 'cyan', change: theme.ok, run: theme.med, other: theme.pace }
  const { turn, waits } = busy
  const running = busy.now.filter(one => helpers.length === 0 || !isHelper(one))
  // One that has a row in Claude Code's own list is told there, and not here as well.
  const loud = helpers.filter(({ isListed }) => !isListed)
  const calls = busy.now.filter(isHelper)
  const isOn = turn !== null && turn.until === null

  // ---- On the right: the marks and the counts ----

  const all = [...busy.steps, ...running]
  const often = Object.entries(hasCounts ? busy.counts : {}).sort(([, a], [, b]) => b - a)
  const countsOf = (n: number): Run[] => (n === 0 || often.length === 0 ? [] : [dim(often.slice(0, n).map(([name, times]) => `${name} ${times}`).join(' · '))])
  const markOf = (one: Step | Doing): Run => {
    if (!('ms' in one)) return { text: heightOf(now - one.at), bold: true }
    if (one.isError) return turn !== null && one.at >= turn.from ? paint(FAILED, theme.high, true) : dim(FAILED)
    // Those of an earlier turn are grey.
    return turn !== null && one.at >= turn.from ? paint(heightOf(one.ms), hue[one.kind]) : dim(heightOf(one.ms))
  }
  const most = Math.floor(columns * 0.5)
  const [marks, counts] = ([[MARKS, 4], [MARKS, 3], [MARKS, 2], [20, 2], [20, 1], [12, 1], [12, 0], [8, 0]] as const).map(([m, n]) => [all.slice(-m), countsOf(n), m] as const).find(([some, words, m]) => (some.length === 0 ? 0 : m) + (some.length > 0 && words.length > 0 ? GAP : 0) + wideOf(words) <= most) ?? [[], []]
  const right: Run[] = [...marks.map(markOf), ...(marks.length > 0 && counts.length > 0 ? [{ text: ' '.repeat(GAP) }] : []), ...counts]

  // ---- On the left: what goes on ----

  // Red is for what failed, and nothing green ticks.
  const timed = (ms: number, isCalm = false): Run[] => (ms < QUICK_MS ? [] : [isCalm || ms < LONG_MS ? dim(` ${lasted(ms)}`) : paint(` ${lasted(ms)}`, theme.med)])
  const wheel = paint(`${[...TURNS][isStill ? 0 : Math.floor(now / 1000) % TURNS.length]!} `, theme.ok)
  /** With so many letters for the words. */
  const doing = (letters: number): Run[] => {
    const last = running.at(-1)
    // Which one of several it asks about, nobody says.
    if (waits !== null) return [paint('? ', theme.med, true), paint(WAITS[waits] ?? 'Waiting for you', theme.med, true), ...(running.length !== 1 || waits === 'worker request' ? [] : [dim(`: ${cut(running[0]!.says, letters)}`)]), ...timed(now - busy.since, true)]
    if (last !== undefined) return [wheel, { text: cut(last.says, letters) }, ...timed(now - last.at), ...(running.length > 1 ? [dim(` and ${running.length - 1} more`)] : [])]
    if (isOn && loud.length > 0) return []
    // Its call is not answered yet: Claude does nothing but wait for it.
    if (isOn && helpers.length > 0 && calls.length > 0) return [wheel, dim(calls.length === 1 ? 'Waiting for the agent' : 'Waiting for the agents'), ...timed(now - Math.min(...calls.map(({ at }) => at)), true)]
    if (isOn) return [wheel, dim('Thinking'), ...timed(now - busy.since, true)]
    if (turn === null || turn.until === null) return []
    if (turn.steps === 0) return [turn.isCut ? paint('■ ', theme.med) : paint('✓ ', theme.ok), { text: turn.isCut ? 'Stopped' : 'Answered' }, dim(` ${turn.isCut ? 'after' : 'in'} ${lasted(turn.until - turn.from)}`)]
    return [turn.isCut ? paint('■ ', theme.med) : paint('✓ ', theme.ok), { text: `${turn.isCut ? 'Stopped after ' : ''}${count(turn.steps, 'step')}` }, dim(` in ${lasted(turn.until - turn.from)}`), ...(turn.files.length > 0 ? [dim(' · '), { text: count(turn.files.length, 'file') }, dim(' changed')] : []), ...(turn.fails > 0 ? [dim(' · '), paint(`${turn.fails} failed`, theme.high)] : [])]
  }
  const first = loud[0]
  const others = (letters: number): Run[][] => [
    ...(first === undefined ? [] : [[paint('⚒ ', theme.med), { text: loud.length === 1 ? cut(first.about, Math.min(letters, 40)) : count(loud.length, 'agent') }, ...timed(now - Math.min(...loud.map(({ at }) => at)), true)]]),
    ...(todo === '' ? [] : [styled(todo).map(({ href: _, ...run }) => (isPlain ? { text: run.text } : run))]),
  ]
  const room = columns - (right.length === 0 ? 0 : wideOf(right) + GAP)
  const leftOf = (letters: number, n: number): Run[] => [doing(letters), ...others(letters).slice(0, n)].filter(runs => runs.length > 0).flatMap((runs, i) => (i === 0 ? runs : [{ text: ' '.repeat(GAP) }, ...runs]))
  // Everything with its words cut short, then without the tasks, then without the agents, unless they are all there is.
  for (const [n, least] of [[2, 16], [1, doing(1).length > 0 ? 14 : 1], [0, 1]] as const) {
    for (let letters = LONGEST; letters >= least; letters -= letters > 40 ? 8 : 1) {
      const left = leftOf(letters, n)
      if (wideOf(left) > room || (n === 0 && left.length === 0 && loud.length > 0)) continue
      const from = columns - wideOf(right)
      return { runs: joined([...left, ...(right.length === 0 ? [] : [{ text: ' '.repeat(from - wideOf(left)) }, ...right])]), left: from, marks }
    }
  }
  return { runs: joined(right), left: 0, marks }
}
export const busyRow = (scene: Scene, now: number): Run[] => rowAt(scene, now).runs

// ---- The card of a mark ----

/** Two lines of it at most. */
function wrapped(text: string): string[] {
  const lines = ['']
  for (const word of text.split(' ')) {
    const line = lines.at(-1)!
    if (line !== '' && cellsIn(line) + 1 + cellsIn(word) > WORDS_WIDE) lines.push(word)
    else lines[lines.length - 1] = line === '' ? word : `${line} ${word}`
  }
  const [first = '', ...rest] = lines
  return [cut(first, WORDS_WIDE), ...(rest.length === 0 ? [] : [cut(rest.join(' '), WORDS_WIDE)])]
}
/** What the mark in that column stands for, if there is one. */
export function markCard(scene: Scene, x: number, now: number): Card | null {
  const { left, marks } = rowAt(scene, now)
  const one = marks[x - left]
  if (one === undefined) return null
  const isDone = 'ms' in one
  const ago = isDone ? now - one.at - one.ms : 0
  const when = ago < 5000 ? 'just now' : `${lasted(ago).replace(/(\d+m)\d+s$/, '$1')} ago`
  return {
    title: one.name,
    percent: isDone ? (one.ms < 1000 ? '<1s' : lasted(one.ms)) : lasted(now - one.at),
    isHigh: isDone && one.isError,
    lines: [...(one.about === '' ? [] : wrapped(one.about).map(text => ({ text, isAlarm: false }))), !isDone ? { text: 'Still running', isAlarm: false } : one.isError ? { text: `▲ Failed ${when}`, isAlarm: true } : { text: `Done ${when}`, isAlarm: false }],
    note: null,
    bonus: null,
    left: x,
    columns: scene.columns,
  }
}
