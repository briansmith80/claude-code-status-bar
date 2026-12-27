/** `at` is when it was heard, in milliseconds, or 0 if nobody knows. */
export type Limit = { kind: 'five_hour' | 'seven_day'; used: number; resetAt: number; at: number }
/** `still` keeps the bar and stops the shine and the pulse. */
export type Mode = 'moving' | 'still' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'usage-pulse': { limits: Shaped<Limit[]>; demoFrom: number; mode: Mode | null; minute: number }
  }
}
