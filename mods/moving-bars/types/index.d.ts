/** `at` is when it was heard, in milliseconds, or 0 if nobody knows. */
export type Limit = { kind: 'five_hour' | 'seven_day'; used: number; resetAt: number; at: number }
/**
 * What is in this conversation. `tokens` is null until Claude answered, also after a clear or a compact. `window` is what Claude
 * Code counts against: the model's window, or a smaller one set for compacting.
 */
export type Context = { kind: 'context'; tokens: number | null; window: number; compactAt: number | null }
/** The weekly limit of one model, which some accounts have as well. */
export type ModelLimit = { kind: 'model_week'; model: string; used: number; resetAt: number; at: number }
export type Gauge = Context | Limit | ModelLimit
/** A usage promotion: what the status bar calls it (`2x`), and from when to when it runs, in milliseconds. */
export type Promo = { label: string; from: number; to: number }
/** What can stand above the message box in place of the status bar. The promotion does so in the card of a limit, all the other `words` beside and under the bars, what Claude is doing (`busy`) under those, and a new version (`news`) on top of them. */
export type Above = Gauge['kind'] | 'promo' | 'words' | 'busy' | 'news'
/** The status bar's other words stand under the message box, in its own row: so many of them (`lead`) are beside the bars, which are `wide` columns with them. */
export type Lower = { lead: number; wide: number }
/** The status bar's own text, styles and all. `busy` is its line of what Claude is doing. */
export type Raised = { words: string; busy: string }
/** What time goes to. */
export type Spent = 'thinking' | 'tests' | 'commands' | 'agents' | 'edits' | 'reading' | 'other tools' | 'waiting for you'
/** A call that Claude made `at`: what it is about, and how long the same command took `before`. A command (`isRun`) runs since `ranAt`, which is null before and after that, and `tookMs` is how long it did. `file` is the one a tool changes. */
export type Doing = { id: string; name: string; about: string; kind: Spent; key: string; at: number; before: number | null; isRun: boolean; ranAt: number | null; tookMs: number | null; file: string | null }
/** A call that is done: how long it took, and whether it failed. */
export type Step = { name: string; about: string; at: number; ms: number; isError: boolean }
/** What came of a call the last time: how long it took, where that is known, and how often it failed in a row in this turn. */
export type Known = { says: string; ms: number | null; fails: number }
/** From a prompt to the end of Claude's work on it. `until` is null while it works, and `isCut` says that the person stopped it, or just said no to a call. `runs` are the commands among its steps, and `spent` is where the time went up to `at`. */
export type Turn = { from: number; until: number | null; steps: number; runs: number; files: string[]; isCut: boolean; spent: Partial<Record<Spent, number>>; at: number }
/** What Claude is doing in this chat, its latest steps, and what is known of its calls, the latest last. `waits` says for what it waits, and `since` when something happened last. */
export type Busy = { now: Doing[]; steps: Step[]; known: Record<string, Known>; turn: Turn | null; waits: string | null; since: number }
/** Until when Claude's servers keep this chat ready, for how long they do after each request, and how many tokens they read again once that is over. `kept` is until when the mod keeps it warm, where it does. */
export type Warmth = { until: number; keeps: number; tokens: number; kept?: number }
/** The nudges that keep a chat warm: when the chat itself was used last, until when the last nudge made it warm, how many failed in a row, and whether there are to be no more. */
export type Keeping = { from: number; until: number; fails: number; isOver: boolean }
/**
 * An agent of this chat. `isListed` says that Claude Code's own list has a row for it, and `doing` is its latest word on what it does.
 * `tokens` are those in its context, of the `window` it has. Only one that is over has a `status` that says so.
 * `ended` is when its end was seen, until the person's next message. One without an `id` is no longer known to Claude Code.
 */
export type Helper = { about: string; at: number; isListed: boolean; id?: string; status?: string; doing?: string; type?: string; model?: string; tokens?: number; window?: number; usd?: number | null; ended?: number }
/** The sides of the panel. */
export type Side = 'usage' | 'agents' | 'settings'
/** What the pointer rests on: the words of its card, and where that bar starts in a row of so many columns. `note` is one plain line more, `bonus` the promotion's. */
export type Card = { title: string; percent: string; isHigh: boolean; lines: { text: string; isAlarm: boolean }[]; note: string | null; bonus: string | null; left: number; columns: number }
/** What the panel tells beside the bars: what the context is filled with, by Claude Code's own estimate, and what the chat cost. */
export type Part = { name: string; tokens: number; color: string }
export type Filling = { parts: Part[]; usd: number | null }
/** Where the panel's button stands: at rest, asking if you are sure, at work, or with something to say about the last time. */
export type Compacting = null | 'sure' | 'runs' | { text: string; isAlarm: boolean }
/**
 * Where the update stands (`is`): nobody asked for it, at work, or what became of it. `mod` is the version of this mod that is
 * there for when Claude Code starts again. `to` is the version that an update did not reach: the status bar forgets it once it
 * has it itself.
 */
export type Updating = { is: null | 'runs' | { text: string; isAlarm: boolean }; mod: string | null; to: string | null }
/** What the settings tab says of the last change, and what stood in the file's block before it, or null where there is nothing to undo. */
export type Saved = { text: string; isAlarm: boolean; undo: string | null; made: string } | null
/** `still` keeps the bars and stops the shine and the pulse. */
export type Mode = 'moving' | 'still' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'usage-bars': { limits: Shaped<Limit[]>; kinds: Shaped<Limit['kind'][] | null>; modelLimit: Shaped<ModelLimit | null>; context: Shaped<Context | null>; warmth: Shaped<Warmth | null>; keeping: Shaped<Keeping | null>; usedModel: string | null; demoFrom: number; mode: Mode | null; minute: number; looked: number; frame: number; pointed: Shaped<(Card & { surface: string }) | null>; filling: Shaped<Filling | null>; compacting: Shaped<Compacting>; updating: Shaped<Updating>; above: Shaped<Above[]>; lower: Shaped<Lower | null>; raised: Shaped<Raised | null>; busy: Shaped<Busy | null>; helpers: Shaped<Helper[]>; tab: Side; more: boolean; saved: Shaped<Saved> }
  }
}
