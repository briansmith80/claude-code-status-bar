// The weekly limit that some accounts have for one model, beside the one for
// all of them. Claude Code tells no mod of it, so it comes from what the status
// bar's script asked for and wrote down. Without the status bar, or on an
// account that has none, there is nothing to tell.

import type { ModelLimit } from '../types'
import { clean } from './busy'
import { cutTo } from './cells'

/** The script writes it anew after so many seconds, and trusts it for six times as long. */
const FRESH_SECS = 600
const TRUSTED = 6
/** As much of the name as the status bar shows. */
const NAME_WIDE = 12

type Kept = { kind?: unknown; percent?: unknown; resets_at?: unknown; scope?: { model?: { display_name?: unknown } | null } | null }

/** What `.statusline-usage-cache` holds of it, unless `statusline.conf` says not to show it. The highest, should there be more. */
export function modelLimitFrom(kept: string, conf: string, now: number): ModelLimit | null {
  const last = (key: string): string | undefined => [...conf.matchAll(new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*["']?(\\w+)`, 'gm'))].at(-1)?.[1]
  const [, secs, json] = /^([1-9][0-9]{9}) (\{[\s\S]*)$/.exec(kept) ?? []
  const at = Number(secs) * 1000
  if (json === undefined || (last('usage_scoped') ?? 'true') !== 'true' || now - at > (Number(last('usage_cache_seconds')) || FRESH_SECS) * TRUSTED * 1000) return null
  let all: unknown
  try {
    all = (JSON.parse(json) as { limits?: unknown }).limits
  } catch {
    return null
  }
  const some = (Array.isArray(all) ? (all as (Kept | null)[]) : []).flatMap((one): ModelLimit[] => {
    const name = one?.scope?.model?.display_name
    const resetAt = Date.parse(String(one?.resets_at))
    if (one?.kind !== 'weekly_scoped' || typeof one.percent !== 'number' || !Number.isFinite(one.percent) || typeof name !== 'string' || clean(name) === '' || !(resetAt > now)) return []
    return [{ kind: 'model_week', model: cutTo(clean(name), NAME_WIDE), used: Math.max(0, Math.min(100, one.percent)), resetAt, at }]
  })
  return some.sort((a, b) => b.used - a.used)[0] ?? null
}
