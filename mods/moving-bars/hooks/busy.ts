// What the chat doesn't show by itself while Claude works: a command that takes
// long, one that fails again and again, the files that were changed, and how long
// ago it was done. Heard as it happens, so nothing has to be read back.

import type { Busy, Doing, Helper } from '../types'
import { cutTo as cut, joined } from './cells'
import type { Run } from './cells'
import { styled, wideOf } from './styled'
import type { Look } from './theme'

export const IDLE: Busy = { now: [], known: {}, turn: null, waits: null, since: 0 }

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
/**
 * A command without what looks like a password in it: it is shown above the message box, where somebody else may read along.
 * This knows the usual ways to write one, not every way, so a command is cut short as well.
 */
export const hushed = (command: string): string =>
  command
    // `Authorization: Bearer abc`, to the end of its quotes.
    .replace(/(\bauthorization:\s*)[^"'\n]*/gi, '$1***')
    .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/g, '$1 ***')
    // `PGPASSWORD=abc`, `$env:TOKEN = 'abc'`, `X-Api-Key: abc`, `--token=abc` and `?api_key=abc`, then `--password abc`.
    .replace(new RegExp(`([\\w-]*(?:${SECRET})[\\w-]*\\s*[:=]\\s*)(?:${VALUE})`, 'gi'), '$1***')
    .replace(new RegExp(`(--?[\\w-]*(?:${SECRET})[\\w-]*\\s+)(?!-)(?:${VALUE})`, 'gi'), '$1***')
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
/** Nothing further on is ever shown, and a long command takes long to look through. */
const LOOKED_AT = 2000
const unshortened = (command: string): string => {
  let is = command
  while (SHORTENS.test(is)) is = is.replace(SHORTENS, '')
  return is
}
/** The command itself, to be shown: without its secrets, the way to its folder and what only shortens its output. So `cd app && npm test | tail -5` is `npm test`. */
export function essenceOf(command: string): string {
  // Its secrets first: a cut inside of quotes would leave one that can't be told any more.
  const safe = hushed(command.slice(0, LOOKED_AT))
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
/** So many calls are remembered, for how long they took and whether they failed. */
const KNOWN = 60

/** It goes on after a question. The wait was no work: a call that is alone starts now. A command tells its start itself. */
export const resumed = (busy: Busy, at: number): Busy => (busy.waits === null ? busy : { ...busy, now: busy.now.length === 1 && !busy.now[0]!.isRun ? [{ ...busy.now[0]!, at }] : busy.now, waits: null, since: at })
/** A turn starts, or runs already. What failed before it is no news any more. */
export const begun = (busy: Busy, at: number): Busy =>
  busy.turn !== null && busy.turn.until === null
    ? resumed(busy, at)
    : { ...busy, now: [], known: Object.fromEntries(Object.entries(busy.known).map(([key, one]) => [key, { ...one, fails: 0 }])), waits: null, since: at, turn: { from: at, until: null, files: [], isCut: false } }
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
  if (was.now.some(each => each.id === id)) return was
  const busy = was.turn?.until === null ? wentOn(was) : { ...begun(was, at), waits: was.waits }
  const name = nameOf(tool)
  const about = aboutOf(input)
  const key = keyOf(tool, input)
  const isRun = RUNS.test(tool)
  const one: Doing = { id, name, about, key, at, before: isRun ? (busy.known[key]?.ms ?? null) : null, isRun, ranAt: null, tookMs: null, file: CHANGES.test(tool) ? (fieldOf(input, ...FILE) ?? null) : null }
  return { ...busy, now: [...busy.now, one].slice(-MOST) }
}
/** A command really starts: it was allowed, and those before it are done. That can be heard before the call itself. */
export function ran(was: Busy, id: string, tool: string, command: string, at: number): Busy {
  const busy = started(was, { id, tool, input: { command } }, at)
  return { ...busy, now: busy.now.map(one => (one.id === id ? { ...one, ranAt: at } : one)) }
}
/** And it is over, which is told to Claude only with those beside it. One that runs on in the background says nothing of how long it takes. */
export function halted(busy: Busy, id: string, isBehind: boolean, at: number): Busy {
  const one = busy.now.find(each => each.id === id)
  if (one === undefined || one.ranAt === null) return busy
  return { ...busy, now: busy.now.map(each => (each === one ? { ...one, ranAt: null, tookMs: isBehind ? null : Math.max(0, at - one.ranAt!) } : each)) }
}
export function ended(busy: Busy, id: string, isError: boolean, at: number): Busy {
  const one = busy.now.find(each => each.id === id)
  if (one === undefined) return busy
  const { key, name, about, file, isRun } = one
  const { [key]: was, ...others } = busy.known
  const { turn } = busy
  const ms = isRun ? (one.tookMs ?? was?.ms ?? null) : null
  const is = { says: (isRun && about !== '' ? about : `${name} ${about}`).trim(), ms, fails: isError ? (was?.fails ?? 0) + 1 : 0 }
  return {
    ...busy,
    now: busy.now.filter(each => each !== one),
    since: at,
    // The latest last. What neither ran nor failed is not worth keeping.
    known: ms === null && is.fails === 0 ? others : Object.fromEntries([...Object.entries(others), [key, is] as const].slice(-KNOWN)),
    turn: turn && { ...turn, files: file === null || isError || turn.files.includes(file) ? turn.files : [...turn.files, file].slice(-FILES) },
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
const splitUp = (line: string): { part: string; plain: string }[] => line.split('  │  ').map(part => ({ part, plain: part.replace(/\x1b\[[0-9;]*m/g, '') }))
/** That line without its counts. */
export const uncounted = (line: string): string => splitUp(line).flatMap(({ part, plain }) => (!COUNTS.test(plain) ? [part] : COUNTS.exec(plain)![1] === '' ? [] : [part.replace(/  (?:\x1b\[[0-9;]*m)*\[[^[\]]+ \d+\](?=(?:\x1b\[[0-9;]*m| …)*$)/, '')])).join('  │  ')

/** `4s`, `2m5s`, `1h3m`. */
export function lasted(ms: number): string {
  const s = Math.floor(ms / 1000)
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60}s` : `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m`
}

// ---- The row ----

/** From here on a call is worth a word: a quick one was in the chat and over before anybody read it here. */
const SLOW_MS = 5000
/** From here on a command takes long, when nobody knows how long it took before. */
const LONG_MS = 60_000
/** So many times in a row are no accident. */
const AGAIN = 3
/** So many calls and names of files at most. */
const SOME = 3
const NAME_WIDE = 24
const TURNS = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
const BETWEEN = '  │  '
const LEAST = 12
/** Under so many columns a failure is told in fewer words. */
const NARROW = 70
const isHelper = ({ name }: { name: string }): boolean => name === 'Agent' || name === 'Task'

type Scene = { busy: Busy; helpers: readonly Helper[]; todo: string; columns: number; look: Look; isPlain: boolean; isStill: boolean }
/** Where room is short the part with the highest rank goes first. */
type Part = { rank: number; runs: Run[] }

const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`
/** `just now`, `6m ago`, `1h3m ago`. */
const agoOf = (ms: number): string => (ms < 60_000 ? 'just now' : `${lasted(ms).replace(/(\d+m)\d+s$/, '$1')} ago`)

/** Only what the chat doesn't show, so there may be nothing to say. */
export function busyRow({ busy, helpers, todo, columns, look: { theme }, isPlain, isStill }: Scene, now: number): Run[] {
  const paint = (text: string, color: string, isBold = false): Run => ({ text, ...(!isPlain && { color }), ...(isBold && { bold: true }) })
  const dim = (text: string): Run => ({ text, dim: true })
  const { turn, waits } = busy
  const isOver = turn !== null && turn.until !== null
  // Agents have a row of their own, here or in Claude Code's list.
  const slow = waits !== null ? [] : busy.now.map(one => ({ ...one, at: one.isRun ? (one.ranAt ?? now) : one.at })).filter(one => !isHelper(one) && now - one.at >= SLOW_MS).sort((a, b) => a.at - b.at)
  const loud = helpers.filter(({ isListed }) => !isListed)
  // Failed when it was last tried. One that went well since is not among them.
  const failed = Object.values(busy.known).filter(({ fails }) => fails > 0)
  const again = failed.findLast(({ fails }) => fails >= AGAIN)
  const others = failed.filter(one => one !== again)
  const files = turn?.files ?? []
  const wheel = paint(`${[...TURNS][isStill ? 0 : Math.floor(now / 1000) % TURNS.length]!} `, theme.ok)

  /** With so many letters for each command and the like. */
  const partsOf = (letters: number): Part[] => {
    const alarm: Part[] = again === undefined ? [] : [{ rank: 1, runs: [paint(`▲ ${cut(again.says, letters)} failed ${again.fails}${columns < NARROW ? 'x' : ' times in a row'}`, theme.high)] }]
    const changed: Part[] = files.length === 0 ? [] : [{ rank: 20, runs: isOver && files.length > SOME ? [{ text: count(files.length, 'file') }, dim(' changed')] : [dim('Changed '), { text: files.slice(-SOME).reverse().map(file => cut(clean(lastOf(file)), Math.min(letters, NAME_WIDE))).join(', ') }, ...(files.length > SOME ? [dim(` +${files.length - SOME}`)] : [])] }]
    const fails: Part[] = others.length === 0 ? [] : [{ rank: 15, runs: [paint(others.length === 1 ? `${cut(others[0]!.says, letters)} failed` : `${others.length} steps failed`, theme.high)] }]
    const agents: Part[] = loud.length === 0 ? [] : [{ rank: 10, runs: [paint('⚒ ', theme.med), { text: loud.length === 1 ? cut(loud[0]!.about, letters) : count(loud.length, 'agent') }, dim(` ${lasted(now - Math.min(...loud.map(({ at }) => at)))}`)] }]
    const tasks: Part[] = todo === '' ? [] : [{ rank: 30, runs: styled(todo).map(({ href: _, ...run }) => (isPlain ? { text: run.text } : run)) }]
    // An agent may ask too, when Claude's own turn is over.
    const wait: Part[] = waits === null || now - busy.since < SLOW_MS ? [] : [{ rank: 0, runs: [paint('? Waiting for you', theme.med, true), dim(` ${lasted(now - busy.since)}`)] }]
    if (isOver) {
      const ago = now - turn.until!
      // Fresh from the press, the answer itself says that it is done.
      const isNews = waits === null && (turn.isCut || ago >= 60_000 || files.length > 0 || failed.length > 0)
      const end: Part[] = isNews ? [{ rank: 0, runs: [turn.isCut ? paint('■ ', theme.med) : paint('✓ ', theme.ok), { text: turn.isCut ? 'Stopped' : 'Done' }, dim(` ${agoOf(ago)}`)] }] : []
      return [...wait, ...end, ...alarm, ...changed, ...fails, ...agents, ...tasks]
    }
    const calls = slow.slice(0, SOME).map(({ name, about, at, before }, i): Part => {
      const ms = now - at
      const isLate = before === null ? ms >= LONG_MS : ms >= Math.max(2 * before, 2 * SLOW_MS)
      return {
        rank: 2 + i,
        runs: [
          ...(i === 0 ? [wheel] : []),
          dim(name),
          ...(about === '' ? [] : [{ text: ` ${cut(about, letters)}` }]),
          isLate ? paint(` ${lasted(ms)}`, theme.med) : dim(` ${lasted(ms)}`),
          ...(before === null || before < 1000 ? [] : [dim(` (last time ${lasted(before)})`)]),
          ...(i === SOME - 1 && slow.length > SOME ? [dim(` +${slow.length - SOME}`)] : []),
        ],
      }
    })
    return [...wait, ...alarm, ...calls, ...agents, ...changed, ...fails, ...tasks]
  }

  const whole = partsOf(LONGEST)
  const ranks = whole.map(({ rank }) => rank).sort((a, b) => a - b)
  // Everything with its words cut short, then without what is needed least, one part after the other.
  const rowOf = (n: number, letters: number): Run[] =>
    partsOf(letters)
      .filter(({ rank }) => rank <= ranks[n - 1]!)
      .flatMap((part, i) => (i === 0 ? part.runs : [dim(BETWEEN), ...part.runs]))
  for (let n = ranks.length; n > 0; n -= 1) {
    const least = n === 1 ? 1 : LEAST
    if (wideOf(rowOf(n, least)) > columns) continue
    for (let letters = LONGEST; ; letters -= letters > 40 ? 8 : 1) {
      const runs = rowOf(n, letters)
      if (letters <= least || wideOf(runs) <= columns) return joined(runs)
    }
  }
  return []
}
