export type Limit = { kind: 'five_hour' | 'seven_day'; used: number; resetAt: number }
/** `still` keeps the bar and stops the shine and the pulse. */
export type Mode = 'moving' | 'still' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'usage-pulse': { limits: Limit[]; demoFrom: number; mode: Mode | null; minute: number }
  }
}
