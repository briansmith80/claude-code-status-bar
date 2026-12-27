import { expect, mock, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import { rowOf } from '../hooks/cells'
import { demoAt, DEMO_MS } from '../hooks/demo'
import { forecast, pacingTarget } from '../hooks/pacing'
import { boxesOf } from '../hooks/smooth'
import { DEFAULT_LOOK, parseConf, THEME_NAMES, THEMES } from '../hooks/theme'
import type { Scene } from '../hooks/view'
import type { Limit } from '../types'
import { VECTORS } from './vectors'

const HOUR = 3600e3
const T = 1_793_700_000_000
const scene = (five: number, week: number, columns: number, more: Partial<Scene> = {}): Scene => ({
  bars: [
    { limit: { kind: 'five_hour', used: five, resetAt: T + 2 * HOUR }, shown: five },
    { limit: { kind: 'seven_day', used: week, resetAt: T + 90 * HOUR }, shown: week },
  ],
  columns,
  now: T,
  t: T,
  isWorking: false,
  isStill: false,
  look: DEFAULT_LOOK,
  ...more,
})
const text = (s: Scene, isPlain = false): string => rowOf(s, isPlain).map(run => run.text).join('')

test('the maths gives what the status bar gives', () => {
  const now = 1_793_700_000
  for (const [offset, span, used, pace, runsOut] of VECTORS) {
    expect(pacingTarget(now + offset, span, now)).toBe(pace)
    expect(forecast(now + offset, span, used, now)).toBe(runsOut)
  }
})

test('the row never changes its width while it moves', () => {
  for (const columns of [24, 40, 57, 80, 111, 200]) {
    const widths = new Set<number>()
    for (let used = 0; used <= 100; used += 0.7) for (const isPlain of [false, true]) widths.add([...text(scene(used, 100 - used, columns, { isWorking: true, t: T + used * 91 }), isPlain)].length)
    expect(widths.size).toBe(1)
    expect([...widths][0]! <= columns).toBe(true)
  }
  expect(text(scene(50, 50, 20))).toBe('')
})

test('over an even pace it says when the limit runs out', () => {
  expect(/42% +2h0m/.test(text(scene(42, 31, 100)))).toBe(true)
  expect(/80% ▲ 45m/.test(text(scene(80, 31, 100)))).toBe(true)
})

test('held still it does not change with time', () => {
  const at = (t: number): string => JSON.stringify(rowOf(scene(95, 80, 100, { isStill: true, isWorking: true, t })))
  expect(at(T)).toBe(at(T + 777))
})

test('every theme draws in the terminal and in the app', () => {
  for (const name of THEME_NAMES) {
    const look = { theme: THEMES[name]!, gradient: 'true' as const }
    const s = scene(63, 97, 100, { look, isWorking: true })
    expect(rowOf(s).every(({ color }) => color === undefined || /^#[0-9a-f]{6}$/.test(color))).toBe(true)
    expect(boxesOf(s).length).toBe(2)
  }
})

test('the app\'s boxes stay inside their track and fill it as far as was used', () => {
  for (let used = 0; used <= 100; used += 1.3) {
    for (const one of boxesOf(scene(used, 50, 120, { isWorking: true, t: T + used * 37 }))) {
      const end = Math.max(0, ...one.slices.map(({ left, width }) => left + width))
      expect(end <= one.width + 0.001).toBe(true)
      expect(one.marker >= 0 && one.marker < one.width).toBe(true)
      if (one.name === '5h') expect(Math.abs(end - (used / 100) * one.width) < 0.01).toBe(true)
    }
  }
})

test('the demo is over by itself', () => {
  expect(demoAt(-1, T)).toBe(null)
  expect(demoAt(DEMO_MS, T)).toBe(null)
  expect(demoAt(10_000, T)?.limits[0]?.used).toBe(63)
})

// ---- In the engine ----

const band = (surface: string, more: Record<string, unknown> = {}): never =>
  ({
    plugin: 'usage-pulse',
    component: 'AbovePrompt',
    requestId: 'band',
    surface,
    viewport: { columns: 110, rows: 40, isFullscreen: true },
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 9 }, view: {}, ...more },
  }) as never

function engine(on: On, { conf = '', kept = {}, five = 42, env = {} }: { conf?: string; kept?: Record<string, unknown>; five?: number; env?: Record<string, string> } = {}) {
  const now = Date.now()
  const clock = mock.clock(on, { now })
  mock.store(on, kept)
  const rateLimits = [
    { kind: 'five_hour', percentUsed: five, resetsAt: new Date(now + 2 * HOUR).toISOString() },
    { kind: 'seven_day', percentUsed: 31.9, resetsAt: new Date(now + 90 * HOUR).toISOString() },
  ]
  on('env.get', (_, e) => ({ value: ({ HOME: '/home/me', ...env } as Record<string, string>)[(e as unknown as { name: string }).name] }) as never)
  on('fs.read', () => ({ value: conf }) as never)
  on('command.register', () => ({ value: { command: 'pulse' } }) as never)
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return clock
}
const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const

test('the terminal gets a row of text that goes up to the real number', async ($, on) => {
  engine(on)
  await $.session.start(start)
  const ui = await $.ui.mount(band('terminal'))
  const words = async (): Promise<string> => ((await ui.findAll({ type: 'Text', in: 'pulse' } as never)) as { text: string }[]).map(one => one.text).join('')
  await (ui as never as { advance: (ms: number) => Promise<void> }).advance(80)
  const first = await words()
  expect(/5h .*%.*wk .*%/.test(first)).toBe(true)
  await ui.unmount()
})

test('the desktop app gets boxes, not letters, for the bar', async ($, on) => {
  engine(on, { conf: 'colour_theme=dracula\n' })
  await $.session.start({ ...start, surface: 'desktop' })
  const ui = await $.ui.mount(band('desktop'))
  await (ui as never as { advance: (ms: number) => Promise<void> }).advance(80)
  const tree = JSON.stringify(await ui.drawn({ in: 'pulse' } as never))
  expect(tree.includes('█')).toBe(false)
  // Dracula's own pace marker.
  expect(tree.includes('#ff79c6')).toBe(true)
  await ui.unmount()
})

test('VS Code gets still pictures with the numbers', async ($, on) => {
  engine(on, { five: 80 })
  await $.session.start({ ...start, surface: 'vscode' })
  const ui = await $.ui.mount(band('vscode'))
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(2)
  expect((await ui.find({ type: 'Text', text: /▲ 45m|▲ 44m/ })) !== undefined).toBe(true)
  expect((await ui.find({ type: 'Text', text: /^31%$/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('it goes away when it is off, and stays off in the next session', async ($, on) => {
  engine(on, { kept: { mode: 'off' } })
  await $.session.start(start)
  const ui = await $.ui.mount(band('terminal'))
  expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
  await $.command.run({ command: 'pulse', args: 'on' } as never)
  expect((await ui.find({ type: 'Client' })) !== undefined).toBe(true)
  await $.command.run({ command: 'pulse', args: 'off' } as never)
  expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
  await ui.unmount()
})

test('a limit whose window is over is dropped without anyone asking', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  const ui = await $.ui.mount(band('terminal'))
  const kinds = async (): Promise<string[] | undefined> => ((await ui.find({ type: 'Client' })) as { props: { props: { limits: Limit[] } } } | undefined)?.props.props.limits.map(({ kind }) => kind)
  expect(await kinds()).toEqual(['five_hour', 'seven_day'])
  await clock.advance(2 * HOUR + 2000)
  expect(await kinds()).toEqual(['seven_day'])
  await clock.advance(90 * HOUR)
  expect(await kinds()).toBe(undefined)
  await ui.unmount()
})

test('a survey and the phone apps are left alone', async ($, on) => {
  engine(on)
  await $.session.start(start)
  for (const input of [band('terminal', { hasSurvey: true }), band('mobile')]) {
    const ui = await $.ui.mount(input)
    expect((await ui.findAll({ type: 'Text', text: /5h|wk/ })).length).toBe(0)
    await ui.unmount()
  }
})

test('a conf line that names no theme changes nothing', () => {
  expect(parseConf('colour_theme=constructor\nbar_gradient=heat').theme).toBe(THEMES.default)
})
