/** `at` is when it was heard, in milliseconds, or 0 if nobody knows. */
export type Limit = { kind: 'five_hour' | 'seven_day'; used: number; resetAt: number; at: number }
/**
 * What is in this conversation. `tokens` is null until Claude answered, also after a clear or a compact. `window` is what Claude
 * Code counts against: the model's window, or a smaller one set for compacting.
 */
export type Context = { kind: 'context'; tokens: number | null; window: number; compactAt: number | null }
export type Gauge = Context | Limit
/** A usage promotion: what the status bar calls it (`2x`), and from when to when it runs, in milliseconds. */
export type Promo = { label: string; from: number; to: number }
/** What can stand above the message box in place of the status bar. The promotion does so in the card of a limit, the `lead` left of the bars, and the lines `under` them. */
export type Above = Gauge['kind'] | 'promo' | 'lead' | 'under'
/** Parts of the status bar's own text, styles and all, that can stand beside the bars. */
export type Raised = { lead: string; under: string[] }
/** What the pointer rests on: the words of its card, and where that bar starts in a row of so many columns. `bonus` is the promotion's line. */
export type Card = { title: string; percent: string; isHigh: boolean; lines: { text: string; isAlarm: boolean }[]; bonus: string | null; left: number; columns: number }
/** What the panel tells beside the bars: what the context is filled with, by Claude Code's own estimate, and what the chat cost. */
export type Part = { name: string; tokens: number; color: string }
export type Filling = { parts: Part[]; usd: number | null }
/** Where the panel's button stands: at rest, asking if you are sure, at work, or with something to say about the last time. */
export type Compacting = null | 'sure' | 'runs' | { text: string; isAlarm: boolean }
/** `still` keeps the bars and stops the shine and the pulse. */
export type Mode = 'moving' | 'still' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'status-bar-moving-bars': { limits: Shaped<Limit[]>; context: Shaped<Context | null>; demoFrom: number; mode: Mode | null; minute: number; pointed: Shaped<(Card & { surface: string }) | null>; filling: Shaped<Filling | null>; compacting: Shaped<Compacting>; above: Shaped<Above[]>; raised: Shaped<Raised | null> }
  }
}
