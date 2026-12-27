import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { On } from 'claude-code'

import { rowOf } from '../hooks/cells'
import { demoAt, DEMO_MS } from '../hooks/demo'
import { forecast, pacingTarget } from '../hooks/pacing'
import { begin, step } from '../hooks/motion'
import type { Life, Props } from '../hooks/motion'
import { boxesOf } from '../hooks/smooth'
import { DEFAULT_LOOK, parseConf, THEME_NAMES, THEMES } from '../hooks/theme'
import type { Scene } from '../hooks/view'
import type { Limit } from '../types'
import { VECTORS } from './vectors'

const HOUR = 3600e3
const T = 1_793_700_000_000
const scene = (five: number, week: number, columns: number, more: Partial<Scene> = {}): Scene => ({
  bars: [
    { limit: { kind: 'five_hour', used: five, resetAt: T + 2 * HOUR, at: T }, shown: five, beat: 1 },
    { limit: { kind: 'seven_day', used: week, resetAt: T + 90 * HOUR, at: T }, shown: week, beat: 1 },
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

type Ui = { advance: (ms: number) => Promise<void>; setWindowFocused: (is: boolean) => Promise<void>; setMotionReduced: (is: boolean) => Promise<void>; findAll: (q: object) => Promise<{ text: string }[]> }
/** What the terminal's bar says, letters and all. */
const said = async (ui: unknown): Promise<string> => (await (ui as Ui).findAll({ type: 'Text', in: 'pulse' })).map(one => one.text).join('')
/** How often it looks different, over so many of its frames. */
async function changes(ui: unknown, frames: number): Promise<number> {
  let last = ''
  let n = 0
  for (let i = 0; i < frames; i += 1) {
    await (ui as Ui).advance(120)
    const now = JSON.stringify(await (ui as { drawn: (o: object) => Promise<unknown> }).drawn({ in: 'pulse' }))
    if (now !== last) n += 1
    last = now
  }
  return n
}
const windows = (now: number, five: number | undefined, week: number | undefined, late = 0) =>
  [
    { kind: 'five_hour', percentUsed: five, resetsAt: new Date(now + 2 * HOUR + late).toISOString() },
    { kind: 'seven_day', percentUsed: week, resetsAt: new Date(now + 90 * HOUR + late).toISOString() },
  ].filter(one => one.percentUsed !== undefined)
const measure = ($: Engine, rateLimits: object[], changed = ['rateLimits']): Promise<unknown> => $.session.measure({ context: {}, rateLimits, changed } as never)

function engine(on: On, { conf = '', kept = {}, five = 42, weekHours = 90, env = {} }: { conf?: string; kept?: Record<string, unknown> | null; five?: number; weekHours?: number; env?: Record<string, string> } = {}) {
  const now = Date.now()
  const clock = mock.clock(on, { now })
  if (kept !== null) mock.store(on, kept)
  const rateLimits = [
    { kind: 'five_hour', percentUsed: five, resetsAt: new Date(now + 2 * HOUR).toISOString() },
    { kind: 'seven_day', percentUsed: 31.9, resetsAt: new Date(now + weekHours * HOUR).toISOString() },
  ]
  on('env.get', (_, e) => ({ value: ({ HOME: '/home/me', ...env } as Record<string, string>)[(e as unknown as { name: string }).name] }) as never)
  on('fs.read', () => ({ value: conf }) as never)
  on('command.register', () => ({ value: { command: 'pulse' } }) as never)
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  return clock
}
const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const

test('the terminal gets a row of text that goes up to the real number', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const words = async (): Promise<string> => ((await ui.findAll({ type: 'Text', in: 'pulse' } as never)) as { text: string }[]).map(one => one.text).join('')
  await (ui as never as { advance: (ms: number) => Promise<void> }).advance(120)
  const first = await words()
  expect(/5h .*%.*wk .*%/.test(first)).toBe(true)
  await ui.unmount()
})

test('the desktop app gets boxes, not letters, for the bar', async ($, on) => {
  const clock = engine(on, { conf: 'colour_theme=dracula\n' })
  await $.session.start({ ...start, surface: 'desktop' })
  await clock.settle()
  const ui = await $.ui.mount(band('desktop'))
  await (ui as never as { advance: (ms: number) => Promise<void> }).advance(120)
  const tree = JSON.stringify(await ui.drawn({ in: 'pulse' } as never))
  expect(tree.includes('█')).toBe(false)
  // Dracula's own pace marker.
  expect(tree.includes('#ff79c6')).toBe(true)
  await ui.unmount()
})

test('VS Code gets still pictures with the numbers', async ($, on) => {
  const clock = engine(on, { five: 80 })
  await $.session.start({ ...start, surface: 'vscode' })
  await clock.settle()
  const ui = await $.ui.mount(band('vscode'))
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(2)
  expect((await ui.find({ type: 'Text', text: /▲ 45m|▲ 44m/ })) !== undefined).toBe(true)
  expect((await ui.find({ type: 'Text', text: /^31%$/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('it goes away when it is off, and stays off in the next session', async ($, on) => {
  const clock = engine(on, { kept: { mode: 'off' } })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
  await $.command.run({ command: 'pulse', args: 'on' } as never)
  expect((await ui.find({ type: 'Client' })) !== undefined).toBe(true)
  await $.command.run({ command: 'pulse', args: 'off' } as never)
  expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
  await ui.unmount()
})

test('a limit whose window is over is dropped without anyone asking', async ($, on) => {
  const clock = engine(on, { weekHours: 3 })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const kinds = async (): Promise<string[] | undefined> => ((await ui.find({ type: 'Client' })) as { props: { props: { limits: Limit[] } } } | undefined)?.props.props.limits.map(({ kind }) => kind)
  expect(await kinds()).toEqual(['five_hour', 'seven_day'])
  await clock.advance(2 * HOUR + 2000)
  expect(await kinds()).toEqual(['seven_day'])
  await clock.advance(HOUR)
  expect(await kinds()).toBe(undefined)
  await ui.unmount()
})

test('a survey and the phone apps are left alone', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  for (const input of [band('terminal', { hasSurvey: true }), band('mobile')]) {
    const ui = await $.ui.mount(input)
    expect((await ui.findAll({ type: 'Text', text: /5h|wk/ })).length).toBe(0)
    await ui.unmount()
  }
})

test('a conf line that names no theme changes nothing', () => {
  expect(parseConf('colour_theme=constructor\nbar_gradient=heat').theme).toBe(THEMES.default)
})

// ---- What it hears, and when it rests ----

test('new numbers from a turn show, and are written down for the other sessions', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await measure($, windows(Date.now(), 71, 33))
  await clock.settle()
  await (ui as never as Ui).advance(120)
  expect(/71% ▲.*33%/.test(await said(ui))).toBe(true)
  await ui.unmount()
})

test('an idle session takes over what another one heard later, but not something older', async ($, on) => {
  const now = Date.now()
  const at = (used: number, heard: number) => [{ kind: 'five_hour', used, resetAt: now + 2 * HOUR, at: heard }]
  let kept: unknown = at(85, now + 30_000)
  const clock = engine(on, { kept: null })
  on('store.get', (_, e) => ({ value: (e as { key?: string }).key === 'limits' ? kept : undefined }) as never)
  on('store.set', () => ({ value: { isSet: true, version: 1 } }) as never)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await measure($, windows(now, 50, 31))
  await clock.advance(61_000)
  await (ui as never as Ui).advance(1100)
  expect(/ 85%/.test(await said(ui))).toBe(true)
  kept = at(12, now - 30_000)
  await clock.advance(60_000)
  await (ui as never as Ui).advance(1100)
  expect(/ 85%/.test(await said(ui))).toBe(true)
  await ui.unmount()
})

test('one window alone leaves the other, none at all clears both', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('vscode'))
  await measure($, windows(Date.now(), 55, undefined))
  await clock.settle()
  expect((await ui.findAll({ type: 'Text', text: /^(55|31)%$/ })).length).toBe(2)
  await measure($, [], ['context'])
  await clock.settle()
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(2)
  await measure($, [])
  await clock.settle()
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(0)
  await ui.unmount()
})

/** Runs the motion for so long, as the timer would, and says how often the picture changed and whether it still moves. */
function run(life: Life, ms: number, from: number, isStill = false): { changes: number; isMoving: boolean; now: number } {
  let last = ''
  let n = 0
  let isMoving = false
  let now = from
  for (; now < from + ms; now += 40) {
    const one = step(life, 100, isStill, now)
    isMoving = one.isMoving
    const key = JSON.stringify(one.drawn)
    if (key !== last) n += 1
    last = key
  }
  return { changes: n, isMoving, now }
}
const props = (five: number, more: Partial<Props> = {}): Props => ({
  limits: [{ kind: 'five_hour', used: five, resetAt: T + 2 * HOUR, at: T }],
  demoFrom: 0,
  isWorking: false,
  columns: 100,
  look: DEFAULT_LOOK,
  isSmooth: false,
  isPlain: false,
  isStill: false,
  ...more,
})

test('a warning pulses for a few seconds, then it stands and nothing runs on', () => {
  const life = begin(props(80), T)
  const first = run(life, 5000, T)
  expect(first.isMoving && first.changes > 60).toBe(true)
  const { now } = run(life, 2000, first.now)
  const rest = run(life, 60_000, now)
  expect(rest.isMoving).toBe(false)
  // One minute goes by on the countdown, and nothing else.
  expect(rest.changes <= 3).toBe(true)
  // More was used: it says so again.
  life.props = props(83)
  expect(run(life, 2000, rest.now).isMoving).toBe(true)
})

test('under an even pace it rests as soon as the fill is there, and moves while Claude works', () => {
  const life = begin(props(30), T)
  const { now, isMoving } = run(life, 5000, T)
  expect(isMoving).toBe(false)
  life.props = props(30, { isWorking: true })
  const busy = run(life, 2000, now)
  expect(busy.isMoving && busy.changes > 20).toBe(true)
  life.props = props(30)
  expect(run(life, 200, busy.now).isMoving).toBe(false)
})

test('held still it is there at once and never moves', () => {
  const still = run(begin(props(94, { isWorking: true }), T), 2000, T, true)
  expect(still.isMoving).toBe(false)
  expect(still.changes).toBe(1)
})

test('nobody looks, or less motion is asked for: the timer goes back to one look a second', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal', { isWorking: true }))
  for (const hold of [(is: boolean) => (ui as never as Ui).setMotionReduced(is), (is: boolean) => (ui as never as Ui).setWindowFocused(!is)]) {
    await hold(true)
    await (ui as never as Ui).advance(1100)
    expect((await changes(ui, 25)) <= 2).toBe(true)
    await hold(false)
  }
  await ui.unmount()
})

test('the words are right at once, while only the fill moves', async ($, on) => {
  const clock = engine(on, { five: 94 })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Ui).advance(120)
  expect(/ 94% ▲ /.test(await said(ui))).toBe(true)
  await ui.unmount()
})

test('two drawings at once both get the theme', async ($, on) => {
  const clock = engine(on, { conf: 'colour_theme=dracula\n' })
  await $.session.start(start)
  await clock.settle()
  const [a, b] = await Promise.all([$.ui.mount(band('terminal')), $.ui.mount(band('desktop'))])
  for (const ui of [a, b]) expect(JSON.stringify(await ui.find({ type: 'Client' })).includes('#ff79c6')).toBe(true)
  await a.unmount()
  await b.unmount()
})

test('the demo says so where nothing can move', async ($, on) => {
  const clock = engine(on)
  await $.session.start({ ...start, surface: 'vscode' })
  await clock.settle()
  const done = (await $.command.run({ command: 'pulse', args: 'demo' } as never)) as { text?: string }
  expect(/no demo here/.test(done.text ?? '')).toBe(true)
})
