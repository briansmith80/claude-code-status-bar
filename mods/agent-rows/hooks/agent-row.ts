// agent-row.ts - pure formatting for the agent panel rows.
//
// A port of statusline-subagent.js (the deprecated `subagentStatusLine`
// renderer) with the same output: status icon, description, elapsed time,
// tokens, tok/s rate and a sparkline, colours from the same themes. No I/O
// here, so `register.ts` and the tests share it.

export type Palette = { ok: string; warn: string; err: string; dim: string; reset: string }

export type RowInput = {
  status: string
  label?: string
  description?: string
  name?: string
  type?: string
  startTime?: number
  tokenCount?: number
  tokenSamples?: readonly number[]
}

// Claude Code takes a token sample about every five seconds.
const TICK_SECONDS = 5
const SPARK_CHARS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█']

type Colours = Omit<Palette, 'reset'>

const DEFAULT_THEME: Colours = { ok: '\x1b[0;32m', warn: '\x1b[0;33m', err: '\x1b[0;31m', dim: '\x1b[0;90m' }
const MONO: Colours = { ok: '', warn: '', err: '', dim: '' }

const THEMES: Partial<Record<string, Colours>> = {
  'default':     DEFAULT_THEME,
  'nord':        { ok: '\x1b[38;5;108m', warn: '\x1b[38;5;179m', err: '\x1b[38;5;174m', dim: '\x1b[38;5;60m' },
  'dracula':     { ok: '\x1b[38;5;84m',  warn: '\x1b[38;5;228m', err: '\x1b[38;5;210m', dim: '\x1b[38;5;61m' },
  'solarized':   { ok: '\x1b[38;5;64m',  warn: '\x1b[38;5;136m', err: '\x1b[38;5;160m', dim: '\x1b[38;5;240m' },
  'tokyo-night': { ok: '\x1b[38;5;149m', warn: '\x1b[38;5;179m', err: '\x1b[38;5;204m', dim: '\x1b[38;5;59m' },
  'catppuccin':  { ok: '\x1b[38;5;150m', warn: '\x1b[38;5;223m', err: '\x1b[38;5;211m', dim: '\x1b[38;5;243m' },
  'mono':        MONO,
}

// statusline.conf: `key=value` lines, optional quotes, `#` comments.
export function parseConf(text: string): Record<string, string> {
  const conf: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([a-z_]+)\s*=\s*("?)([^"#]*)\2\s*(#.*)?$/)
    if (m?.[1]) conf[m[1]] = (m[3] ?? '').trim()
  }
  return conf
}

export function palette(theme: string | undefined, noColor: boolean): Palette {
  if (noColor) return { ...MONO, reset: '' }
  const colours = (theme && THEMES[theme]) || DEFAULT_THEME
  return { ...colours, reset: colours === MONO ? '' : '\x1b[0m' }
}

// Strip escape sequences and control characters from model-written text.
export function sanitize(value: unknown): string {
  if (!value) return ''
  return String(value)
    .replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '')
    .replace(/\x1b\][^\x07]*\x07/g, '')
    .replace(/\x1b\][^\x1b]*\x1b\\/g, '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .slice(0, 60)
}

function visibleLength(s: string): number {
  return s.replace(/\x1b\[[0-9;]*m/g, '').length
}

function formatDuration(secs: number): string {
  if (secs >= 3600) return `${Math.floor(secs / 3600)}h${Math.floor((secs % 3600) / 60)}m`
  if (secs >= 60) return `${Math.floor(secs / 60)}m${secs % 60}s`
  return `${secs}s`
}

function formatTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 1000) return `${n} tok`
  const k = n / 1000
  return `${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')}k tok`
}

// Cumulative token readings, from the agent's first request on. Readings of 0
// come before it; counting the jump from 0 to its starting context as burn
// would inflate the rate and flatten the sparkline.
function readings(samples: readonly number[] | undefined): number[] {
  const nums = (samples ?? []).filter(Number.isFinite)
  const first = nums.findIndex(v => v > 0)
  return first === -1 ? [] : nums.slice(first)
}

// Tokens per second over the sample window.
function tokenRate(samples: readonly number[] | undefined): number {
  const nums = readings(samples)
  const first = nums[0]
  const last = nums[nums.length - 1]
  if (nums.length < 2 || first === undefined || last === undefined) return 0
  const span = last - first
  return span > 0 ? span / ((nums.length - 1) * TICK_SECONDS) : 0
}

// Mini sparkline from the last few per-sample deltas.
function sparkline(samples: readonly number[] | undefined): string {
  const nums = readings(samples)
  if (nums.length < 3) return ''
  const deltas = nums.slice(1).map((v, i) => Math.max(0, v - (nums[i] ?? v)))
  const recent = deltas.slice(-8)
  const max = Math.max(...recent)
  if (max <= 0) return ''
  return recent.map(d => SPARK_CHARS[Math.min(7, Math.floor((d / max) * 7.999))]).join('')
}

function statusIcon(status: string, clr: Palette): { icon: string; colour: string } {
  switch (status) {
    case 'running': return { icon: '⚒', colour: clr.warn }
    case 'completed': return { icon: '✓', colour: clr.ok }
    case 'failed':
    case 'killed': return { icon: '✗', colour: clr.err }
    case 'pending': return { icon: '◌', colour: clr.dim }
    default: return { icon: '⚒', colour: clr.dim } // waiting, idle
  }
}

export function rowText(row: RowInput): string {
  return sanitize(row.label || row.description || row.name || row.type || 'task')
}

// One description width for every row, so the numbers line up.
export function descWidthFor(rows: readonly RowInput[]): number {
  return Math.min(44, Math.max(8, ...rows.map(r => rowText(r).length)))
}

export function renderRow(row: RowInput, descWidth: number, columns: number, clr: Palette, now: number): string {
  const { icon, colour } = statusIcon(row.status, clr)
  let desc = rowText(row)
  if (desc.length > descWidth) desc = desc.slice(0, descWidth - 1) + '…'

  const meta: string[] = []
  const started = Number(row.startTime)
  if (Number.isFinite(started) && started > 0 && now > started) {
    meta.push(formatDuration(Math.round((now - started) / 1000)))
  }
  const tok = formatTokens(Number(row.tokenCount))
  if (tok) meta.push(tok)

  const rate = tokenRate(row.tokenSamples)
  const rateText = rate >= 1 ? `${Math.round(rate)} tok/s` : ''
  const spark = sparkline(row.tokenSamples)

  const build = (withRate: boolean, withSpark: boolean): string => {
    const parts = meta.slice()
    if (withRate && rateText) parts.push(withSpark && spark ? `${rateText} ${spark}` : rateText)
    const metaText = parts.length ? `  ${clr.dim}${parts.join(' · ')}${clr.reset}` : ''
    return `${colour}${icon}${clr.reset} ${desc.padEnd(descWidth)}${metaText}`
  }

  // Fit the row: drop the sparkline first, then the rate, then shorten the text.
  let content = build(true, true)
  if (visibleLength(content) > columns) content = build(true, false)
  if (visibleLength(content) > columns) content = build(false, false)
  if (visibleLength(content) > columns) {
    // Only the icon and a space remain beside the text: give it the rest.
    const room = Math.max(8, columns - 2)
    if (desc.length > room) desc = desc.slice(0, room - 1) + '…'
    content = `${colour}${icon}${clr.reset} ${desc}`
  }
  return content.replace(/\s+$/, '')
}
