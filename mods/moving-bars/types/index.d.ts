/** `at` is when it was heard, in milliseconds, or 0 if nobody knows. */
export type Limit = { kind: 'five_hour' | 'seven_day'; used: number; resetAt: number; at: number }
/**
 * What is in this conversation. `tokens` is null until Claude answered, also after a clear or a compact. `window` is what Claude
 * Code counts against: the model's window, or a smaller one set for compacting.
 */
export type Context = { kind: 'context'; tokens: number | null; window: number; compactAt: number | null }
export type Gauge = Context | Limit
/** `still` keeps the bars and stops the shine and the pulse. */
export type Mode = 'moving' | 'still' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'status-bar-moving-bars': { limits: Shaped<Limit[]>; context: Shaped<Context | null>; demoFrom: number; mode: Mode | null; minute: number }
  }
}
