// The status bar's own settings, statusline.conf, as the settings tab reads and
// changes them. That file is sourced as bash and a person writes in it, so their
// lines are never touched: what is picked in the tab stands in a block at the
// end, where it wins, and goes when it says no more than the lines above it.
// tests/moving_bars.bats in the repo holds the defaults and the lines below
// against the script.

import type { Gauge } from '../types'
import { THEME_NAMES } from './theme'
import { likeOf } from './words'

/** `place` is where the bars are, which is no part to switch on. */
type Where = 'bar' | 'words' | 'work' | 'chat' | 'news' | 'place'
/** One switch. `token` is the status bar's word for its place in a line, and `like` how that part is written there. `isApart` is no part of a look, `isBasic` stands on the first page, and `note` says what the name can't. */
export type Setting = { key: string; name: string; where: Where; isUsual: boolean; token?: string; like?: RegExp; kind?: Gauge['kind']; isApart?: boolean; isBasic?: boolean; note?: string }

const one = (where: Where, key: string, name: string, isUsual: boolean, more: Omit<Setting, 'where' | 'key' | 'name' | 'isUsual'> = {}): Setting => ({ where, key, name, isUsual, ...more })
export const SETTINGS: readonly Setting[] = [
  one('bar', 'show_context_bar', 'Context', true, { kind: 'context', isBasic: true }),
  one('bar', 'show_usage_5h', '5-hour limit', true, { kind: 'five_hour', isBasic: true }),
  one('bar', 'show_usage_7d', 'Weekly limit', true, { kind: 'seven_day', isBasic: true }),
  one('bar', 'usage_scoped', 'Model weekly', true, { kind: 'model_week' }),
  // How they look, so no part that a look picks.
  one('bar', 'usage_forecast', 'Run-out warning', true, { isApart: true, note: '▲1h20m when a limit runs out before it resets.' }),
  one('bar', 'bars_shine', 'Shine on change', true, { isApart: true }),
  one('words', 'show_model', 'Model', true, { token: 'model', like: likeOf('model') }),
  one('words', 'show_effort', 'Effort', true, { token: 'effort', like: likeOf('effort') }),
  one('words', 'show_fast_mode', 'Fast mode', true, { token: 'fast_mode', like: likeOf('fast'), isApart: true }),
  one('words', 'show_directory', 'Folder', true, { token: 'dir', isBasic: true }),
  one('words', 'show_branch', 'Git branch', true, { token: 'branch', isBasic: true }),
  one('words', 'show_lines_changed', 'Lines changed', true, { token: 'lines_changed', like: likeOf('lines') }),
  one('words', 'show_dirty_count', 'Changed files', true, { token: 'dirty', like: /\d dirty$/ }),
  one('words', 'show_ahead_behind', 'Push and pull', true, { token: 'ahead_behind', like: /^[↓↑]\d+( ↑\d+)?$/ }),
  one('words', 'show_stash', 'Stashes', true, { token: 'stash', like: /stash:\d/ }),
  one('words', 'show_pr', 'Pull request', true, { token: 'pr', like: /^PR #\d/ }),
  one('words', 'show_worktree', 'Worktree', true, { token: 'worktree', like: /^⊞ / }),
  one('words', 'show_agent', 'Name from --agent', true, { token: 'agent', like: /^▸ / }),
  one('words', 'show_vim_mode', 'Vim mode', true, { token: 'vim', like: /^(NORMAL|INSERT|REPLACE|VISUAL.*)$/ }),
  one('work', 'show_activity', "Claude's work", true, { token: 'activity', isBasic: true }),
  one('work', 'show_tool_counts', 'What got done', true, { note: 'files, commands and failures, on the right.' }),
  // Only known to the moving bars.
  one('work', 'bars_warm', 'Warm or cold', true, { isApart: true, note: 'how long your next message stays cheap.', isBasic: true }),
  one('work', 'bars_emoji', 'Emojis', false, { isApart: true, isBasic: true }),
  one('work', 'bars_agent_list', 'Agent list', true, { isApart: true, note: 'the rows of agents under the message box.', isBasic: true }),
  one('work', 'subagent_rows', 'Agent list in my colours', true, { isApart: true }),
  one('chat', 'show_tokens', 'Tokens', false, { token: 'tokens', like: likeOf('tokens') }),
  one('chat', 'show_duration', 'Time', true, { token: 'duration', like: likeOf('time'), isBasic: true }),
  one('chat', 'show_cost', 'Cost', true, { token: 'cost', like: likeOf('cost'), isBasic: true }),
  one('chat', 'show_cost_rate', 'Cost per hour', false, { token: 'cost_rate', like: likeOf('rate') }),
  one('chat', 'show_chat_above', 'Also next to the folder', true),
  // It asks a website, so no look switches it on. No `like`: an outage that the status bar tells is never hidden here, whatever the file seems to say.
  one('news', 'show_claude_status', 'Claude status', false, { token: 'claude_status', isApart: true, note: 'shows only when Claude has trouble. It asks status.claude.com.', isBasic: true }),
  // No token: the card of a limit tells of it, whatever stands in the status bar's lines.
  one('news', 'show_usage_promo', '2x usage', true, { isApart: true, note: 'shows while Anthropic gives you more usage.' }),
  one('news', 'auto_update', 'Update by itself', false, { isApart: true, note: 'the status bar installs its own new versions.' }),
  one('place', 'bars_under', 'Under the message box', false),
  one('place', 'words_under', 'Folder and numbers under the message box', true),
]

// ---- What there are more than two ways for ----

/** What the status bar takes where nobody says anything. */
const USUAL_VALUES: Readonly<Record<string, string>> = {
  usage_label: 'countdown',
  bar_gradient: 'true',
  dir_style: 'auto',
  icon_set: 'classic',
  use_icons: 'true',
  claude_status_min: 'major',
  bars_keep_warm: 'off',
}
type Option = { value: string; label: string; sets: Readonly<Record<string, string>> }
/** `odd` is what a value that stands in none of the options comes down to, and `note` says what the name can't. */
export type Choice = { key: string; name: string; where: Where; isBasic?: boolean; odd: string; note?: string; options: readonly Option[] }
export const CHOICES: readonly Choice[] = [
  { key: 'times', name: 'Limit times', where: 'bar', isBasic: true, odd: 'clock', options: [{ value: 'left', label: 'Time left (2h20m)', sets: { usage_label: 'countdown' } }, { value: 'clock', label: 'When it resets (2pm)', sets: { usage_label: 'clock' } }] },
  { key: 'colours', name: 'Bar colours', where: 'bar', isBasic: true, odd: 'flat', options: [{ value: 'theme', label: 'Of the theme', sets: { bar_gradient: 'true' } }, { value: 'heat', label: 'Green to red', sets: { bar_gradient: 'heat' } }, { value: 'flat', label: 'One colour', sets: { bar_gradient: 'false' } }] },
  { key: 'folder', name: 'Folder', where: 'words', odd: 'full', options: [{ value: 'auto', label: 'Short when there is no room', sets: { dir_style: 'auto' } }, { value: 'full', label: 'Always the full path', sets: { dir_style: 'full' } }, { value: 'last', label: 'Only the last folder', sets: { dir_style: 'basename' } }] },
  { key: 'icons', name: 'Icons', where: 'words', odd: 'classic', options: [{ value: 'classic', label: 'Classic', sets: { icon_set: 'classic', use_icons: 'true' } }, { value: 'modern', label: 'Modern', sets: { icon_set: 'modern', use_icons: 'true' } }, { value: 'none', label: 'None', sets: { use_icons: 'false' } }] },
  // Only known to the moving bars.
  { key: 'keep', name: 'Keep warm', where: 'work', isBasic: true, odd: 'off', note: 'about once an hour it asks Claude a hidden question of one word, in each open chat. Your next message is then cheap. It uses a little of your limits.', options: [{ value: 'off', label: 'Off', sets: { bars_keep_warm: 'off' } }, ...['2', '4', '8'].map(value => ({ value, label: `For ${value} hours`, sets: { bars_keep_warm: value } }))] },
  { key: 'trouble', name: 'Tell me about', where: 'news', odd: 'big', options: [{ value: 'big', label: 'Big trouble only', sets: { claude_status_min: 'major' } }, { value: 'all', label: 'Small trouble too', sets: { claude_status_min: 'minor' } }] },
]
/** What the script makes of a value, where that is another one's. Nothing between the quotes is a value too. */
const meant = (key: string, value: string): string => (key === 'use_icons' ? String(value === 'true') : key === 'claude_status_min' && value === 'maintenance' ? 'minor' : value)
export function chosenIn(text: string, { key: name, options, odd }: Choice): string {
  // This one spends, so a line that only looks like the setting doesn't count.
  if (name === 'keep' && !isListed(text, 'bars_keep_warm')) return odd
  return options.find(({ sets }) => Object.entries(sets).every(([key, value]) => meant(key, valueIn(text, key) ?? USUAL_VALUES[key]!) === value))?.value ?? odd
}

// ---- What it says ----

/** The last one that sets a key counts, also behind another one on its line. What follows a `#` or stands in quotes is no setting. */
const last = (text: string, key: string): string | undefined => [...text.matchAll(new RegExp(`^(?:(?:[^#\\n"']|"[^"\\n]*"|'[^'\\n]*')*[; \\t])?${key}=("[^"\\n]*"|'[^'\\n]*'|[^\\s#;]*)`, 'gm'))].at(-1)?.[1]
const bare = (value: string): string => value.replace(/^["']|["']$/g, '')
/** What a key is set to. */
export function valueIn(text: string, key: string): string | undefined {
  const value = last(text, key)
  return value === undefined ? undefined : bare(value)
}

/** Nothing in it for bash to work out, so its words can stand in another line without doing something there. */
const PLAIN = `"[^"'\`$\\\\\\n]*"|'[^"'\`$\\\\\\n]*'|[\\w.-]*`
const isPlain = (value: string): boolean => new RegExp(`^(?:${PLAIN})$`).test(value)
/** Every line that names the key only sets it, and does nothing else. */
const isListed = (text: string, key: string): boolean => (text.match(new RegExp(`^[^#\\n]*\\b${key}\\b.*$`, 'gm')) ?? []).every(line => new RegExp(`^${key}=(?:${PLAIN})(?:[ \\t]+#.*|[ \\t]*)$`).test(line))
/** Whether what is read here is sure to be what bash makes of it: a person may have written an `if`, or text that only looks like a setting. */
const isSure = (text: string, key: string): boolean => !/^[^#\n]*(?:\b(?:if|case|for|while|until|source)\b|(?:^|[;&|])[ \t]*\.[ \t]|<<|\(\)|\\\r?$)/m.test(text) && isListed(text, key)

/** `__ALL__` is every part but the line of what Claude is doing. */
const PRESETS: Record<string, readonly [string, string, string]> = {
  'three-line': ['vim model agent effort fast_mode context usage_5h usage_7d usage_promo tokens duration claude_status cost cost_rate update', 'dir branch lines_changed dirty ahead_behind stash pr worktree', 'activity'],
  stacked: ['dir branch model context usage_5h usage_7d usage_promo claude_status cost', 'lines_changed dirty ahead_behind stash pr duration worktree update', 'activity'],
  classic: ['__ALL__', 'activity', ''],
}
function presetIn(text: string): readonly [string, string, string] {
  const name = valueIn(text, 'layout') ?? ''
  return Object.hasOwn(PRESETS, name) ? PRESETS[name]! : PRESETS.classic!
}
/** Its three lines, as they are written, quotes and all. */
const linesIn = (text: string): string[] => presetIn(text).map((usual, i) => last(text, `line${i + 1}`) ?? `"${usual}"`)
const wordsIn = (line: string): string[] => bare(line).split(/\s+/).filter(word => word !== '')
/** Other words in the quotes that a line had. */
function written(line: string, words: readonly string[]): string {
  const quote = line.startsWith("'") ? "'" : '"'
  return `${quote}${words.join(' ')}${quote}`
}
/** It only means that when it stands alone. */
const isAll = (line: string): boolean => wordsIn(line).join(' ') === '__ALL__'
const has = (line: string, token: string): boolean => wordsIn(line).includes(token) || (isAll(line) && token !== 'activity')

/** The status bar still takes an older name for the weekly limit, over the new one. */
const keyIn = (text: string, key: string): string => (key === 'show_usage_7d' && /^(true|false)$/.test(valueIn(text, 'show_usage_weekly') ?? '') ? 'show_usage_weekly' : key)
/** A part shows when it is switched on and stands in one of the lines. */
export const isOn = (text: string, { key, isUsual, token }: Setting): boolean => ((key === 'usage_forecast' ? valueIn(text, key) || undefined : valueIn(text, keyIn(text, key))) ?? String(isUsual)) === 'true' && (token === undefined || linesIn(text).some(line => has(line, token)))
const settingOf = (key: string): Setting => SETTINGS.find(some => some.key === key)!
export const isSet = (text: string, key: string): boolean => isOn(text, settingOf(key))
/** The bars that are switched off. */
export const hiddenIn = (text: string): Gauge['kind'][] => SETTINGS.flatMap(some => (some.kind !== undefined && !isOn(text, some) ? [some.kind] : []))
/** What is switched off goes at once, though the status bar writes it until its next turn. */
export const goneIn = (text: string): RegExp[] => [
  ...SETTINGS.flatMap(some => (some.like !== undefined && !isOn(text, some) ? [some.like] : [])),
  // These two are written as one.
  ...(isSet(text, 'show_directory') || isSet(text, 'show_branch') ? [] : [likeOf('place')]),
]

// ---- What is picked ----

/** `usual` is how it comes, before anybody picks anything. */
type Ready = 'usual' | 'simple' | 'full'
export type Look = Ready | 'own'
/** The bars, and which model at which effort: one row. What the chat has used is then told in the panel alone, as much of it as before. */
const SIMPLE: readonly string[] = ['show_context_bar', 'show_usage_5h', 'show_usage_7d', 'usage_scoped', 'show_model', 'show_effort']
export type Picks = Readonly<Record<string, boolean>>
export const picksOf = (look: Ready): Picks => Object.fromEntries(SETTINGS.filter(({ where, token, isApart }) => where !== 'place' && isApart !== true && (look !== 'simple' || where !== 'chat' || token === undefined)).map(({ key, isUsual }) => [key, look === 'usual' ? isUsual : look === 'full' || SIMPLE.includes(key)]))
export function lookOf(text: string): Look {
  const isLike = (look: Ready): boolean => Object.entries(picksOf(look)).every(([key, is]) => isSet(text, key) === is)
  return (['simple', 'usual', 'full'] as const).find(isLike) ?? 'own'
}
/** In the status bar under the message box, where only a terminal has one. Above it, unless somebody picked that. */
export const isUnder = (text: string): boolean => isSet(text, 'bars_under')
/** The bars above the message box, and the folder and the numbers under it, in the status bar's own row. */
export const isSplit = (text: string): boolean => isSet(text, 'words_under')
export const themeOf = (text: string): string => {
  const name = valueIn(text, 'colour_theme') ?? ''
  return THEME_NAMES.includes(name) ? name : 'default'
}

// ---- The block ----

const FROM = '# >>> Picked in the settings tab of the moving bars. It wins over the lines above.'
const TO = '# <<< Without these lines everything is as it was.'
const BLOCK = new RegExp(`(?:^|\\n)${FROM.replaceAll('.', '\\.')}\\r?\\n((?:\\w+=(?:${PLAIN})\\r?\\n)*)${TO.replaceAll('.', '\\.')}(?:\\r?\\n|$)`)
/** What stands in it, or nothing. Anything else in there is a person's, and then it is none of ours. */
export const blockIn = (text: string): string => BLOCK.exec(text)?.[1] ?? ''
/** The file with other lines in it, or without it. */
export function withBlock(text: string, lines: string): string {
  let own = text
  while (BLOCK.test(own)) own = own.replace(BLOCK, found => (found.startsWith('\n') ? '\n' : ''))
  if (lines === '') return own
  // After a backslash the next line belongs to that one.
  return `${own}${own === '' || own.endsWith('\n') ? '' : '\n'}${/\\\r?\n?$/.test(own) ? '\n' : ''}${FROM}\n${lines}${TO}\n`
}

/** The entries of the block that count: what a person wrote below it has the last word. */
function standingIn(text: string): Map<string, string> {
  const block = blockIn(text)
  return new Map([...block.matchAll(/^(\w+)=/gm)].map(([, key]) => [key!, last(block, key!) ?? ''] as const).filter(([key, value]) => valueIn(text, key) === bare(value)))
}
const said = (entries: ReadonlyMap<string, string>): string => [...entries].map(([key, value]) => `${key}=${value}\n`).join('')
/** The same as lines, to go back to. */
export const countingIn = (text: string): string => said(standingIn(text))

/** A part that stands in no line can't show, so it gets a place in the one where it usually is. */
function placed(text: string, token: string): [key: string, line: string] | null {
  const lines = linesIn(text)
  if (lines.some(line => has(line, token))) return null
  const isWork = token === 'activity'
  const usual = isWork ? presetIn(text).indexOf('activity') : PRESETS['three-line']!.findIndex(line => has(line, token))
  const isFit = (line: string | undefined): boolean => line !== undefined && wordsIn(line).some(word => word !== 'activity')
  const at = isWork ? (isAll(lines[usual]!) ? lines.findIndex(line => !isAll(line)) : usual) : isFit(lines[usual]) ? usual : Math.max(0, lines.findIndex(isFit))
  const line = lines[at]
  // Without a line of its own it has the layout's, so that has to be sure.
  const key = last(text, `line${at + 1}`) === undefined ? 'layout' : `line${at + 1}`
  if (line === undefined || !isPlain(line) || !isListed(text, key)) throw new Error(`${key} in statusline.conf is written in a way that this tab can't change.`)
  const words = wordsIn(line)
  // The line of what Claude is doing is the last on its line.
  const end = words.at(-1) === 'activity' ? words.length - 1 : words.length
  return [`line${at + 1}`, written(line, words.toSpliced(end, 0, token))]
}

/** The file with these switched on or off, or with another theme, or with one option of a choice. */
export function changed(text: string, picks: Picks, theme?: string, chosen?: { key: string; value: string }): string {
  const own = withBlock(text, '')
  const kept = standingIn(text)
  // The older name is only for a person who still has it.
  const [older, weekly] = ['show_usage_weekly', kept.get('show_usage_weekly')]
  if (weekly !== undefined && keyIn(own, 'show_usage_7d') !== older) {
    kept.delete(older)
    kept.set('show_usage_7d', weekly)
  }
  const now = (): string => withBlock(own, said(kept))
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
      if (token !== undefined && mine !== undefined && isPlain(mine) && !has(line, token)) kept.set(`line${i + 1}`, written(mine, wordsIn(mine).filter(word => word !== token)))
    })
    kept.delete(key)
    if (isOn(now(), one) || !isSure(own, key)) kept.set(key, 'false')
  }
  if (theme !== undefined && THEME_NAMES.includes(theme)) kept.set('colour_theme', theme)
  const option = CHOICES.find(({ key }) => key === chosen?.key)?.options.find(({ value }) => value === chosen?.value)
  for (const [key, value] of Object.entries(option?.sets ?? {})) kept.set(key, value)
  // What the lines above are sure to say too is not said again.
  const usual = (key: string): string | undefined => valueIn(own, key) ?? (key === 'colour_theme' ? 'default' : /^line[123]$/.test(key) ? bare(linesIn(own)[Number(key[4]) - 1]!) : SETTINGS.some(some => some.key === key) ? String(settingOf(key).isUsual) : USUAL_VALUES[key])
  for (const [key, value] of kept) if (bare(value) === usual(key) && isSure(own, key)) kept.delete(key)
  return now()
}

/** Whether Claude Code's list of agents under the message box is out of sight. Only while the row above the box tells of them, so that they are always somewhere. */
export const isListHidden = (conf: string, hasBar: boolean): boolean => !isSet(conf, 'bars_agent_list') && isSet(conf, 'show_activity') && !(hasBar && isUnder(conf))
