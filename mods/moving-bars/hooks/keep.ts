// Keeping a chat warm while the person is away. Shortly before Claude's servers
// forget the chat, the mod asks a hidden question of one word. That reads the
// chat cheaply and starts the hour again, so the person's next message need not
// pay for all of it. This module only says when, and until when.

import type { Keeping, Limit, ModelLimit, Warmth } from '../types'
import { WORTH } from './busy'
import { CHOICES, chosenIn } from './conf'
import { isClose } from './warning'

const HOUR = 3600e3
const SETTING = CHOICES.find(({ key }) => key === 'keep')!
/** How long after the chat's last own request it is kept warm. Off as it comes, and for any word it doesn't know: it must never spend on a guess. */
export const keepMsIn = (conf: string): number => (Number(chosenIn(conf, SETTING)) || 0) * HOUR

/** Looked at once a minute, so there are a few tries. */
const LEAD_MS = 5 * 60e3
/** Nearer to the end the answer may come too late, and would then pay for the whole chat. */
const LATE_MS = 30e3
export const TRIES = 3

export const ASKS = 'Reply with the single word ok. Do not think it over.'

/** What is known of the nudges. A later end than the last nudge brought means that the chat itself was used since. */
export const followed = (warm: Warmth, was: Keeping | null): Keeping => (was !== null && warm.until < was.until + 1000 ? was : { from: warm.until - warm.keeps, until: warm.until, fails: 0, isOver: false })

export type Known = { warm: Warmth | null; keeping: Keeping | null; ms: number; limits: readonly (Limit | ModelLimit)[] }
/** Until when it stays warm, or null where nothing is done for that (any more). Where the servers keep a chat for five minutes only, so many nudges would cost more than they save. */
export function keptTill({ warm, keeping, ms, limits }: Known, now: number): number | null {
  if (ms === 0 || warm === null || warm.keeps < HOUR || warm.tokens < WORTH || warm.until - now <= LATE_MS) return null
  const { from, isOver } = followed(warm, keeping)
  return isOver || warm.until >= from + ms || limits.some(limit => isClose(limit, now)) ? null : from + ms
}
export const isDue = (known: Known, now: number): boolean => keptTill(known, now) !== null && known.warm!.until - now <= LEAD_MS

type Reply = { isAnswered: boolean; reason?: string; usage?: { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } }
/** After a nudge: `after` is what Claude Code says of the chat now, or null where it says nothing: then the end can be no later than an hour from `now`. It is over when it did not help, as the next one would only cost again. */
export function nudged(warm: Warmth, was: Keeping | null, reply: Reply, after: Warmth | null, now: number): Keeping {
  const { from, fails } = followed(warm, was)
  const { input_tokens: fresh = 0, cache_creation_input_tokens: written = 0, cache_read_input_tokens: cheap = 0 } = reply.usage ?? {}
  // A good one pays in full for its own line alone, some twenty tokens.
  const isCheap = cheap >= warm.tokens / 2 && fresh + written <= warm.tokens / 10
  const until = after?.until ?? now + warm.keeps
  // One without an answer may have been paid for, and may have moved the end: that is still no use of the chat.
  if (!reply.isAnswered) return { from, until, fails: fails + 1, isOver: reply.reason === 'nothing-to-fork' || (reply.usage !== undefined && !isCheap) || fails + 1 >= TRIES }
  return { from, until, fails: 0, isOver: !isCheap || after === null || after.until <= warm.until }
}
