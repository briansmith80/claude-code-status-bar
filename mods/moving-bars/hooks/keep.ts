// Keeping a chat warm while the person is away. Shortly before Claude's servers
// forget the chat, the mod asks a hidden question of one word. That reads the
// chat cheaply and starts the hour again, so the person's next message need not
// pay for all of it. This module only says when, and until when.

import type { Keeping, Limit, ModelLimit, Warmth } from '../types'
import { WORTH } from './busy'
import { valueIn } from './conf'
import { isClose } from './warning'

/** The setting, off as it comes. Any other word is off too: it must never spend on a guess. */
export const KEEP = 'bars_keep_warm'
const HOUR = 3600e3
/** How long after the chat's last own request it is kept warm. */
export const keepMsIn = (conf: string): number => ({ 2: 2, 4: 4, 8: 8 })[valueIn(conf, KEEP) ?? '']! * HOUR || 0

/** Looked at once a minute, so there are a few tries. */
const LEAD_MS = 5 * 60e3
/** Nearer to the end the answer may come too late, and would then pay for the whole chat. */
const LATE_MS = 30e3
export const TRIES = 3

export const ASKS = 'Reply with the single word ok. Do not think it over.'

/** What is known of the nudges. Another end than the last nudge brought means that the chat itself was used since. */
export const followed = (warm: Warmth, was: Keeping | null): Keeping => (was !== null && Math.abs(was.until - warm.until) < 1000 ? was : { from: warm.until - warm.keeps, until: warm.until, fails: 0, isOver: false })

type Known = { warm: Warmth | null; keeping: Keeping | null; ms: number; limits: readonly (Limit | ModelLimit)[] }
/** Until when it stays warm, or null where nothing is done for that (any more). Where the servers keep a chat for five minutes only, so many nudges would cost more than they save. */
export function keptTill({ warm, keeping, ms, limits }: Known, now: number): number | null {
  if (ms === 0 || warm === null || warm.keeps < HOUR || warm.tokens < WORTH || warm.until <= now) return null
  const { from, isOver } = followed(warm, keeping)
  return isOver || warm.until >= from + ms || limits.some(limit => isClose(limit, now)) ? null : from + ms
}
export function isDue(known: Known, now: number): boolean {
  const left = (known.warm?.until ?? 0) - now
  return left > LATE_MS && left <= LEAD_MS && keptTill(known, now) !== null
}

type Reply = { isAnswered: boolean; reason?: string; usage?: { cache_read_input_tokens?: number } }
/** After a nudge: `after` is what Claude Code says of the chat now. It is over when it did not help, as the next one would only cost again. */
export function nudged(warm: Warmth, was: Keeping | null, reply: Reply, after: Warmth | null): Keeping {
  const { from, fails } = followed(warm, was)
  if (!reply.isAnswered) return { from, until: warm.until, fails: fails + 1, isOver: reply.reason === 'nothing-to-fork' || fails + 1 >= TRIES }
  const isCheap = (reply.usage?.cache_read_input_tokens ?? 0) >= warm.tokens / 2
  return { from, until: after?.until ?? warm.until, fails: 0, isOver: !isCheap || after === null || after.until <= warm.until }
}
