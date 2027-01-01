// What Claude does, in one row. On the left what runs now and for how long, what
// fails again and again, and once it is done where the time went and how long the
// chat stays warm. On the right a mark for each step, and what came of them all.
// Heard as it happens, so nothing has to be read back.

import type { Busy, Card, Doing, Helper, Spent, Step, Turn, Warmth } from '../types'
import { timeOf, WORDS_WIDE } from './card'
import { cellsIn, cutTo as cut, joined } from './cells'
import type { Run } from './cells'
import { size } from './reading'
import { styled, wideOf } from './styled'
import type { Look } from './theme'

export const IDLE: Busy = { now: [], steps: [], known: {}, turn: null, waits: null, since: 0 }
const NEW: Turn = { from: 0, until: null, steps: 0, runs: 0, files: [], isCut: false, spent: {}, at: 0 }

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
// Also where its quotes are never closed.
const VALUE = `"[^"]*"?|'[^']*'?|[^\\s"']+`
/** Nothing further on is ever shown, and a long command takes long to look through. */
const LOOKED_AT = 2000
// Each name is looked at once, from its start: from every letter of it, a very long one would take seconds.
const NAMED = new RegExp(`(?<![\\w-])(?=[\\w-]*?(?:${SECRET}))([\\w-]+\\s*[:=]\\s*)(?:${VALUE})`, 'gi')
const OPTION = new RegExp(`(?<![\\w-])(?=\\w*-[\\w-]*?(?:${SECRET}))([\\w-]+\\s+)(?!-)(?:${VALUE})`, 'gi')
/**
 * A command without what looks like a password in it: it is shown above the message box, where somebody else may read along.
 * This knows the usual ways to write one, not every way, so a command is cut short as well.
 */
export const hushed = (command: string): string =>
  command
    .slice(0, LOOKED_AT)
    // `Authorization: Bearer abc`, to the end of its quotes.
    .replace(/(\bauthorization:\s*)[^"'\n]*/gi, '$1***')
    .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/g, '$1 ***')
    // `PGPASSWORD=abc`, `$env:TOKEN = 'abc'`, `X-Api-Key: abc`, `--token=abc` and `?api_key=abc`, then `--password abc`.
    .replace(NAMED, '$1***')
    .replace(OPTION, '$1***')
    // `sshpass -p abc` and `mysql -pabc`.
    .replace(new RegExp(`(\\bsshpass\\s+-p\\s*)(?:${VALUE})`, 'g'), '$1***')
    .replace(new RegExp(`(\\bmysql\\w*\\s(?:[^|;&]*\\s)?-p)(?:${VALUE})`, 'g'), '$1***')
    // `-u name:abc`, `https://name:abc@host` and `https://abc@host`.
    .replace(/(\s(?:-u|--user)[\s=]+[^\s:]+:)\S+/g, '$1***')
    .replace(/(\/\/[^\s/:@]+:)[^\s/@]+@/g, '$1***@')
    .replace(/(\/\/)[^\s/:@]+@/g, '$1***@')
    // The keys that are known by how they begin.
    .replace(/\b(?:gh[pousr]_|github_pat_|sk-|xox[abeprs]-|AKIA)[\w-]{6,}/g, '***')
const GOES_THERE = /^\s*(?:cd|pushd|Set-Location)\s+(?:"[^"]*"|'[^']*'|[^\s;&]+)\s*(?:&&|;|\n)\s*/i
const SHORTENS = /\s*(?:2>&1|\|\s*(?:tail|head|Select-Object)\b[^|;&]*)\s*$/i
const unshortened = (command: string): string => {
  let is = command
  while (SHORTENS.test(is)) is = is.replace(SHORTENS, '')
  return is
}
/** The command itself, to be shown: without its secrets, the way to its folder and what only shortens its output. So `cd app && npm test | tail -5` is `npm test`. */
export function essenceOf(command: string): string {
  // Its secrets first: a cut inside of quotes would leave one that can't be told any more.
  const safe = hushed(command)
  let is = safe
  while (GOES_THERE.test(is)) is = is.replace(GOES_THERE, '')
  is = unshortened(is)
  return is.trim() === '' ? safe : is.trim()
}
/** In a few words. */
export function aboutOf(input: unknown): string {
  const [file, url, command] = [fieldOf(input, ...FILE), fieldOf(input, 'url'), fieldOf(input, 'command')]
  return clean(
    (command && cut(clean(essenceOf(command)), COMMAND_WIDE)) ??
      fieldOf(input, 'description') ??
      (file && lastOf(file)) ??
      fieldOf(input, 'pattern', 'query') ??
      (url && url.replace(/^\w+:\/\//, '').split(/[/?#]/)[0]!.split('@').at(-1)) ??
      fieldOf(input, 'skill', 'subject') ??
      fieldOf(input, 'path') ??
      '',
  )
}
/** `mcp__server__tool` is long, and its end says enough. */
const nameOf = (tool: string): string => clean(tool.split('__').at(-1) || tool)

const CHANGES = /^(Edit|MultiEdit|NotebookEdit|Write)$/
const RUNS = /^(Bash|PowerShell)$/
const LOOKS = /^(Read|Grep|Glob|WebFetch|WebSearch|ToolSearch)$/
const ASKS = /^(AskUserQuestion|ExitPlanMode)$/
const isHelper = ({ name }: { name: string }): boolean => name === 'Agent' || name === 'Task'
const TESTS = /(?:^|[\s:/._-])(?:tests?|specs?|pytest|phpunit|pest|vitest|jest|bats|rspec|tox|nextest)\b/i
/** These have the word in them for another reason, as in `git commit -m "fix the test"` and `test -f x`. */
const NO_TESTS = /^(?:git|gh|rg|grep|ls|cat|echo|printf|cp|mv|rm|mkdir|touch|find|head|tail|diff|sed|awk|wc|cd|test\s+[-!"'$])(?:\s|$|(?<=[-!"'$]))/
/** Whether a command runs tests, by the program each part of it starts. What it only writes down or puts in quotes is none. */
export const isTests = (command: string): boolean =>
  command
    .slice(0, LOOKED_AT)
    .replace(/<<-?\s*["']?(\w+)["']?[\s\S]*?(?:\n\1\b|$)/g, '')
    .replace(/"[^"]*"|'[^']*'/g, '""')
    .split(/&&|\|\||[;|\n]/)
    .map(part => part.trim().replace(/^(?:\w+=\S*\s+)+/, ''))
    .some(part => !NO_TESTS.test(part) && TESTS.test(part))
/** What the time of a call goes to. */
const kindOf = (name: string, input: unknown): Spent =>
  RUNS.test(name) ? (isTests(fieldOf(input, 'command') ?? '') ? 'tests' : 'commands') : isHelper({ name }) ? 'agents' : CHANGES.test(name) ? 'edits' : LOOKS.test(name) ? 'reading' : ASKS.test(name) ? 'waiting for you' : 'other tools'
/** The same call again has the same key, in the same folder where the command says one. A number, as a command may hold a password. */
function keyOf(tool: string, input: unknown): string {
  const command = RUNS.test(tool) ? fieldOf(input, 'command') : undefined
  const text = `${tool} ${command === undefined ? (fieldOf(input, ...FILE) ?? JSON.stringify(input) ?? '') : command.length > LOOKED_AT ? command : unshortened(command).replace(/\s+/g, ' ')}`
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0
  return `${hash.toString(36)}-${text.length}`
}

// ---- What happened ----

/** No more than anybody can read, in case an end is never heard. */
const MOST = 20
const FILES = 200
/** So many marks at most. */
const MARKS = 30
/** So many calls are remembered, for how long they took and whether they failed. */
const KNOWN = 60

/** Where several run at once, their time goes to the first of these. */
const FIRST: readonly Spent[] = ['waiting for you', 'tests', 'commands', 'agents', 'other tools', 'edits', 'reading']
/** The time since the last change goes to what went on until now. Where nothing ran, Claude was thinking or writing. */
function tallied(busy: Busy, at: number): Busy {
  const { turn } = busy
  if (turn === null || turn.until !== null || at <= turn.at) return busy
  const kinds = busy.now.filter(one => (one.isRun ? one.ranAt !== null : true)).map(({ kind }) => kind)
  const on: Spent = busy.waits !== null ? 'waiting for you' : (FIRST.find(kind => kinds.includes(kind)) ?? 'thinking')
  return { ...busy, turn: { ...turn, at, spent: { ...turn.spent, [on]: (turn.spent[on] ?? 0) + at - turn.at } } }
}

/** It goes on after a question. The wait was no work: a call that is alone starts now. A command tells its start itself. */
export const resumed = (busy: Busy, at: number): Busy => (busy.waits === null ? busy : { ...tallied(busy, at), now: busy.now.length === 1 && !busy.now[0]!.isRun ? [{ ...busy.now[0]!, at }] : busy.now, waits: null, since: at })
/** A turn starts, or runs already. What failed before it is no news any more. */
export const begun = (busy: Busy, at: number): Busy =>
  busy.turn !== null && busy.turn.until === null
    ? resumed(busy, at)
    : { ...busy, now: [], known: Object.fromEntries(Object.entries(busy.known).map(([key, one]) => [key, { ...one, fails: 0 }])), waits: null, since: at, turn: { ...NEW, from: at, at } }
/** Claude waits for the person, `why` is Claude Code's word for it. */
export const paused = (busy: Busy, why: string, at: number): Busy => (busy.waits === why ? busy : { ...tallied(busy, at), waits: why, since: at })
/** The end of a turn, also by Esc, which may be heard after the end itself. A tool whose end was not heard until then has none. A question stays, as an agent may ask it. */
export function stopped(was: Busy, at: number, isCut = false): Busy {
  const busy = tallied(was, at)
  const { turn } = busy
  if (busy.now.length === 0 && (turn === null || (turn.until !== null && (turn.isCut || !isCut)))) return busy
  return { ...busy, now: [], turn: turn && { ...turn, until: turn.until ?? at, isCut: turn.isCut || isCut } }
}

export function started(was: Busy, { id, tool, input }: { id: string; tool: string; input: unknown }, at: number): Busy {
  // A question that is still open is not answered by the next call.
  if (was.now.some(each => each.id === id)) return was
  const busy = was.turn?.until === null ? tallied(wentOn(was), at) : { ...begun(was, at), waits: was.waits }
  const name = nameOf(tool)
  const about = aboutOf(input)
  const key = keyOf(tool, input)
  const isRun = RUNS.test(tool)
  const one: Doing = { id, name, about, kind: kindOf(name, input), key, at, before: isRun ? (busy.known[key]?.ms ?? null) : null, isRun, ranAt: null, tookMs: null, file: CHANGES.test(tool) ? (fieldOf(input, ...FILE) ?? null) : null }
  return { ...busy, now: [...busy.now, one].slice(-MOST) }
}
/** A command really starts: it was allowed, and those before it are done. That can be heard before the call itself. */
export function ran(was: Busy, id: string, tool: string, command: string, at: number): Busy {
  // Between two turns it is not Claude's: the person or another mod runs it, and nobody would tell that this turn is over.
  if (was.turn?.until !== null && !was.now.some(one => one.id === id)) return was
  const busy = tallied(started(was, { id, tool, input: { command } }, at), at)
  return { ...busy, now: busy.now.map(one => (one.id === id ? { ...one, ranAt: at } : one)) }
}
/** And it is over, which is told to Claude only with those beside it. One that runs on in the background says nothing of how long it takes. */
export function halted(was: Busy, id: string, isBehind: boolean, at: number): Busy {
  const one = was.now.find(each => each.id === id)
  if (one === undefined || one.ranAt === null) return was
  const busy = tallied(was, at)
  return { ...busy, now: busy.now.map(each => (each === one ? { ...one, ranAt: null, tookMs: isBehind ? null : Math.max(0, at - one.ranAt!) } : each)) }
}
export function ended(busy: Busy, id: string, isError: boolean, at: number): Busy {
  const one = busy.now.find(each => each.id === id)
  if (one === undefined) return busy
  const { key, name, about, file, isRun } = one
  const { [key]: was, ...others } = busy.known
  const { turn } = tallied(busy, at)
  const ms = isRun ? (one.tookMs ?? was?.ms ?? null) : null
  const step: Step = { name, about, at: one.at, ms: one.tookMs ?? Math.max(0, at - one.at), isError }
  const is = { says: (isRun && about !== '' ? about : `${name} ${about}`).trim(), ms, fails: isError ? (was?.fails ?? 0) + 1 : 0 }
  return {
    ...busy,
    now: busy.now.filter(each => each !== one),
    since: at,
    steps: [...busy.steps, step].slice(-MARKS),
    // The latest last. What neither ran nor failed is not worth keeping.
    known: ms === null && is.fails === 0 ? others : Object.fromEntries([...Object.entries(others), [key, is] as const].slice(-KNOWN)),
    turn: turn && { ...turn, steps: turn.steps + 1, runs: turn.runs + (isRun ? 1 : 0), files: file === null || isError || turn.files.includes(file) ? turn.files : [...turn.files, file].slice(-FILES) },
  }
}
/** The person said no, so the call never ran. Mostly that is the end of the turn, which Claude Code then calls an answer like any other. */
export function refused(busy: Busy, id: string, at: number): Busy {
  if (!busy.now.some(each => each.id === id)) return busy
  return { ...busy, now: busy.now.filter(each => each.id !== id), since: at, turn: busy.turn && { ...tallied(busy, at).turn!, isCut: true } }
}
/** Unless Claude says or does something after it. */
export const wentOn = (busy: Busy): Busy => (busy.turn?.until === null && busy.turn.isCut ? { ...busy, turn: { ...busy.turn, isCut: false } } : busy)
/** The parts of the status bar's own line about it. Its counts are the end of one: `[Bash 22 · Edit 9]`, or `→ Read main.ts  [Bash 22 · Edit 9]`. Where room was short ` …` comes after it. */
const COUNTS = /(^|^→ .*  )\[([^[\]]+ \d+)\](?: …)?$/
const splitUp = (line: string): { part: string; plain: string }[] => line.split('  │  ').map(part => ({ part, plain: part.replace(/\x1b\[[0-9;]*m/g, '') }))
/** That line without its counts. */
export const uncounted = (line: string): string => splitUp(line).flatMap(({ part, plain }) => (!COUNTS.test(plain) ? [part] : COUNTS.exec(plain)![1] === '' ? [] : [part.replace(/  (?:\x1b\[[0-9;]*m)*\[[^[\]]+ \d+\](?=(?:\x1b\[[0-9;]*m| …)*$)/, '')])).join('  │  ')

/** `4s`, `2m5s`, `1h3m`. */
export function lasted(ms: number): string {
  const s = Math.floor(ms / 1000)
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60}s` : `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m`
}

// ---- The row ----

/** Less than this is not worth a number. */
const QUICK_MS = 2000
/** So long a wait for the person is worth a word. */
const SLOW_MS = 5000
/** From here on a command takes long, when nobody knows how long it took before. */
const LONG_MS = 60_000
/** So many times in a row are no accident. */
const AGAIN = 3
/** So many calls and names of files at most. */
const SOME = 3
const NAME_WIDE = 24
/** The little wheel turns as fast as Claude Code's own signs do. */
export const WHEEL_MS = 100
const TURNS = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
const BETWEEN = '  │  '
const GAP = 3
const LEAST = 12
/** Under so many columns a cold chat is told in few words, from so many on it and a failure in more, and under so many there are no marks. */
const NARROW = 70
const ROOMY = 130
const BARE = 40
/** A mark is as high as its step took long: under so many seconds each. */
const HIGHER = [1, 3, 8, 20, 60, 180, 600]
const HEIGHTS = '▁▂▃▄▅▆▇█'
const heightOf = (ms: number): string => HEIGHTS[HIGHER.filter(s => ms >= s * 1000).length]!
const FAILED = '✗'
/**
 * For who switches them on. All of them are from 2015 or before and one sign each, always two cells wide: a newer one is an
 * empty box on an older computer, and one that asks for its picture (as in a snowflake's) is one cell in some terminals and two
 * in others. The words stay, so none of them says anything by itself.
 */
export const EMOJIS: Record<Spent | 'done' | 'stopped' | 'alarm' | 'failed' | 'files' | 'warm' | 'cold', string> = {
  thinking: '💭', tests: '🔬', commands: '💻', agents: '🤖', edits: '📝', reading: '📖', 'other tools': '🔧', 'waiting for you': '✋',
  done: '✅', stopped: '⛔', alarm: '🚨', failed: '❌', files: '📁', warm: '🔥', cold: '⛄',
}
/** A chat with less in it than this costs next to nothing to read again. */
export const WORTH = 20_000
/** It empties as the time runs out. */
const CLOCK = '○◔◑◕●'
/** How far a command is, by how long the same one took the last time. */
const CELLS = 5
const [FULL, EMPTY] = ['▰', '▱']
/** From so long a turn on it tells where the time went, and leaves out what took less than this part of it. */
const TOLD_MS = 10_000
const PART = 0.05

type Scene = { busy: Busy; helpers: readonly Helper[]; todo: string; warmth: Warmth | null; columns: number; look: Look; hasCounts: boolean; hasEmoji?: boolean; isPlain: boolean; isStill: boolean }
/** Where room is short the part with the highest rank goes first. `glue` ties it to the part before it, and `isAgents` is the one to point at for them. */
type Part = { rank: number; runs: Run[]; glue?: string; isAgents?: boolean }
/** `marks` are the steps the row has a mark for, from the column `left` on. The last ones may still run. `isTurning` while the wheel shows, and `agents` is where those stand. */
type Row = { runs: Run[]; left: number; marks: (Step | Doing)[]; isTurning: boolean; agents: { from: number; to: number } | null }

/** One that nobody says is over still works. */
export const isAtWork = ({ status }: { status?: string }): boolean => status !== 'completed' && status !== 'failed' && status !== 'killed'
/** How an agent can end, and the word for it. */
export const ENDS = [['completed', 'done'], ['failed', 'failed'], ['killed', 'stopped']] as const
const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`
const startOf = (one: Doing): number | null => (one.isRun ? one.ranAt : one.at)

/** The left part takes what the right part leaves, whose size hangs on the window alone: so it stands still while the words change. */
export function rowAt({ busy: heard, helpers, todo, warmth, columns, look: { theme }, hasCounts, hasEmoji = false, isPlain, isStill }: Scene, now: number): Row {
  const paint = (text: string, color: string, isBold = false): Run => ({ text, ...(!isPlain && { color }), ...(isBold && { bold: true }) })
  const dim = (text: string): Run => ({ text, dim: true })
  /** The emoji where they are on, else the plain sign, if there is one. */
  const sign = (of: keyof typeof EMOJIS, ...plain: Run[]): Run[] => (hasEmoji ? [{ text: `${EMOJIS[of] ?? EMOJIS['other tools']} ` }] : plain)
  // Right after an update of the mod, what an older one wrote down may still be drawn once.
  const busy: Busy = { ...IDLE, ...heard, turn: heard.turn && { ...NEW, ...heard.turn } }
  const { turn, waits } = busy
  const isOver = turn !== null && turn.until !== null
  // Agents have a row of their own, here or in Claude Code's list.
  const running = busy.now.filter(one => !isHelper(one))
  const crew = helpers.filter(isAtWork)
  // With a row in Claude Code's own list all of them are only counted here, as a place to point at.
  const loud = crew.some(({ isListed }) => isListed) ? [] : crew
  // Once all are over it says so until the person's next message, so that one can still point there.
  const over = crew.length > 0 ? [] : helpers.filter(({ ended }) => ended !== undefined)

  // Failed when it was last tried. One that went well since is not among them.
  const failed = Object.values(busy.known).filter(({ fails }) => fails > 0)
  const again = failed.findLast(({ fails }) => fails >= AGAIN)
  const others = failed.filter(one => one !== again)
  const files = turn?.files ?? []

  // ---- What the left part says first and last ----

  // An agent may ask too, when Claude's own turn is over.
  const wait: Part[] = waits === null || now - busy.since < SLOW_MS ? [] : [{ rank: 0, runs: [...sign('waiting for you', paint('? ', theme.med, true)), paint('Waiting for you', theme.med, true), dim(` ${lasted(now - busy.since)}`)] }]
  /** Only while nobody works: each request makes it warm again. With a question it comes when the row tells of that, so a quick yes makes nothing flash. */
  const warm = (): Run[] => {
    if (warmth === null || warmth.tokens < WORTH || !(isOver || wait.length > 0)) return []
    const left = warmth.until - now
    const ice = theme.ramp === null ? theme.pace : 'cyan'
    if (left <= 0) return [...sign('cold', paint('❄ ', ice, true)), paint('Cold', ice, true), dim(columns < NARROW ? ' ' : columns < ROOMY ? ': re-reads ' : ': your next message re-reads '), { text: size(warmth.tokens) }]
    const { kept } = warmth
    // While it is kept warm, a short time left is nothing to warn of.
    const tell = (text: string): Run => (kept === undefined && left < warmth.keeps / 6 ? paint(text, theme.med) : dim(text))
    const till = kept === undefined || columns < NARROW ? '' : columns < ROOMY ? ', kept' : `, kept till ${timeOf(kept)}`
    return [...sign('warm', tell(`${[...CLOCK][Math.min(4, Math.ceil((left / warmth.keeps) * 4))]!} `)), tell(`Warm ${left < 60_000 ? lasted(left) : `${Math.floor(left / 60_000)}m`}${till}`)]
  }

  /** How long it took, and where most of that went. */
  const done = ({ from, until, isCut, spent }: Turn): Part[] => {
    const ms = until! - from
    const most = Object.entries(spent).filter(([, one]) => one >= 1000 && one >= ms * PART).sort(([, a], [, b]) => b - a).slice(0, SOME)
    const head = isCut ? 'Stopped' : 'Done'
    return [
      { rank: 0, runs: [...(isCut ? sign('stopped', paint('■ ', theme.med)) : sign('done', paint('✓ ', theme.ok))), { text: ms < QUICK_MS ? head : `${head} ${isCut ? 'after' : 'in'} ${lasted(ms)}` }] },
      ...(ms < TOLD_MS || most.length < 2 ? [] : [{ rank: 1.5, glue: ': ', runs: most.flatMap(([kind, one], i) => [dim(`${i === 0 ? '' : ', '}${kind} `), { text: lasted(one) }]) }]),
    ]
  }

  /** How long the chat stays warm is the last thing on the left. */
  const clock = warm()
  const ends: Part[] = clock.length === 0 ? [] : [{ rank: 0.5, runs: clock }]

  // ---- On the right: the marks and what came of them ----

  const isFresh = ({ at }: { at: number }): boolean => turn !== null && at >= turn.from
  const markOf = (one: Step | Doing): Run => {
    if (!('ms' in one)) return { text: heightOf(one.tookMs ?? now - (startOf(one) ?? now)), bold: true }
    if (one.isError) return isFresh(one) ? paint(FAILED, theme.high, true) : dim(FAILED)
    // Those of an earlier turn are grey.
    const color = theme.ramp === null ? theme.ok : LOOKS.test(one.name) ? 'cyan' : CHANGES.test(one.name) ? theme.ok : RUNS.test(one.name) ? theme.med : theme.pace
    return isFresh(one) ? paint(heightOf(one.ms), color) : dim(heightOf(one.ms))
  }
  const all = [...busy.steps, ...running]
  const steps = turn === null ? 0 : turn.steps + running.length
  /** `4 files changed · 27 commands · 1 failed`, what counts least left out first. What keeps failing is told on the left. */
  const resultsIn = (level: number): Run[][] =>
    !hasCounts ? [] : [files.length > 0 ? [...sign('files'), { text: count(files.length, 'file') }, dim(' changed')] : [], level > 1 && turn !== null && turn.runs > 0 ? [dim(count(turn.runs, 'command'))] : [], others.length > 0 ? [...sign('failed'), paint(`${others.length} failed`, theme.high)] : []].filter(runs => runs.length > 0)
  const rightOf = (marks: number, level: number): Run[][] => {
    const results = resultsIn(level).flatMap((runs, i) => (i === 0 ? runs : [dim(' · '), ...runs]))
    return [all.slice(-marks).map(markOf), level === 0 ? [] : results.length > 0 ? results : steps > 0 ? [dim(count(steps, 'step'))] : []].filter(runs => runs.length > 0)
  }
  const spread = (parts: Run[][]): Run[] => parts.flatMap((runs, i) => (i === 0 ? runs : [{ text: ' '.repeat(GAP) }, ...runs]))
  const most = columns < BARE || all.length === 0 ? 0 : Math.floor(columns * (columns < ROOMY ? 0.35 : 0.45))
  // Reckoned with all of its marks, so that nothing goes and comes as they get more.
  const [marked, level] = ([[MARKS, 2], [20, 2], [12, 2], [20, 1], [12, 1], [8, 1], [12, 0], [8, 0]] as const).find(([m, n]) => wideOf(spread(rightOf(m, n))) + m - Math.min(m, all.length) <= most) ?? [0, 0]
  const right = marked === 0 ? [] : spread(rightOf(marked, level))
  // Told once: with names on the left only where the right has no room for the numbers.
  const hasResults = level > 0 && hasCounts
  const room = columns - (right.length === 0 ? 0 : wideOf(right) + GAP)

  // ---- On the left: what goes on ----

  const wheel = paint(`${[...TURNS][isStill ? 0 : Math.floor(now / WHEEL_MS) % TURNS.length]!} `, theme.ok)
  /** A command says by itself what it is. */
  const nameAnd = (name: string, about: string, letters: number): Run[] => (about === '' ? [dim(name)] : RUNS.test(name) ? [{ text: cut(about, letters) }] : [dim(name), { text: ` ${cut(about, letters)}` }])
  const last = busy.steps.at(-1)

  /** ` done`, or `: 2 done, 1 failed`. */
  const endsOf = (all: readonly Helper[]): Run[] => {
    const ways = ENDS.map(([is, says]) => ({ n: all.filter(({ status }) => status === is).length, says, is })).filter(({ n }) => n > 0)
    return ways.flatMap(({ n, says, is }, i) => [...(ways.length === 1 ? [] : [dim(i === 0 ? ':' : ',')]), is === 'failed' ? paint(` ${ways.length === 1 ? '' : `${n} `}${says}`, theme.high) : dim(` ${ways.length === 1 ? '' : `${n} `}${says}`)])
  }

  /** With so many letters for each command and the like. */
  const partsOf = (letters: number): Part[] => {
    const alarm: Part[] = again === undefined ? [] : [{ rank: 1, runs: [...sign('alarm', paint('▲ ', theme.high)), paint(`${cut(again.says, letters)} failed ${again.fails}${columns < ROOMY ? 'x' : ' times in a row'}`, theme.high)] }]
    const changed: Part[] = files.length === 0 || hasResults ? [] : [{ rank: 20, runs: isOver && files.length > SOME ? [{ text: count(files.length, 'file') }, dim(' changed')] : [dim('Changed '), { text: files.slice(-SOME).reverse().map(file => cut(clean(lastOf(file)), Math.min(letters, NAME_WIDE))).join(', ') }, ...(files.length > SOME ? [dim(` +${files.length - SOME}`)] : [])] }]
    const fails: Part[] = others.length === 0 || hasResults ? [] : [{ rank: 15, runs: [paint(others.length === 1 ? `${cut(others[0]!.says, letters)} failed` : `${others.length} steps failed`, theme.high)] }]
    const asked = busy.now.filter(isHelper)
    const isAsked = !isOver && waits === null && loud.length === 0 && asked.length > 0 && !running.some(({ tookMs }) => tookMs === null)
    const agents: Part[] = loud.length === 0 ? (crew.length + over.length === 0 || isAsked ? [] : [{ rank: 10, isAgents: true, runs: [...sign('agents', paint('⚒ ', theme.med)), dim(count(crew.length + over.length, 'agent')), ...endsOf(over)] }]) : [{ rank: 10, isAgents: true, runs: [...sign('agents', paint('⚒ ', theme.med)), { text: loud.length === 1 ? cut(loud[0]!.about, letters) : count(loud.length, 'agent') }, dim(` ${lasted(now - Math.min(...loud.map(({ at }) => at)))}`)] }]
    const tasks: Part[] = todo === '' ? [] : [{ rank: 30, runs: styled(todo).map(({ href: _, ...run }) => (isPlain ? { text: run.text } : run)) }]
    if (isOver) return [...(wait.length > 0 ? wait : done(turn)), ...alarm, ...changed, ...fails, ...agents, ...tasks, ...ends]

    // Those that run, the first ones first, and then those that wait for them. A command that is over may still wait for the others.
    const going = running.filter(({ tookMs }) => tookMs === null)
    const calls = going.sort((a, b) => (startOf(a) ?? Infinity) - (startOf(b) ?? Infinity) || 0).slice(0, SOME).map((one, i): Part => {
      const { name, about, before } = one
      const from = startOf(one)
      const ms = from === null ? 0 : now - from
      const hasBefore = before !== null && before >= SLOW_MS && from !== null
      const isLate = hasBefore ? ms >= before * 1.25 + QUICK_MS : before === null ? ms >= LONG_MS : ms >= 2 * SLOW_MS
      const filled = hasBefore ? Math.min(CELLS, Math.floor((ms / before) * CELLS)) : 0
      const time = !hasBefore ? (ms < QUICK_MS ? '' : ` ${lasted(ms)}`) : isLate ? ` ${lasted(ms)}, last time ${lasted(before)}` : ` ${lasted(ms)} of about ${lasted(before)}`
      return {
        rank: 2 + i,
        ...(i > 0 && { glue: ', ' }),
        runs: [
          ...(i === 0 ? [wheel] : []),
          ...sign(one.kind),
          ...nameAnd(name, about, letters),
          // Only the first one has a bar: two of them are hard to tell apart.
          ...(hasBefore && i === 0 && columns >= NARROW ? [paint(` ${FULL.repeat(filled)}`, isLate ? theme.med : theme.ok), dim(EMPTY.repeat(CELLS - filled))] : []),
          ...(time === '' ? [] : [isLate ? paint(time, theme.med) : dim(time)]),
          ...(i === SOME - 1 && going.length > SOME ? [dim(` +${going.length - SOME}`)] : []),
        ],
      }
    })
    // Between two steps the last one stands there still, so that the row does not come and go.
    const rest: Part[] = turn === null || calls.length > 0 || waits !== null || loud.length > 0 ? [] : [{ rank: 2, isAgents: asked.length > 0, runs: asked.length > 0 ? [wheel, ...sign('agents'), dim(`Waiting for the agent${asked.length === 1 ? '' : 's'} ${lasted(now - Math.min(...asked.map(({ at }) => at)))}`)] : last !== undefined && isFresh(last) ? [wheel, ...sign('thinking'), dim('Thinking, last: '), ...nameAnd(last.name, last.about, letters), ...(last.ms < QUICK_MS ? [] : [dim(` ${lasted(last.ms)}`)])] : [wheel, ...sign('thinking'), dim('Thinking')] }]
    return [...wait, ...alarm, ...(waits === null ? calls : []), ...rest, ...agents, ...changed, ...fails, ...tasks, ...ends]
  }

  const ranks = partsOf(LONGEST).map(({ rank }) => rank).sort((a, b) => a - b)
  // Everything with its words cut short, then without what is needed least, one part after the other.
  const leftOf = (n: number, letters: number): { runs: Run[]; agents: Row['agents'] } => {
    const runs: Run[] = []
    let agents: Row['agents'] = null
    for (const part of partsOf(letters)) {
      if (part.rank > ranks[n - 1]!) continue
      if (runs.length > 0) runs.push(dim(part.glue ?? BETWEEN))
      const from = part.isAgents ? wideOf(runs) : 0
      runs.push(...part.runs)
      if (part.isAgents) agents = { from, to: wideOf(runs) }
    }
    return { runs, agents }
  }
  const fitting = (): ReturnType<typeof leftOf> => {
    for (let n = ranks.length; n > 0; n -= 1) {
      const least = n === 1 ? 1 : LEAST
      if (wideOf(leftOf(n, least).runs) > room) continue
      for (let letters = LONGEST; ; letters -= letters > 40 ? 8 : 1) {
        const made = leftOf(n, letters)
        if (letters <= least || wideOf(made.runs) <= room) return made
      }
    }
    return { runs: [], agents: null }
  }
  const { runs: left, agents } = fitting()
  const from = columns - wideOf(right)
  return { runs: joined([...left, ...(right.length === 0 ? [] : [{ text: ' '.repeat(from - wideOf(left)) }, ...right])]), left: from, marks: marked === 0 ? [] : all.slice(-marked), isTurning: !isStill && left.includes(wheel), agents }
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
  const ms = isDone ? one.ms : (one.tookMs ?? now - (startOf(one) ?? now))
  const ago = isDone ? now - one.at - one.ms : 0
  const when = ago < SLOW_MS ? 'just now' : `${lasted(ago).replace(/(\d+m)\d+s$/, '$1')} ago`
  return {
    title: one.name,
    percent: ms < 1000 ? '<1s' : lasted(ms),
    isHigh: isDone && one.isError,
    lines: [...(one.about === '' ? [] : wrapped(one.about).map(text => ({ text, isAlarm: false }))), !isDone ? { text: startOf(one) === null && one.tookMs === null ? 'Not started yet' : 'Still running', isAlarm: false } : one.isError ? { text: `▲ Failed ${when}`, isAlarm: true } : { text: `Done ${when}`, isAlarm: false }],
    note: null,
    bonus: null,
    left: x,
    columns: scene.columns,
  }
}
