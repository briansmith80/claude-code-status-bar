// What is known of the limits. A session only hears of them with its own
// answers from Claude, so one that sits idle would show an old number while
// another uses the account. Every session writes down what it hears, with the
// time, and takes over what another one heard later.

import type { SessionRateLimit } from 'claude-code'

import type { Limit } from '../types'

const KINDS = ['five_hour', 'seven_day'] as const
/** Two resets closer than this are the same window: the time given wobbles a little. */
const SAME_MS = 10 * 60_000
export const isSameWindow = (a: number | undefined, b: number): boolean => a !== undefined && Math.abs(a - b) < SAME_MS

export const limitsFrom = (all: readonly SessionRateLimit[], at: number): Limit[] =>
  KINDS.flatMap(kind => {
    const found = all.find(one => one.kind === kind)
    const resetAt = Date.parse(found?.resetsAt ?? '')
    return found && Number.isFinite(found.percentUsed) && Number.isFinite(resetAt) ? [{ kind, used: Math.max(0, Math.min(100, found.percentUsed)), resetAt, at }] : []
  })

/**
 * The later one of two readings. `at` is 0 where nobody knows how old it is. Then the window that ends later is the later one,
 * and in the same window the higher number, as usage only goes up. A login to another account can move a reset back, so
 * nothing but the time counts when it is known.
 */
function later(a: Limit, b: Limit): Limit {
  if (a.at > 0 && b.at > 0) return b.at > a.at ? b : a
  if (!isSameWindow(a.resetAt, b.resetAt)) return a.resetAt > b.resetAt ? a : b
  return b.used > a.used ? b : a
}

/** Both together, one of each kind, without what is over by now. */
export const joined = (known: readonly Limit[], heard: readonly Limit[], now: number): Limit[] =>
  KINDS.flatMap(kind => {
    // A time still to come says nothing: the clock was set back since.
    const [a, b] = [known, heard].map(some => some.find(one => one.kind === kind && one.resetAt > now)).map(one => (one && one.at > now ? { ...one, at: 0 } : one))
    const one = a && b ? later(a, b) : (a ?? b)
    return one ? [one] : []
  })

/** What Claude said just now goes before all that was known, whatever that says of its age. */
export const renewed = (known: readonly Limit[], fresh: readonly Limit[], now: number): Limit[] =>
  joined(known.filter(({ kind }) => !fresh.some(one => one.kind === kind)), fresh, now)

/**
 * After an answer of Claude's, which names the limits of the account: one that is not among `stays` is another account's, and
 * goes. One that the answer names without saying when it ends is kept as it was known.
 */
export const answered = (known: readonly Limit[], fresh: readonly Limit[], stays: readonly string[], now: number): Limit[] =>
  renewed(known.filter(({ kind }) => stays.includes(kind)), fresh, now)
/** The limits that an answer left out. Once may be a slip, so only one that the answer before left out too goes. */
export const leftOut = (named: readonly string[]): string[] => KINDS.filter(kind => !named.includes(kind))

/** What another session wrote down, if it is what it should be. */
export const shared = (kept: unknown): Limit[] =>
  Array.isArray(kept) ? kept.filter((one): one is Limit => KINDS.includes(one?.kind) && [one.used, one.resetAt, one.at].every(Number.isFinite) && one.used >= 0 && one.used <= 100) : []

export const isSame = (a: readonly Limit[], b: readonly Limit[]): boolean => JSON.stringify(a) === JSON.stringify(b)
