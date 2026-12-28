// The status bar's own settings, statusline.conf, as the settings tab reads and
// changes them. That file is sourced as bash and a person writes in it, so their
// lines are never touched: what is picked in the tab stands in a block at the
// end, where it wins, and goes when it says no more than the lines above it.
// tests/moving_bars.bats in the repo holds the defaults and the lines below
// against the script.

import type { Gauge } from '../types'
import { THEME_NAMES } from './theme'

type Where = 'bar' | 'words' | 'work' | 'panel'
/** One switch. `token` is the status bar's word for its place in a line, and `like` how that part is written there. */
export type Setting = { key: string; name: string; where: Where; isUsual: boolean; token?: string; like?: RegExp; kind?: Gauge['kind'] }

const one = (where: Where, key: string, name: string, isUsual: boolean, more: Omit<Setting, 'where' | 'key' | 'name' | 'isUsual'> = {}): Setting => ({ where, key, name, isUsual, ...more })
export const SETTINGS: readonly Setting[] = [
  one('bar', 'show_context_bar', 'Context', true, { kind: 'context' }),
  one('bar', 'show_usage_5h', '5-hour limit', true, { kind: 'five_hour' }),
  one('bar', 'show_usage_7d', 'Weekly limit', true, { kind: 'seven_day' }),
  one('bar', 'usage_scoped', 'Model weekly', true, { kind: 'model_week' }),
  one('words', 'show_model', 'Model', true, { token: 'model' }),
  one('words', 'show_effort', 'Effort', true, { token: 'effort', like: /^eff:/ }),
  one('words', 'show_directory', 'Folder', true, { token: 'dir' }),
  one('words', 'show_branch', 'Git branch', true, { token: 'branch' }),
  one('words', 'show_lines_changed', 'Lines changed', true, { token: 'lines_changed', like: /^\S* ?\+\d+ -\d+$/ }),
  one('words', 'show_dirty_count', 'Changed files', true, { token: 'dirty', like: /\d dirty$/ }),
  one('words', 'show_ahead_behind', 'Push and pull', true, { token: 'ahead_behind', like: /^[↓↑]\d+( ↑\d+)?$/ }),
  one('words', 'show_stash', 'Stashes', true, { token: 'stash', like: /stash:\d/ }),
  one('words', 'show_pr', 'Pull request', true, { token: 'pr' }),
  one('work', 'show_activity', "Claude's work", true, { token: 'activity' }),
  one('work', 'show_tool_counts', 'Tool counts', true),
  one('panel', 'show_duration', 'Time', true, { token: 'duration' }),
  one('panel', 'show_cost', 'Cost', true, { token: 'cost' }),
  one('panel', 'show_cost_rate', 'Cost per hour', false, { token: 'cost_rate' }),
  one('panel', 'show_tokens', 'Last answer', false, { token: 'tokens' }),
]

// ---- What it says ----

const last = (text: string, key: string): string | undefined => [...text.matchAll(new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*("[^"\\n]*"|'[^'\\n]*'|[^\\s#;]*)`, 'gm'))].at(-1)?.[1]
const bare = (value: string): string => value.replace(/^["']|["']$/g, '')
/** What a key is set to, where the last line wins. */
export function valueIn(text: string, key: string): string | undefined {
  const value = last(text, key)
  return value === undefined ? undefined : bare(value)
}

/** `__ALL__` is every part but the line of what Claude is doing. */
const PRESETS: Record<string, readonly [string, string, string]> = {
  'three-line': ['vim model agent effort fast_mode context usage_5h usage_7d usage_promo tokens duration claude_status cost cost_rate update', 'dir branch lines_changed dirty ahead_behind stash pr worktree', 'activity'],
  stacked: ['dir branch model context usage_5h usage_7d usage_promo claude_status cost', 'lines_changed dirty ahead_behind stash pr duration worktree update', 'activity'],
  classic: ['__ALL__', 'activity', ''],
}
/** Its three lines, as they are written, quotes and all. */
function linesIn(text: string): string[] {
  const preset = PRESETS[valueIn(text, 'layout') ?? ''] ?? PRESETS.classic!
  return preset.map((usual, i) => last(text, `line${i + 1}`) ?? `"${usual}"`)
}
const wordsIn = (line: string): string[] => bare(line).split(/\s+/).filter(word => word !== '')
/** Other words in the quotes that a line had. */
function written(line: string, words: readonly string[]): string {
  const quote = line.startsWith("'") ? "'" : '"'
  return `${quote}${words.join(' ')}${quote}`
}
const has = (line: string, token: string): boolean => wordsIn(line).some(word => word === token || (word === '__ALL__' && token !== 'activity'))

/** The status bar still takes an older name for the weekly limit, over the new one. */
const keyIn = (text: string, key: string): string => (key === 'show_usage_7d' && valueIn(text, 'show_usage_weekly') !== undefined ? 'show_usage_weekly' : key)
/** A part shows when it is switched on and stands in one of the lines. */
export const isOn = (text: string, { key, isUsual, token }: Setting): boolean => (valueIn(text, keyIn(text, key)) ?? String(isUsual)) === 'true' && (token === undefined || linesIn(text).some(line => has(line, token)))
const settingOf = (key: string): Setting => SETTINGS.find(some => some.key === key)!
export const isSet = (text: string, key: string): boolean => isOn(text, settingOf(key))
/** The bars that are switched off. */
export const hiddenIn = (text: string): Gauge['kind'][] => SETTINGS.flatMap(some => (some.kind !== undefined && !isOn(text, some) ? [some.kind] : []))
/** What is switched off goes at once, though the status bar writes it until its next turn. */
export const goneIn = (text: string): RegExp[] => SETTINGS.flatMap(some => (some.like !== undefined && !isOn(text, some) ? [some.like] : []))

// ---- What is picked ----

export type Look = 'simple' | 'full' | 'own'
/** What a clean row needs. The parts that only the panel tells are left as they are. */
const SIMPLE: readonly string[] = ['show_context_bar', 'show_usage_5h', 'show_usage_7d', 'usage_scoped', 'show_model', 'show_directory', 'show_branch', 'show_activity']
export type Picks = Readonly<Record<string, boolean>>
export const picksOf = (look: 'simple' | 'full'): Picks => Object.fromEntries(SETTINGS.filter(({ where }) => look === 'full' || where !== 'panel').map(({ key }) => [key, look === 'full' || SIMPLE.includes(key)]))
export function lookOf(text: string): Look {
  const isLike = (look: 'simple' | 'full'): boolean => Object.entries(picksOf(look)).every(([key, is]) => isSet(text, key) === is)
  return isLike('simple') ? 'simple' : isLike('full') ? 'full' : 'own'
}
export const themeOf = (text: string): string => {
  const name = valueIn(text, 'colour_theme') ?? ''
  return THEME_NAMES.includes(name) ? name : 'default'
}

// ---- The block ----

const FROM = '# >>> Picked in the settings tab of the moving bars. It wins over the lines above.'
const TO = '# <<< Without these lines everything is as it was.'
const BLOCK = new RegExp(`(?:^|\\n)${FROM.replaceAll('.', '\\.')}\\r?\\n([\\s\\S]*?)${TO.replaceAll('.', '\\.')}(?:\\r?\\n|$)`)
/** What stands in it, or nothing. */
export const blockIn = (text: string): string => BLOCK.exec(text)?.[1] ?? ''
/** The file with other lines in it, or without it. */
export function withBlock(text: string, lines: string): string {
  let own = text
  while (BLOCK.test(own)) own = own.replace(BLOCK, found => (found.startsWith('\n') ? '\n' : ''))
  if (lines === '') return own
  return `${own}${own === '' || own.endsWith('\n') ? '' : '\n'}${FROM}\n${lines}${TO}\n`
}

/** A part that stands in no line can't show, so it gets a place in the one where it usually is. */
function placed(text: string, token: string): [key: string, line: string] | null {
  const lines = linesIn(text)
  if (lines.some(line => has(line, token))) return null
  const isWork = token === 'activity'
  const usual = isWork ? (PRESETS[valueIn(text, 'layout') ?? ''] ?? PRESETS.classic!).indexOf('activity') : PRESETS['three-line']!.findIndex(line => has(line, token))
  const isFit = (line: string | undefined): boolean => line !== undefined && wordsIn(line).some(word => word !== 'activity')
  const at = isWork || isFit(lines[usual]) ? usual : Math.max(0, lines.findIndex(isFit))
  const line = lines[at]!
  const words = wordsIn(line)
  // The line of what Claude is doing is the last on its line.
  const end = words.at(-1) === 'activity' ? words.length - 1 : words.length
  return [`line${at + 1}`, written(line, words.toSpliced(end, 0, token))]
}

/** The file with these switched on or off, or with another theme. */
export function changed(text: string, picks: Picks, theme?: string): string {
  const own = withBlock(text, '')
  const kept = new Map([...blockIn(text).matchAll(/^(\w+)=(.*?)\r?$/gm)].map(([, key, value]) => [key!, value!]))
  const now = (): string => withBlock(own, [...kept].map(([key, value]) => `${key}=${value}\n`).join(''))
  for (const [name, is] of Object.entries(picks)) {
    const [key, one] = [keyIn(own, name), settingOf(name)]
    const { token } = one
    if (is) {
      kept.set(key, 'true')
      const line = token === undefined ? null : placed(now(), token)
      if (line !== null) kept.set(...line)
      continue
    }
    // The place it got here goes again, and it is only switched off if that is not enough.
    linesIn(own).forEach((line, i) => {
      const mine = kept.get(`line${i + 1}`)
      if (token !== undefined && mine !== undefined && !has(line, token)) kept.set(`line${i + 1}`, written(mine, wordsIn(mine).filter(word => word !== token)))
    })
    kept.delete(key)
    if (isOn(now(), one)) kept.set(key, 'false')
  }
  if (theme !== undefined && THEME_NAMES.includes(theme)) kept.set('colour_theme', theme)
  // What the lines above say too is not said again.
  const usual = (key: string): string | undefined => valueIn(own, key) ?? (key === 'colour_theme' ? 'default' : /^line[123]$/.test(key) ? bare(linesIn(own)[Number(key[4]) - 1]!) : SETTINGS.some(some => some.key === key) ? String(settingOf(key).isUsual) : undefined)
  for (const [key, value] of kept) if (bare(value) === usual(key)) kept.delete(key)
  return now()
}
