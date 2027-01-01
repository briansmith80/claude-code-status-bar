// The status bar's themes, mirrored from apply_theme / apply_palette in
// statusline-command.sh (roles: bar_ok bar_med bar_high pace ramp0..3).
// tests/moving_bars.bats in the repo fails when the two drift apart.

export type Theme = {
  ok: string
  med: string
  high: string
  pace: string
  ramp: string[] | null // null = no gradient (mono)
}

const HEAT = ['#2ecc40', '#ffdc00', '#ff851b', '#ff4136']

const p = (s: string) => s.split(' ').map(h => `#${h}`)
const named = (ok: string, med: string, high: string, pace: string, ramp: string): Theme => ({
  ok: `#${ok}`, med: `#${med}`, high: `#${high}`, pace: `#${pace}`, ramp: p(ramp),
})

export const THEMES: Record<string, Theme> = {
  default: { ok: '#2ecc40', med: '#ffdc00', high: '#ff4136', pace: '#ff00af', ramp: HEAT },
  nord: named('a3be8c', 'ebcb8b', 'bf616a', '5e81ac', 'a3be8c ebcb8b d08770 bf616a'),
  dracula: named('50fa7b', 'f1fa8c', 'ff5555', 'ff79c6', '50fa7b f1fa8c ffb86c ff5555'),
  solarized: named('859900', 'b58900', 'dc322f', 'd33682', '859900 b58900 cb4b16 dc322f'),
  'tokyo-night': named('9ece6a', 'e0af68', 'f7768e', 'ff007c', '9ece6a e0af68 ff9e64 f7768e'),
  catppuccin: named('a6e3a1', 'f9e2af', 'f38ba8', 'f5c2e7', 'a6e3a1 94e2d5 f9e2af fab387'),
  matrix: named('008f11', '00ff00', '9eff5e', 'd6ffd6', '005f00 008f11 00cc33 00ff00'),
  mono: { ok: '#9aa4b2', med: '#9aa4b2', high: '#9aa4b2', pace: '#8a919c', ramp: null }, // mid-greys read on light and dark
}

export const THEME_NAMES = Object.keys(THEMES)

/** How the words after a bar are written. `warnAt` is the percent from which the context warns, or null for as Claude Code does it: close to the compact point. */
export type Says = { isClock: boolean; hasForecast: boolean; warnAt: number | null }
export const USUAL: Says = { isClock: false, hasForecast: true, warnAt: null }
/** No percentage gets there. */
const NEVER = 101
/** `hasShine` is for the mod alone: a shine runs along a bar when it moves. */
export type Look = { theme: Theme; gradient: 'true' | 'false' | 'heat'; hasShine: boolean; says: Says }

export const DEFAULT_LOOK: Look = { theme: THEMES.default!, gradient: 'true', hasShine: true, says: USUAL }

// Reads these settings the way the bar does: the conf is sourced as shell, so
// the last uncommented assignment wins, and an odd value means what it means there.
export function parseConf(text: string): Look {
  let themeName = 'default'
  let gradient: Look['gradient'] = 'true'
  let hasShine = true
  const says: Says = { ...USUAL }
  // Several can stand on one line, and what follows a `#` is none.
  for (const word of text.split(/\r?\n/).flatMap(line => line.replace(/(^|\s)#.*$/, '').split(/[;\s]+/))) {
    const m = /^(colour_theme|bar_gradient|bars_shine|usage_label|usage_forecast|context_warn_threshold)=["']?([\w-]*)["']?(?=[#&|]|$)/.exec(word)
    if (!m) continue
    const value = m[2]!
    if (m[1] === 'colour_theme') themeName = value
    else if (m[1] === 'bars_shine') hasShine = value === 'true'
    else if (m[1] === 'usage_label') says.isClock = value !== 'countdown'
    else if (m[1] === 'usage_forecast') says.hasForecast = value === 'true' || value === ''
    else if (m[1] === 'context_warn_threshold') says.warnAt = value === 'auto' || value === '' ? null : /^\d+$/.test(value) ? Number(value) : NEVER
    else gradient = value === 'true' || value === 'heat' ? value : 'false'
  }
  // Own names only: `constructor` and the like are on every object.
  return { theme: THEME_NAMES.includes(themeName) ? THEMES[themeName]! : THEMES.default!, gradient, hasShine, says }
}

// What the fill is painted with: a gradient's stops, or one flat colour.
export function fillFor(look: Look, used: number): string[] {
  const t = look.theme
  if (look.gradient === 'heat' && t.ramp) return HEAT
  if (look.gradient === 'true' && t.ramp) return t.ramp
  return [used >= 80 ? t.high : used >= 50 ? t.med : t.ok]
}
