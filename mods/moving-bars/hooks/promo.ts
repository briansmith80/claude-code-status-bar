// A usage promotion, such as the `2x usage` of the holidays. Claude Code tells
// no mod of it, so it comes from what the status bar's script found out and
// wrote down. Without the status bar there is nothing to tell.

import type { Promo } from '../types'
import { duration } from './pacing'

/** The script's own line, `<checked> <from> <to> <label>`, or only `<checked>`. tests/moving_bars.bats in the repo holds the two together. */
const KEPT = /^[1-9][0-9]{9} ([1-9][0-9]{9}) ([1-9][0-9]{9}) ([0-9A-Za-z.+%][0-9A-Za-z.+% ]{0,15})$/

/** What `.statusline-promo-cache` holds, unless `statusline.conf` says not to show it. */
export function promoFrom(kept: string, conf: string): Promo | null {
  const wants = [...conf.matchAll(/^\s*show_usage_promo\s*=\s*["']?(\w+)/gm)].at(-1)?.[1] ?? 'true'
  const [, from, to, label] = KEPT.exec(kept.split(/\r?\n/)[0] ?? '') ?? []
  return wants !== 'true' || label === undefined ? null : { label: label.trim(), from: Number(from) * 1000, to: Number(to) * 1000 }
}

export const isRunning = (promo: Promo | null, now: number): promo is Promo => promo !== null && now >= promo.from && now < promo.to

/** `2x usage, 6d12h left`, or nothing when none is running. */
export const bonusOf = (promo: Promo | null, now: number): string | null => (isRunning(promo, now) ? `${promo.label} usage, ${duration(Math.ceil((promo.to - now) / 1000))} left` : null)
