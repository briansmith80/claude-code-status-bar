import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { On } from 'claude-code'

import { WORDS_WIDE, wordsOf } from '../hooks/card'
import { cellsIn, cutTo, rowOf, TRACK } from '../hooks/cells'
import { DEMO_CLOSE_MS, demoAt, DEMO_MS } from '../hooks/demo'
import { forecast, pacingTarget } from '../hooks/pacing'
import { placed } from '../hooks/frame'
import { joined, renewed } from '../hooks/known'
import { leftBelow, saidBy, todoOf, withoutBars } from '../hooks/below'
import { aboutOf, begun, busyRow, countsIn, ended, IDLE, lasted, markCard, paused, started, stopped } from '../hooks/busy'
import { bonusOf, promoFrom } from '../hooks/promo'
import { begin, CARD_MS, cardAt, FRAME_MS, keepUp, step } from '../hooks/motion'
import type { Life, Props } from '../hooks/motion'
import { readingOf, size } from '../hooks/reading'
import { modelLimitFrom } from '../hooks/scoped'
import { boxesOf } from '../hooks/smooth'
import { styled, wideOf } from '../hooks/styled'
import type { Styled } from '../hooks/styled'
import { DEFAULT_LOOK, parseConf, THEME_NAMES, THEMES, wantsActivity } from '../hooks/theme'
import { fitting, readAll } from '../hooks/view'
import type { Scene } from '../hooks/view'
import { toldFrom, warningOf } from '../hooks/warning'
import { chatIn, sideBySide, sorted, wordsRow } from '../hooks/words'
import type { Busy, Context, Gauge, Helper, Limit, ModelLimit, Promo } from '../types'
import { CONTEXTS, VECTORS } from './vectors'

const HOUR = 3600e3
const T = 1_793_700_000_000
const room = (tokens: number | null, window = 200_000, compactAt: number | null = window - 33_000): Context => ({ kind: 'context', tokens, window, compactAt })
const bar = (gauge: Gauge) => {
  const reading = readingOf(gauge, T)
  return { kind: gauge.kind, reading, shown: reading.used ?? 0, beat: 1 }
}
const scene = (five: number, week: number, columns: number, more: Partial<Scene> = {}, tokens: number | null = five * 2000): Scene => ({
  bars: [bar(room(tokens)), bar({ kind: 'five_hour', used: five, resetAt: T + 2 * HOUR, at: T }), bar({ kind: 'seven_day', used: week, resetAt: T + 90 * HOUR, at: T })],
  columns,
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
  for (const columns of [14, 24, 40, 57, 75, 80, 111, 200]) {
    const widths = new Set<number>()
    for (let used = 0; used <= 100; used += 0.7) for (const isPlain of [false, true]) widths.add([...text(scene(used, 100 - used, columns, { isWorking: true, t: T + used * 91 }), isPlain)].length)
    expect(widths.size).toBe(1)
    expect([...widths][0]! <= columns).toBe(true)
  }
  expect(text(scene(50, 50, 13))).toBe('')
})

test('the bars get shorter first, then their notes go, and a bar goes last', () => {
  /** What stands there at every width, with the shortest and the longest the bars are meanwhile. */
  const seen: [string, number, number][] = []
  for (let columns = 110; columns > 0; columns -= 1) {
    const { bars, width } = fitting(readAll(three, T), columns)
    const is = bars.map(({ bar, hasNote }) => ({ context: 'ctx', five_hour: '5h', seven_day: 'wk', model_week: 'fable' })[bar.kind] + (hasNote ? '+' : '')).join(' ')
    const last = seen.at(-1)
    if (last?.[0] !== is) seen.push([is, width, width])
    else [last[1], last[2]] = [Math.min(last[1], width), Math.max(last[2], width)]
    expect(bars.every(({ end }) => end <= columns)).toBe(true)
  }
  expect(seen).toEqual([
    ['ctx+ 5h+ wk+', 10, 20],
    ['ctx 5h+ wk+', 10, 12],
    ['ctx 5h+ wk', 10, 11],
    ['ctx 5h wk', 6, 11],
    ['ctx 5h+', 10, 10],
    ['ctx 5h', 6, 12],
    ['5h+', 10, 16],
    ['5h', 6, 15],
    ['', 0, 0],
  ])
})

test('without its note a warning is told by the number', () => {
  const [wide, narrow] = [50, 18].map(columns => rowOf(scene(80, 20, columns, { bars: [bar(five(80, 4 * HOUR))] }), false))
  const number = (runs: readonly { text: string; bold?: boolean }[]): boolean | undefined => runs.find(one => one.text.includes('80%'))!.bold
  expect([plain(wide!).includes('▲'), number(wide!), plain(narrow!).includes('▲'), number(narrow!)]).toEqual([true, undefined, false, true])
})

test('the context warns where the status bar warns', () => {
  for (const [window, tokens, of, isNear] of CONTEXTS) {
    const { note, isHigh } = readingOf(room(tokens, window), T)
    expect(isHigh).toBe(isNear)
    expect(note).toBe(isNear ? `▲ ${size(window - 33_000 - tokens)}` : of)
  }
})

test('the context says what it knows, and no more', () => {
  expect(readingOf(room(166_500), T).note).toBe('▲ now')
  expect(readingOf(room(190_000), T).note).toBe('▲ now')
  // Compacting is off: no line, and the last fifth warns.
  const off = readingOf(room(170_000, 200_000, null), T)
  expect([off.marker, off.note, off.isHigh, off.isOver]).toEqual([null, 'of 200k', true, false])
  // Cleared or just compacted.
  const empty = readingOf(room(null), T)
  expect([empty.used, empty.percent, empty.note, empty.isHigh]).toEqual([null, '–', 'of 200k', false])
  // Rounded: 1999 of 200000 is 1%.
  expect(readingOf(room(1999), T).percent).toBe('1%')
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
    expect(boxesOf(s).length).toBe(3)
  }
})

test('the app\'s boxes stay inside their track and fill it as far as was used', () => {
  for (let used = 0; used <= 100; used += 1.3) {
    for (const one of boxesOf(scene(used, 50, 120, { isWorking: true, t: T + used * 37 }))) {
      const end = Math.max(0, ...one.slices.map(({ left, width }) => left + width))
      expect(end <= one.width + 0.001).toBe(true)
      expect(one.marker !== null && one.marker >= 0 && one.marker < one.width).toBe(true)
      if (one.name !== 'wk') expect(Math.abs(end - (used / 100) * one.width) < 0.01).toBe(true)
    }
  }
})

test('the app\'s bars do not overlap', () => {
  for (const columns of [40, 60, 75, 120, 300]) {
    const all = boxesOf(scene(99, 99, columns))
    const endOf = ({ track, width, note }: (typeof all)[number]): number => track + width + (note === null ? 5 : 6 + Math.max(5, note.length))
    all.forEach((one, i) => {
      expect(one.track).toBe(one.left + one.name.length + 1)
      if (i > 0) expect(one.left >= endOf(all[i - 1]!)).toBe(true)
      expect(endOf(one) <= columns).toBe(true)
    })
  }
})

test('the demo is over by itself', () => {
  expect(demoAt(-1, T)).toBe(null)
  expect(demoAt(DEMO_MS, T)).toBe(null)
  // It goes up to the compact point, warns, and drops.
  const tokens = [0, 8000, 13_000].map(ms => (demoAt(ms, T)!.gauges[0] as Context).tokens!)
  expect(tokens[1]! > tokens[0]! && tokens[2]! < tokens[0]!).toBe(true)
  expect(readingOf(demoAt(8000, T)!.gauges[0]!, T).note).toBe('▲ 15k')
})

// ---- In the engine ----

const band = (surface: string, more: Record<string, unknown> = {}): never =>
  ({
    plugin: 'status-bar-moving-bars',
    component: 'AbovePrompt',
    requestId: 'band',
    surface,
    viewport: { columns: 110, rows: 40, isFullscreen: true },
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 9 }, view: {}, ...more },
  }) as never

type Ui = { advance: (ms: number) => Promise<void>; setWindowFocused: (is: boolean) => Promise<void>; setMotionReduced: (is: boolean) => Promise<void>; findAll: (q: object) => Promise<{ text: string }[]> }
/** What the terminal's bar says, letters and all. */
const said = async (ui: unknown): Promise<string> => (await (ui as Ui).findAll({ type: 'Text', in: 'bars' })).map(one => one.text).join('')
/** How often it looks different, over so many of its frames. */
async function changes(ui: unknown, frames: number): Promise<number> {
  let last = ''
  let n = 0
  for (let i = 0; i < frames; i += 1) {
    await (ui as Ui).advance(120)
    const now = JSON.stringify(await (ui as { drawn: (o: object) => Promise<unknown> }).drawn({ in: 'bars' }))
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
const measure = ($: Engine, rateLimits: object[], changed = ['rateLimits']): Promise<unknown> => $.session.measure({ context: { window: 0 }, rateLimits, changed } as never)

function engine(on: On, { conf = '', promo = () => '', usage = () => '', kept = {}, five = 42, weekHours = 90, env = {}, room = () => ({ window: 0 }), hasLimits = () => true, model = () => 'opus', clock: given }: { conf?: string; promo?: () => string; usage?: () => string; kept?: Record<string, unknown> | null; five?: number; weekHours?: number; env?: Record<string, string>; room?: (isAsked: boolean) => object | Promise<object>; clock?: ReturnType<typeof mock.clock>; hasLimits?: () => boolean; model?: () => string } = {}) {
  const now = Date.now()
  const clock = given ?? mock.clock(on, { now })
  if (kept !== null) mock.store(on, kept)
  const rateLimits = [
    { kind: 'five_hour', percentUsed: five, resetsAt: new Date(now + 2 * HOUR).toISOString() },
    { kind: 'seven_day', percentUsed: 31.9, resetsAt: new Date(now + weekHours * HOUR).toISOString() },
  ]
  on('env.get', (_, e) => ({ value: ({ HOME: '/home/me', ...env } as Record<string, string>)[(e as unknown as { name: string }).name] }) as never)
  on('fs.read', (_, e) => ({ value: /promo-cache$/.test((e as unknown as { path: string }).path) ? promo() : /usage-cache$/.test((e as unknown as { path: string }).path) ? usage() : conf }) as never)
  on('command.register', () => ({ value: { command: 'bars' } }) as never)
  on('session.usage', async (_, e) => ({ value: { startedAt: 0, context: await room((e as { breakdown?: string }).breakdown === 'summary'), rateLimits: hasLimits() ? rateLimits : [] } }) as never)
  on('session.model', () => ({ value: model() }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.state', (_, e) => ({ status: e.status }))
  return clock
}
const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const

test('the terminal gets a row of text that goes up to the real number', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const words = async (): Promise<string> => ((await ui.findAll({ type: 'Text', in: 'bars' } as never)) as { text: string }[]).map(one => one.text).join('')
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
  const tree = JSON.stringify(await ui.drawn({ in: 'bars' } as never))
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
  await $.command.run({ command: 'bars', args: 'on' } as never)
  expect((await ui.find({ type: 'Client' })) !== undefined).toBe(true)
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
  await ui.unmount()
})

test('a limit whose window is over is dropped without anyone asking', async ($, on) => {
  const clock = engine(on, { weekHours: 3 })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const kinds = async (): Promise<string[] | undefined> => ((await ui.find({ type: 'Client' })) as { props: { props: { gauges: Gauge[] } } } | undefined)?.props.props.gauges.map(({ kind }) => kind)
  expect(await kinds()).toEqual(['five_hour', 'seven_day'])
  await clock.advance(2 * HOUR + 2000)
  expect(await kinds()).toEqual(['seven_day'])
  await clock.advance(HOUR)
  expect(await kinds()).toBe(undefined)
  await ui.unmount()
})

test('after the computer slept, a limit that is over does not show, though no timer went off', async ($, on) => {
  let now = Date.now()
  const never = (): never => new Promise(() => undefined) as never
  on('clock.now', () => ({ value: now }) as never)
  for (const wait of ['clock.after', 'clock.every', 'clock.sleep'] as const) (on as unknown as (name: string, hook: () => unknown) => void)(wait, never)
  engine(on, { clock: {} as never, weekHours: 90 })
  await $.session.start(start)
  const kinds = async (): Promise<string[]> => {
    const ui = await $.ui.mount(band('terminal'))
    const client = (await ui.find({ type: 'Client' })) as unknown as { props: { props: { gauges: Gauge[] } } } | undefined
    await ui.unmount()
    return (client?.props.props.gauges ?? []).map(({ kind }) => kind)
  }
  for (let i = 0; i < 50 && (await kinds()).length < 2; i += 1);
  expect(await kinds()).toEqual(['five_hour', 'seven_day'])
  now += 3 * HOUR
  expect(await kinds()).toEqual(['seven_day'])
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
  const written: unknown[] = []
  const clock = engine(on, { kept: null })
  on('store.get', () => ({ value: undefined }) as never)
  on('store.set', (_, e) => {
    if ((e as { key?: string }).key === 'limits') written.push((e as { value?: unknown }).value)
    return { value: { isSet: true, version: 1 } } as never
  })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await state($, 'busy')
  await measure($, windows(Date.now(), 71, 33))
  await state($, 'idle')
  await clock.settle()
  await (ui as never as Ui).advance(120)
  expect(/71% ▲.*33%/.test(await said(ui))).toBe(true)
  expect((written.at(-1) as Limit[]).map(({ used, at }) => [used, at > 0])).toEqual([[71, true], [33, true]])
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
  await state($, 'busy')
  await measure($, windows(now, 50, 31))
  await state($, 'idle')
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
  gauges: [{ kind: 'five_hour', used: five, resetAt: T + 2 * HOUR, at: T }],
  promo: null,
  isFramed: false,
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

test('the later reading wins, whatever its window; the reset only counts when nobody knows', () => {
  const one = (used: number, hours: number, at: number): Limit[] => [{ kind: 'seven_day', used, resetAt: T + hours * HOUR, at }]
  const used = (a: Limit[], b: Limit[]): number[] => [joined(a, b, T)[0]!.used, joined(b, a, T)[0]!.used]
  // A login to another account, whose week ends sooner.
  expect(used(one(85, 120, T - 3 * HOUR), one(5, 20, T))).toEqual([5, 5])
  expect(used(one(85, 120, T - 3 * HOUR), one(5, 125, 0))).toEqual([5, 5])
  expect(used(one(85, 120, T - 3 * HOUR), one(80, 120, 0))).toEqual([85, 85])
})

test('what Claude said just now goes before all that was known', () => {
  const one = (used: number, hours: number, at: number): Limit[] => [{ kind: 'seven_day', used, resetAt: T + hours * HOUR, at }]
  // Of an unknown age, or from a clock that was ahead: with an old login's later reset, or with a higher number.
  for (const at of [0, T + HOUR]) for (const hours of [120, 90]) expect(renewed(one(85, hours, at), one(0, 90, T), T)).toEqual(one(0, 90, T))
  // The other limit stays.
  expect(renewed([{ kind: 'five_hour', used: 60, resetAt: T + HOUR, at: 0 }], one(5, 20, T), T).map(({ used }) => used)).toEqual([60, 5])
  // A note from a clock that was ahead does not beat every later one.
  expect(joined(one(85, 20, T + HOUR), one(5, 90, T), T)[0]!.used).toBe(5)
})

test('after a login to another account the first answer counts, here and for the other sessions', async ($, on) => {
  const written: unknown[] = []
  const now = Date.now()
  const clock = engine(on, { kept: null, five: 60 })
  on('store.get', (_, e) => ({ value: (e as { key?: string }).key === 'limits' ? [{ kind: 'five_hour', used: 60, resetAt: now + 2 * HOUR, at: now + HOUR }] : undefined }) as never)
  on('store.set', (_, e) => {
    if ((e as { key?: string }).key === 'limits') written.push((e as { value?: unknown }).value)
    return { value: { isSet: true, version: 1 } } as never
  })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await measure($, windows(now, 60, 85))
  // Nobody knows how old that one is, so nobody else is told.
  expect(written).toEqual([])
  await state($, 'busy')
  await measure($, windows(now, 3, 5, -HOUR))
  await state($, 'idle')
  await clock.settle()
  await (ui as never as Ui).advance(1100)
  expect(/5h .* 3%.*wk .* 5%/.test(await said(ui))).toBe(true)
  expect((written.at(-1) as Limit[]).map(({ used }) => used)).toEqual([3, 5])
  await ui.unmount()
})

test('what a new session knows before its first turn does not count as new', async ($, on) => {
  const now = Date.now()
  const clock = engine(on, { kept: { limits: [{ kind: 'five_hour', used: 85, resetAt: now + 2 * HOUR, at: now - 60_000 }] } })
  await $.session.start(start)
  await clock.settle()
  await measure($, windows(now, 50, 31))
  await clock.advance(61_000)
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Ui).advance(1100)
  expect(/5h .* 85%/.test(await said(ui))).toBe(true)
  await ui.unmount()
})

test('the fast timer runs only while something moves', () => {
  const timers: { ms: number; fn: () => void }[] = []
  let isMoving = true
  let looks = 0
  keepUp((ms, fn) => {
    const one = { ms, fn }
    timers.push(one)
    return () => void timers.splice(timers.indexOf(one), 1)
  }, () => ((looks += 1), isMoving))
  const fast = (): number => timers.filter(({ ms }) => ms === FRAME_MS).length
  const tick = (): void => [...timers].forEach(({ fn }) => fn())
  tick()
  expect(fast()).toBe(1)
  isMoving = false
  tick()
  expect([fast(), timers.length]).toEqual([0, 1])
  isMoving = true
  tick()
  tick()
  expect([fast(), timers.length, looks > 5]).toEqual([1, 2, true])
})

test('a warning pulses for some seconds after the work, also when it came long before', () => {
  const life = begin(props(80, { isWorking: true }), T)
  const { now } = run(life, 20_000, T)
  life.props = props(80)
  expect(run(life, 5000, now).isMoving).toBe(true)
  expect(run(life, 2000, now + 5000).isMoving).toBe(false)
})

test('it holds still in the classic layout and in a collapsed row', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const classic = { ...(band('terminal') as object), viewport: { columns: 110, rows: 40, isFullscreen: false } } as never
  for (const [input, is] of [[band('terminal'), false], [classic, true], [band('terminal', { isCollapsed: true }), true], [band('desktop'), false]] as const) {
    const ui = await $.ui.mount(input)
    expect(((await ui.find({ type: 'Client' })) as unknown as { props: { props: { isStill: boolean } } }).props.props.isStill).toBe(is)
    await ui.unmount()
  }
})

test('in the terminal a blank row keeps it off the chat, unless rows are short', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  for (const [input, gap] of [[band('terminal'), 1], [band('terminal', { maxRows: 3 }), undefined], [band('desktop'), undefined]] as const) {
    const ui = await $.ui.mount(input)
    const boxes = (await ui.findAll({ type: 'Box' })) as unknown as { props: { marginTop?: number } }[]
    expect(boxes[0]!.props.marginTop).toBe(gap)
    await ui.unmount()
  }
})

test('a still bar counts down by itself', async ($, on) => {
  const clock = engine(on)
  await $.session.start({ ...start, surface: 'vscode' })
  await clock.settle()
  const ui = await $.ui.mount(band('vscode'))
  const time = async (): Promise<string | undefined> => ((await ui.find({ type: 'Text', text: /^(2h0m|1h\d+m)$/ })) as { text?: string } | undefined)?.text
  const first = await time()
  await clock.advance(5 * 60_000)
  expect([first !== undefined, await time()]).toEqual([true, '1h55m'])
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
  const done = (await $.command.run({ command: 'bars', args: 'demo' } as never)) as { text?: string }
  expect(/no demo here/.test(done.text ?? '')).toBe(true)
})

// ---- The context ----

/** A made-up conversation: what Claude Code would say, and how often it was asked. */
function talk(tokens: number | undefined, window = 200_000, set = window) {
  const it = {
    tokens,
    window,
    set,
    asked: 0,
    added: 0,
    canAdd: true,
    room: (isAsked: boolean): object => {
      it.asked += 1
      if (isAsked) it.added += 1
      if (isAsked && !it.canAdd) return { window: it.window, tokens: it.tokens }
      return { window: it.window, ...(it.tokens !== undefined && { tokens: it.tokens, percent: Math.round((it.tokens / it.window) * 100) }), ...(isAsked && { breakdown: { rawMaxTokens: Math.min(it.window, it.set), autoCompactThreshold: Math.min(it.window, it.set) - 33_000 } }) }
    },
  }
  return it
}
const state = ($: Engine, status: 'busy' | 'waiting' | 'idle'): Promise<unknown> => $.session.state({ status } as never)

test('the context goes up while Claude works, and nobody asks once it is done', async ($, on) => {
  const it = talk(50_000)
  const clock = engine(on, { room: it.room })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const says = async (what: RegExp): Promise<void> => {
    await (ui as never as Ui).advance(1100)
    expect(what.test(await said(ui))).toBe(true)
  }
  await says(/ctx .*25% of 200k .*5h .*42%/)
  await state($, 'busy')
  it.tokens = 150_000
  await clock.advance(3100)
  await says(/ctx .*75% ▲ 17k/)
  // Compacted: unknown until the next answer.
  it.tokens = undefined
  await clock.advance(3100)
  await says(/ctx .* – of 200k/)
  await state($, 'idle')
  await clock.settle()
  const { asked } = it
  await clock.advance(50_000)
  // The look round once a minute may fall in here.
  expect(it.asked - asked <= 1).toBe(true)
  await ui.unmount()
})

test('the slow question is asked seldom, but again for another window or once the context grew', async ($, on) => {
  const it = talk(50_000)
  const clock = engine(on, { room: it.room })
  await $.session.start(start)
  await clock.settle()
  await state($, 'busy')
  await clock.advance(60_000)
  expect([it.asked > 15, it.added]).toEqual([true, 1])
  it.window = it.set = 1_000_000
  await clock.advance(3100)
  expect(it.added).toBe(2)
  // Nothing changed: not even after a long time.
  await clock.advance(11 * 60_000)
  expect(it.added).toBe(2)
  it.tokens = 60_000
  await clock.advance(3100)
  expect(it.added).toBe(3)
  await state($, 'idle')
})

test('another model with the same window, or another setting, is asked about at once', async ($, on) => {
  const it = talk(107_000, 1_000_000, 400_000)
  let model = 'opus'
  const clock = engine(on, { room: it.room, model: () => model })
  on('command.run', () => ({ text: '' }))
  on('config.set', (_, e) => ({ value: e.value }))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const says = async (what: RegExp): Promise<void> => {
    await clock.settle()
    await (ui as never as Ui).advance(1100)
    expect(what.test(await said(ui))).toBe(true)
  }
  await says(/ctx .* 27% of 400k/)
  model = 'sonnet'
  it.set = 1_000_000
  await clock.advance(61_000)
  await says(/ctx .* 11% of 1M/)
  it.set = 300_000
  await $.command.run({ command: 'autocompact', args: '300k' } as never)
  await says(/ctx .* 36% of 300k/)
  it.set = 500_000
  await $.config.set({ key: 'autoCompactWindow', value: 500_000 } as never)
  await says(/ctx .* 21% of 500k/)
  // Once each: the look round once a minute does not ask again.
  const { added } = it
  await clock.advance(3 * 60_000)
  expect([added, it.added]).toEqual([4, 4])
  await ui.unmount()
})

test('while Claude waits for a person nothing is asked but once a minute', async ($, on) => {
  const it = talk(50_000)
  const clock = engine(on, { room: it.room })
  await $.session.start(start)
  await clock.settle()
  await state($, 'busy')
  await state($, 'waiting')
  await clock.settle()
  const { asked } = it
  await clock.advance(10 * 60_000)
  expect(it.asked - asked <= 11).toBe(true)
})

test('when Claude Code cannot say where it compacts, the rest still shows and it is asked again soon', async ($, on) => {
  const it = talk(50_000)
  it.canAdd = false
  const clock = engine(on, { room: it.room })
  await $.session.start({ ...start, surface: 'vscode' })
  await clock.settle()
  const ui = await $.ui.mount(band('vscode'))
  const line = async (): Promise<string> => JSON.stringify(await ui.findAll({ type: 'Svg' }))
  expect((await ui.find({ type: 'Text', text: /^25%$/ })) !== undefined).toBe(true)
  expect(/compacts at/.test(await line())).toBe(false)
  await state($, 'busy')
  it.canAdd = true
  await clock.advance(33_100)
  expect(/compacts at 8[34]%/.test(await line())).toBe(true)
  expect(it.added).toBe(2)
  await state($, 'idle')
  await ui.unmount()
})

test('asked many times at once, the slow question goes out once', async ($, on) => {
  const it = talk(50_000)
  const answers: (() => void)[] = []
  const clock = engine(on, {
    room: isAsked => (isAsked ? new Promise<object>(done => answers.push(() => done(it.room(true)))) : it.room(false)),
  })
  await $.session.start(start)
  await clock.settle()
  await state($, 'busy')
  await measure($, [], ['context'])
  await clock.advance(9100)
  expect(answers.length).toBe(1)
  it.tokens = 70_000
  answers[0]!()
  await clock.settle()
  // Asked meanwhile, so it looked once more.
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Ui).advance(1100)
  expect(/ctx .* 35% of 200k/.test(await said(ui))).toBe(true)
  await state($, 'idle')
  await ui.unmount()
})

test('with an API key there is the context alone, once it is known', async ($, on) => {
  const it = talk(undefined)
  const clock = engine(on, { room: it.room, hasLimits: () => false })
  await $.session.start({ ...start, surface: 'vscode' })
  await clock.settle()
  const ui = await $.ui.mount(band('vscode'))
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(0)
  it.tokens = 90_000
  await measure($, [], ['context'])
  await clock.settle()
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(1)
  expect((await ui.find({ type: 'Text', text: /^45%$/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('switched off, it asks for nothing', async ($, on) => {
  const it = talk(50_000)
  const clock = engine(on, { room: it.room, kept: { mode: 'off' } })
  await $.session.start(start)
  await clock.settle()
  const { asked } = it
  await state($, 'busy')
  await clock.advance(120_000)
  expect(it.asked).toBe(asked)
  await $.command.run({ command: 'bars', args: 'on' } as never)
  await clock.settle()
  expect(it.asked > asked).toBe(true)
  await state($, 'idle')
})

test('a context near its end pulses, and drains when it is compacted', () => {
  const life = begin({ ...props(30), gauges: [room(160_000)] }, T)
  const first = run(life, 5000, T)
  expect(first.isMoving && first.changes > 60).toBe(true)
  life.props = { ...props(30), gauges: [room(null)] }
  expect(run(life, 200, first.now).isMoving).toBe(true)
  expect(run(life, 5000, first.now + 200).isMoving).toBe(false)
  expect(life.kept.get('context')?.shown).toBe(0)
})

test('with a smaller window set for compacting it counts against that one, as Claude Code does', async ($, on) => {
  const it = talk(103_343, 1_000_000, 400_000)
  const clock = engine(on, { room: it.room })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Ui).advance(1100)
  expect(/ctx .* 26% of 400k/.test(await said(ui))).toBe(true)
  await ui.unmount()
})

test('after a clear the row is back at once', async ($, on) => {
  // The engine forgets the mod's numbers then. Here it never knew them, which comes to the same.
  let isCleared = false
  const it = talk(undefined)
  const clock = engine(on, { room: it.room, hasLimits: () => isCleared })
  // Only the engine can answer with a new conversation. The mod looks again either way.
  on('session.load', () => ({ skip: 'no engine here' }))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
  isCleared = true
  await $.session.load({ messages: [] } as never)
  await clock.settle()
  await (ui as never as Ui).advance(1100)
  expect(/ctx .* – of 200k .*5h .* 42%.*wk .* 31%/.test(await said(ui))).toBe(true)
  await ui.unmount()
})

// ---- The card on a bar ----

const linesOf = (gauge: Gauge): string[] => wordsOf(gauge, T, null).lines.map(({ text: one }) => one)
const five = (used: number, left = 2 * HOUR): Limit => ({ kind: 'five_hour', used, resetAt: T + left, at: T })

test('the card says in words what the bar shows', () => {
  expect(linesOf(room(108_000, 400_000, 367_000))).toEqual(['108k of 400k tokens used', 'Compacts at 367k (upright line)', '259k to go until then'])
  expect(linesOf(room(152_000))[2]).toBe('▲ 15k to go until then')
  expect(linesOf(room(190_000))[2]).toBe('▲ Compacts any moment now')
  expect(linesOf(room(50_000, 200_000, null))).toEqual(['50k of 200k tokens used', '150k left'])
  expect(linesOf(room(null))).toEqual(["Known after Claude's next answer"])
  expect(linesOf(five(42)).slice(1)).toEqual(['Even pace now: 60% (upright line)', 'Lasts until it resets at this speed'])
  expect(linesOf(five(80))[2]).toBe('▲ Runs out in 45m at this speed')
  expect(linesOf(five(100))[2]).toBe('▲ Used up until it resets')
  expect(linesOf(five(3, 5 * HOUR - 60e3))[2]).toBe('It has only just started')
  expect(/^Resets in 2h0m, at \d\d:\d\d$/.test(linesOf(five(42))[0]!)).toBe(true)
  expect(/^Resets in 4d0h, [A-Z][a-z]{2} \d\d:\d\d$/.test(linesOf({ kind: 'seven_day', used: 10, resetAt: T + 96 * HOUR, at: T })[0]!)).toBe(true)
})

test('no line of the card is too long for it', () => {
  for (const used of [0, 9, 50, 99, 100]) {
    for (let left = 60e3; left < 168 * HOUR; left *= 1.7) {
      const all: Gauge[] = [{ kind: 'seven_day', used, resetAt: T + left, at: T }, five(used, Math.min(left, 5 * HOUR)), room(used * 9999, 999_000), room(used * 9999, 1_500_000)]
      for (const gauge of all) for (const one of linesOf(gauge)) expect([...one].length <= WORDS_WIDE).toBe(true)
    }
  }
})

// ---- The usage promotion ----

/** As the status bar's script writes it down, running for so many hours more. */
const promoLine = (hours: number, label = '2x', from = -24): string => {
  const now = Math.floor(Date.now() / 1000)
  return `${now} ${now + from * 3600} ${now + hours * 3600 + 30} ${label}\n`
}

test('the promotion is what the status bar wrote down, while it runs and is wanted', () => {
  const kept = `${T / 1000 - 90} ${T / 1000 - 3600} ${T / 1000 + 6 * 86400 + 12 * 3600} 2x`
  const promo = promoFrom(kept, '')!
  expect(bonusOf(promo, T)).toBe('2x usage, 6d12h left')
  expect([bonusOf(promo, promo.from - 1), bonusOf(promo, promo.to), bonusOf(null, T)]).toEqual([null, null, null])
  expect([bonusOf(promo, promo.from), bonusOf(promo, promo.to - 1)]).toEqual(['2x usage, 6d13h left', '2x usage, <1m left'])
  // None is running, or it is not the script's line.
  for (const bad of ['', `${T / 1000}`, `${kept} and quite a lot more`, `${T / 1000} soon later 2x`, `${T / 1000} 1 2 2x`, kept.replace('2x', '\x1b[31m')]) expect(promoFrom(bad, '')).toBe(null)
  // The last word in statusline.conf counts, and a comment doesn't.
  expect(promoFrom(kept, 'show_usage_promo=true\nshow_usage_promo="false"')).toBe(null)
  expect(promoFrom(`${kept}\r\n`, 'show_usage_promo=false\nshow_usage_promo=true\n# show_usage_promo=false')).toEqual(promo)
})

test('it counts for both limits and not for the context, and fits in the card', () => {
  const promo: Promo = { label: 'sixteen letters!', from: 0, to: T + 99 * 24 * HOUR }
  expect(wordsOf(room(60_000), T, promo).bonus).toBe(null)
  for (const gauge of [five(42), { kind: 'seven_day', used: 10, resetAt: T + 96 * HOUR, at: T } as Limit]) {
    expect(wordsOf(gauge, T, promo).bonus).toBe('sixteen letters! usage, 99d0h left')
    expect(wordsOf(gauge, T, promo).bonus!.length <= WORDS_WIDE).toBe(true)
    expect(wordsOf(gauge, T, null).bonus).toBe(null)
  }
})

test('the card belongs to the bar under the pointer, all along the row', () => {
  const gauges: Gauge[] = [room(60_000), five(42), { kind: 'seven_day', used: 31, resetAt: T + 90 * HOUR, at: T }]
  for (const [columns, isSmooth] of [[100, false], [60, false], [200, true]] as const) {
    const life = begin({ gauges, promo: null, isFramed: false, demoFrom: 0, isWorking: false, columns, look: DEFAULT_LOOK, isSmooth, isPlain: false, isStill: false }, T)
    const at = (x: number): string | undefined => ((life.pointer = { x, at: T }), cardAt(life, columns, T)?.title)
    const drawn = isSmooth ? boxesOf(scene(42, 31, columns)).map(({ name, left }) => ({ name, left })) : [...text(scene(42, 31, columns)).matchAll(/ctx |5h |wk /g)].map(one => ({ name: one[0].trim(), left: one.index }))
    const titles: Record<string, string> = { ctx: 'Context', '5h': '5-hour limit', wk: 'Weekly limit' }
    drawn.forEach(({ name, left }, i) => {
      expect(at(left)).toBe(titles[name])
      expect(cardAt(life, columns, T)!.left).toBe(left)
      if (i > 0) expect(at(left - 1)).toBe(titles[drawn[i - 1]!.name])
    })
    expect(at(columns + 5)).toBe(undefined)
  }
})

test('the name of the bar under the pointer lights up, and no other', () => {
  const life = begin({ gauges: [room(60_000), five(42)], promo: null, isFramed: false, demoFrom: 0, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  const lit = (): string[] => step(life, 100, true, T).drawn.runs.filter(({ text: one, bold }) => bold === true && /ctx|5h/.test(one)).map(one => one.text.trim())
  expect(lit()).toEqual([])
  life.pointer = { x: 1, at: T }
  expect(lit()).toEqual(['ctx'])
  life.pointer = { x: 70, at: T }
  expect(lit()).toEqual(['5h'])
})

test('a pointer that is gone without a word takes its card with it', () => {
  const life = begin({ gauges: [five(42)], promo: null, isFramed: false, demoFrom: 0, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  life.pointer = { x: 5, at: T }
  expect(cardAt(life, 100, T + CARD_MS - 1) === null).toBe(false)
  expect(cardAt(life, 100, T + CARD_MS)).toBe(null)
  // In the demo it tells the demo's numbers.
  const demo = begin({ gauges: [], promo: null, isFramed: false, demoFrom: T, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  demo.pointer = { x: 1, at: T }
  expect(cardAt(demo, 100, T)!.lines[0]!.text).toBe('38k of 200k tokens used')
  // Nor is there one for a limit that is over.
  life.pointer = { x: 5, at: T + 3 * HOUR }
  expect(cardAt(life, 100, T + 3 * HOUR)).toBe(null)
})

const beside = (surface: string, more: Record<string, unknown> = {}): never =>
  ({
    plugin: 'status-bar-moving-bars',
    component: 'BesidePrompt',
    requestId: 'cell',
    surface,
    viewport: { columns: 110, rows: 40, isFullscreen: true },
    props: { maxColumns: 20, floatRows: 20, floatColumns: 110, isWorking: false, view: {}, ...more },
  }) as never
type Point = { pointer: (e: object) => Promise<void> }
/** The card's text and how far from the right it stands, or nothing. */
async function cardIn($: Engine, input: never): Promise<{ text: string; right: number } | null> {
  const ui = await $.ui.mount(input).catch(() => null)
  if (ui === null) return null
  const boxes = (await ui.findAll({ type: 'Box' })) as unknown as { props: { position?: string; right: number } }[]
  const card = boxes.find(({ props }) => props.position === 'absolute')
  const words = ((await ui.findAll({ type: 'Text' })) as unknown as { text: string }[]).map(one => one.text).join('|')
  await ui.unmount()
  return card === undefined ? null : { text: words, right: card.props.right }
}

test('pointing at a bar floats its card, and moving away takes it back', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  for (const surface of ['terminal', 'desktop']) {
    const ui = await $.ui.mount(band(surface))
    await (ui as never as Ui).advance(120)
    expect(await cardIn($, beside(surface))).toBe(null)
    await (ui as never as Point).pointer({ type: 'enter', x: 3, y: 0 })
    await (ui as never as Point).pointer({ type: 'move', x: 3, y: 0 })
    const first = (await cardIn($, beside(surface)))!
    expect(/^5-hour limit\|42%\|Resets in .*\|Even pace now: 60%.*\|Lasts until/.test(first.text)).toBe(true)
    // The terminal gives it 40 columns on the right, so there it stands.
    expect((await cardIn($, beside(surface, { floatColumns: 40, floatRows: 8 })))!.right).toBe(0)
    // Not where another app shows the same session.
    expect(await cardIn($, beside(surface === 'terminal' ? 'desktop' : 'terminal'))).toBe(null)
    // No room.
    expect(await cardIn($, beside(surface, { floatColumns: 30 }))).toBe(null)
    expect(await cardIn($, beside(surface, { floatRows: 4 }))).toBe(null)
    await (ui as never as Point).pointer({ type: 'move', x: 60, y: 0 })
    const second = (await cardIn($, beside(surface)))!
    expect(/^Weekly limit\|31%/.test(second.text)).toBe(true)
    expect(second.right < first.right && second.right >= 0).toBe(true)
    await (ui as never as Point).pointer({ type: 'leave', x: 60, y: 0 })
    expect(await cardIn($, beside(surface))).toBe(null)
    await ui.unmount()
  }
})

test('a limit\'s card tells the promotion where there is a row for it', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const clock = engine(on, { promo: () => promoLine(156), room: () => ({ tokens: 60_000, window: 200_000 }) })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Ui).advance(120)
  const at = async (x: number, more = {}): Promise<string> => {
    await (ui as never as Point).pointer({ type: 'move', x, y: 0 })
    return (await cardIn($, beside('terminal', { floatColumns: 40, floatRows: 8, ...more })))!.text
  }
  expect(/^Context\|((?!usage).)*$/.test(await at(3))).toBe(true)
  expect(/^5-hour limit\|.*\|Lasts until[^|]*\|2x usage, 6d12h left$/.test(await at(45))).toBe(true)
  expect(/^Weekly limit\|.*\|2x usage, 6d12h left$/.test(await at(90))).toBe(true)
  expect(/2x usage/.test(await at(90, { floatRows: 7 }))).toBe(true)
  // One row less, and the rest still shows.
  expect(/^Weekly limit\|31%\|Resets in [^|]*\|Even pace[^|]*\|Lasts until[^|]*$/.test(await at(90, { floatRows: 6 }))).toBe(true)
  await ui.unmount()
})

test('with the bars switched off no card stays behind', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Point).pointer({ type: 'move', x: 3, y: 0 })
  expect((await cardIn($, beside('terminal'))) === null).toBe(false)
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect(await cardIn($, beside('terminal'))).toBe(null)
  await $.command.run({ command: 'bars', args: 'on' } as never)
  await $.session.start(start)
  await clock.settle()
  expect(await cardIn($, beside('terminal'))).toBe(null)
  await ui.unmount()
})

// ---- The panel ----

const PARTS = [
  { id: 'system_tools', name: 'System tools', tokens: 18_400, color: 'inactive', kind: 'used' },
  { id: 'messages', name: 'Messages', tokens: 61_000, color: 'permission', kind: 'used' },
  { id: 'custom_agents', name: 'Custom agents', tokens: 300, color: 'permission', kind: 'used' },
  { id: 'mcp_tools_deferred', name: 'MCP tools (deferred)', tokens: 90_000, color: 'inactive', kind: 'deferred' },
  { id: 'free_space', name: 'Free space', tokens: 290_000, color: 'promptBorder', kind: 'free' },
]
const pane = (surface: string, more: Record<string, unknown> = {}): never =>
  ({ plugin: 'status-bar-moving-bars', component: 'Pane', requestId: 'usage', surface, viewport: { columns: 180, rows: 46, isFullscreen: true }, props: { title: 'Usage', isFocused: false, bodyColumns: 46, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {}, ...more } }) as never
/** An engine that seats panes, unless the window is too narrow, and counts how often it is asked for the parts. */
function paned(on: On, { isWide = () => true, compact = async () => ({ messages: [{ role: 'user', text: 'summary' }] }), promo = () => '' }: { isWide?: () => boolean; compact?: () => Promise<object>; promo?: () => string } = {}) {
  const was = { open: false, asked: 0, toasts: [] as string[], tokens: 108_000 }
  on('ui.panes', () => ({ value: was.open ? [{ id: 'usage', title: 'Usage', isPlaced: isWide() }] : [] }) as never)
  on('ui.open', () => ((was.open = true), { value: isWide() ? { isPlaced: true } : { isPlaced: false, reason: 'narrow' } }) as never)
  on('ui.close', () => ((was.open = false), { value: undefined }) as never)
  on('ui.toast', (_, e) => (was.toasts.push(JSON.stringify(e)), { value: undefined }) as never)
  on('session.compact', compact as never)
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const room = (isAsked: boolean): object => {
    if (isAsked) was.asked += 1
    return { tokens: was.tokens, window: 1_000_000, ...(isAsked && { breakdown: { rawMaxTokens: 400_000, autoCompactThreshold: 367_000, categories: PARTS } }) }
  }
  return { was, clock: engine(on, { room, promo }) }
}
type Panel = { find: (q: object) => Promise<{ text: string } | null>; findAll: (q: object) => Promise<{ text: string }[]>; press: (q: object) => Promise<void>; unmount: () => Promise<void> }
const wordsIn = async (ui: Panel): Promise<string> => (await ui.findAll({ type: 'Text' })).map(one => one.text).join('|')

test('a click on a bar opens the panel, the next one closes it, and the card stays away meanwhile', async ($, on) => {
  const { was, clock } = paned(on)
  await $.session.start(start)
  await clock.settle()
  const ui = (await $.ui.mount(band('terminal'))) as never as Ui & Point & { unmount: () => Promise<void> }
  const click = async (x: number, button = 'left'): Promise<void> => {
    await ui.pointer({ type: 'move', x, y: 0 })
    await ui.pointer({ type: 'down', x, y: 0, button })
    await ui.pointer({ type: 'up', x, y: 0, button })
  }
  await click(3, 'right')
  expect(was.open).toBe(false)
  expect((await cardIn($, beside('terminal'))) === null).toBe(false)
  await click(3)
  expect(was.open).toBe(true)
  expect(await cardIn($, beside('terminal'))).toBe(null)
  await ui.pointer({ type: 'move', x: 80, y: 0 })
  expect(await cardIn($, beside('terminal'))).toBe(null)
  await click(80)
  expect(was.open).toBe(false)
  expect((await cardIn($, beside('terminal'))) === null).toBe(false)
  expect(was.toasts.length).toBe(0)
  // Opened with the keys, while the pointer rests on a bar.
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  expect(await cardIn($, beside('terminal'))).toBe(null)
  await ui.unmount()
})

test('where a click may not open it, it says how to', async ($, on) => {
  const { was, clock } = paned(on, { isWide: () => false })
  await $.session.start(start)
  await clock.settle()
  const ui = (await $.ui.mount(band('terminal'))) as never as Point & { unmount: () => Promise<void> }
  await ui.pointer({ type: 'down', x: 3, y: 0, button: 'left' })
  expect([was.open, was.toasts.length, /\/bars panel/.test(was.toasts[0]!)]).toEqual([false, 1, true])
  await ui.unmount()
})

test('the panel tells what fills the context, on every surface', async ($, on) => {
  const { was, clock } = paned(on)
  await $.session.start(start)
  await clock.settle()
  const done = (await $.command.run({ command: 'bars', args: 'panel' } as never)) as { text?: string }
  expect([was.open, /opened/.test(done.text ?? '')]).toEqual([true, true])
  await clock.settle()
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile']) {
    const ui = (await $.ui.mount(pane(surface))) as never as Panel
    const words = await wordsIn(ui)
    expect(/Context\|27%.*108k of 400k tokens used.*5-hour limit\|42%.*Weekly limit\|31%/.test(words)).toBe(true)
    // The biggest first, and nothing that takes no room.
    expect(/Messages\|━{10}\|61k\|System tools\|━{3}\|18k\|Custom agents\|━\|<1k\|5-hour/.test(words)).toBe(true)
    await ui.unmount()
  }
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  expect(was.open).toBe(false)
})

test('the panel tells what the chat has used, as far as it is known', async ($, on) => {
  expect(chatIn(ALL_SAID)).toEqual({ time: '82h25m', cost: '$98.74', rate: '$1.20/hr'.slice(0, 5), out: '555' })
  expect(chatIn(`${FIVE}\n${PLACE}`)).toEqual({ time: null, cost: null, rate: null, out: null })
  const { ui, line, left, draw } = await below($, on, ALL_SAID)
  await left()
  const panel = async (): Promise<string> => {
    const one = (await $.ui.mount(pane('terminal'))) as never as Panel
    const words = await wordsIn(one)
    await one.unmount()
    return /This chat so far.*/.exec(words)?.[0] ?? ''
  }
  expect(await panel()).toBe('This chat so far|$98.74|Open for|82h25m|Cost per hour, breaks too|$1.20|Last answer|555 tokens|At API prices. It is not your bill.')
  // Only what the person wants to see in the status bar.
  await line.unmount()
  const some = await draw(`${FIVE}  ${TIME}\n${PLACE}`)
  await left()
  expect(await panel()).toBe('This chat so far||Open for|82h25m')
  await some.unmount()
  const none = await draw(`${FIVE}\n${PLACE}`)
  await left()
  expect(await panel()).toBe('')
  await none.unmount()
  await ui.unmount()
})

test('the panel tells the promotion once', async ($, on) => {
  const { clock } = paned(on, { promo: () => promoLine(156) })
  await $.session.start(start)
  await clock.settle()
  const ui = (await $.ui.mount(pane('terminal'))) as never as Panel
  expect((await wordsIn(ui)).match(/2x usage, 6d12h left/g)?.length).toBe(1)
  await ui.unmount()
})

test('no line of the panel is wider than the panel', async ($, on) => {
  const { clock } = paned(on)
  await $.session.start(start)
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  await clock.settle()
  for (const bodyColumns of [24, 40, 46, 120]) {
    const ui = (await $.ui.mount(pane('terminal', { bodyColumns }))) as never as { findAll: (q: object) => Promise<{ props: { width?: unknown } }[]>; unmount: () => Promise<void> }
    for (const { props } of await ui.findAll({ type: 'Box' })) if (typeof props.width === 'number') expect(props.width <= Math.min(60, bodyColumns - 2) || props.width <= 24).toBe(true)
    await ui.unmount()
  }
})

test('the button asks first, and only yes compacts', async ($, on) => {
  let times = 0
  let end = (_: object): void => undefined
  const { clock } = paned(on, { compact: () => ((times += 1), new Promise(resolve => (end = resolve))) })
  await $.session.start(start)
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  await clock.settle()
  const ui = (await $.ui.mount(pane('terminal'))) as never as Panel
  await ui.press({ key: 'compact' })
  expect(/can't undo that/.test(await wordsIn(ui))).toBe(true)
  await ui.press({ key: 'compact-no' })
  expect([times, /can't undo that/.test(await wordsIn(ui))]).toEqual([0, false])
  await ui.press({ key: 'compact' })
  await ui.press({ key: 'compact-yes' })
  await clock.settle()
  expect([times, /Compacting\./.test(await wordsIn(ui)), (await ui.findAll({ type: 'Button' })).length]).toEqual([1, true, 0])
  end({ messages: [{ role: 'user', text: 'summary', toolUses: [], toolResults: [] }], tokensBefore: 99_000, tokensAfter: 28_000 })
  await clock.settle()
  const words = await wordsIn(ui)
  // 28k is the chat alone, without the tools and the memory files.
  expect([/Done\./.test(words), /28k/.test(words)]).toEqual([true, false])
  await ui.unmount()
})

test('when it cannot compact it says why, and it does not ask while Claude works', async ($, on) => {
  let times = 0
  const { clock } = paned(on, { compact: () => ((times += 1), Promise.resolve({ skip: 'a hook said no' })) })
  await $.session.start(start)
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  await clock.settle()
  const ui = (await $.ui.mount(pane('terminal'))) as never as Panel
  await ui.press({ key: 'compact' })
  await ui.press({ key: 'compact-yes' })
  await clock.settle()
  expect(/Not compacted: a hook said no/.test(await wordsIn(ui))).toBe(true)
  await $.session.state({ status: 'busy' } as never)
  await ui.press({ key: 'compact' })
  expect([times, /still working/.test(await wordsIn(ui)), /can't undo/.test(await wordsIn(ui))]).toEqual([1, true, false])
  await $.session.state({ status: 'idle' } as never)
  await ui.press({ key: 'compact' })
  expect(/can't undo/.test(await wordsIn(ui))).toBe(true)
  // Opened again it starts at rest.
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  expect(/can't undo/.test(await wordsIn(ui))).toBe(false)
  await ui.unmount()
})

test('closed, the panel costs nothing: the slow question is not asked for it', async ($, on) => {
  const { was, clock } = paned(on)
  await $.session.start(start)
  await clock.settle()
  const before = was.asked
  // The chat grows all the while.
  for (let i = 0; i < 4; i += 1) {
    was.tokens += 5000
    await clock.advance(60_000)
  }
  expect(was.asked).toBe(before)
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  await clock.settle()
  expect(was.asked).toBe(before + 1)
})

// ---- The message ----

test('the message says how full, when it runs out and when it resets', () => {
  expect(/^5-hour limit at 94%\. At this speed it runs out in 11m\. It resets at \d\d:\d\d\.$/.test(warningOf(five(94.6), T))).toBe(true)
  expect(/^5-hour limit at 92%\. It should last until it resets\. It resets at \d\d:\d\d\.$/.test(warningOf(five(92, 10 * 60e3), T))).toBe(true)
  expect(/^Weekly limit used up\. It resets [A-Z][a-z]{2} \d\d:\d\d\.$/.test(warningOf({ kind: 'seven_day', used: 100, resetAt: T + 90 * HOUR, at: T }, T))).toBe(true)
  // In the first two minutes nobody can say.
  expect(/^5-hour limit at 95%\. It resets at \d\d:\d\d\.$/.test(warningOf(five(95, 5 * HOUR - 60e3), T))).toBe(true)
  for (const kept of [undefined, null, 'x', 7, [], { five_hour: 'soon' }]) expect(toldFrom(kept)).toEqual({})
})

/** One session at 93% of the 5 hours, unless told otherwise, and what it told. */
async function warned($: Engine, on: On, { kept = {}, five: used = 93, isFirst = () => true, focus = () => undefined, surface = 'terminal', promo, usage, env, conf, view }: { kept?: Record<string, unknown>; five?: number; isFirst?: () => boolean; focus?: () => string | undefined; surface?: 'terminal' | 'vscode' | 'desktop'; promo?: () => string; usage?: () => string; env?: Record<string, string>; conf?: string; view?: Record<string, unknown> } = {}) {
  const said: { text: string; timeoutMs?: number }[] = []
  // `isFirst` says no where another session wrote between the read and the write.
  on('store.get', (_, e) => {
    const { key, isVersioned } = e as unknown as { key: string; isVersioned?: boolean }
    return { value: kept[key], ...(isVersioned && { version: 1 }) } as never
  })
  on('store.set', (_, e) => {
    const { key, value } = e as unknown as { key: string; value: unknown }
    const isSet = key !== 'told' || isFirst()
    if (isSet) kept[key] = value
    return { value: { isSet, version: 2 } } as never
  })
  on('state.get', { plugin: 'engine', key: 'focus' }, () => ({ value: { value: focus(), version: 1 } }) as never)
  on('ui.toast', (_, e) => (said.push(e as never), { value: undefined }) as never)
  on('ui.panes', () => ({ value: [] }) as never)
  const clock = engine(on, { kept: null, five: used, ...(promo && { promo }), ...(usage && { usage }), ...(env && { env }), ...(conf && { conf }) })
  await $.session.start({ ...start, surface })
  await clock.settle()
  const ui = (await $.ui.mount(band(surface, view))) as never as Ui & Point & { unmount: () => Promise<void> }
  if (surface !== 'vscode') await ui.advance(120)
  await clock.settle()
  return { said, clock, ui, kept }
}

test('it is told once, and long enough to read', async ($, on) => {
  const { said, clock, ui } = await warned($, on)
  expect(said.length).toBe(1)
  expect(/^5-hour limit at 93%/.test(said[0]!.text)).toBe(true)
  expect(said[0]!.timeoutMs! >= 10_000).toBe(true)
  for (const five of [94, 97, 100]) {
    await measure($, windows(Date.now(), five, 32, five))
    await clock.advance(61_000)
  }
  expect(said.length).toBe(1)
  await measure($, windows(Date.now(), 100, 91))
  await clock.settle()
  expect(said.length).toBe(2)
  expect(/^Weekly limit at 91%/.test(said[1]!.text)).toBe(true)
  await ui.unmount()
})

test('under 90% there is no message', async ($, on) => {
  const { said, clock, ui } = await warned($, on, { five: 89 })
  await clock.advance(61_000)
  expect(said.length).toBe(0)
  await ui.unmount()
})

test('the next window of a limit is told of again', async ($, on) => {
  const { said, clock, ui } = await warned($, on, { kept: { told: { five_hour: Date.now() - 3 * HOUR } } })
  expect(said.length).toBe(1)
  await clock.settle()
  await ui.unmount()
})

test('what another session told is not told again, though its reset is some seconds off', async ($, on) => {
  const { said, clock, ui } = await warned($, on, { kept: { told: { five_hour: Date.now() + 2 * HOUR + 4000 } } })
  await clock.advance(61_000)
  expect(said.length).toBe(0)
  await ui.unmount()
})

test('a window nobody looks at waits, and tells once somebody does', async ($, on) => {
  const { said, clock, ui, kept } = await warned($, on, { five: 80 })
  await ui.setWindowFocused(false)
  await ui.advance(1100)
  await $.session.state({ status: 'busy' } as never)
  await measure($, windows(Date.now(), 95, 32))
  await clock.advance(61_000)
  expect(said.length).toBe(0)
  await ui.setWindowFocused(true)
  await ui.advance(1100)
  await clock.settle()
  expect(said.length).toBe(1)
  // Seen for sure, so the other sessions need not tell it.
  const { five_hour } = kept.told as { five_hour: number }
  expect(Math.abs(five_hour - Date.now() - 2 * HOUR) < 60_000).toBe(true)
  await ui.unmount()
})

for (const [other, times] of [['five_hour', 0], ['seven_day', 1]] as const) {
  test(`two sessions at once: the second looks again, and tells it ${times} times if the first told ${other}`, async ($, on) => {
    let isFirst = false
    const { said, clock, ui, kept } = await warned($, on, { five: 80, isFirst: () => isFirst })
    await ui.pointer({ type: 'move', x: 3, y: 0 })
    await $.session.state({ status: 'busy' } as never)
    await measure($, windows(Date.now(), 95, 32))
    await clock.settle()
    expect(said.length).toBe(0)
    kept.told = { [other]: Date.now() + (other === 'five_hour' ? 2 : 90) * HOUR }
    isFirst = true
    await clock.advance(61_000)
    expect(said.length).toBe(times)
    // What the first one wrote is still there.
    expect(Object.keys(kept.told as object).includes(other)).toBe(true)
    await ui.unmount()
  })
}

test('where nobody knows if it was seen, the other sessions may still tell it', async ($, on) => {
  const { said, clock, ui, kept } = await warned($, on)
  expect([said.length, kept.told]).toEqual([1, undefined])
  await clock.advance(61_000)
  expect([said.length, kept.told]).toEqual([1, undefined])
  // Now somebody is here, so the others need not.
  await ui.pointer({ type: 'move', x: 3, y: 0 })
  await clock.settle()
  expect([said.length, Object.keys(kept.told as object)]).toEqual([1, ['five_hour']])
  await ui.unmount()
})

test('Claude Code knows best whether the window is in front', async ($, on) => {
  let now = 'blurred'
  const { said, clock, ui, kept } = await warned($, on, { focus: () => now })
  await ui.pointer({ type: 'move', x: 3, y: 0 })
  await clock.advance(61_000)
  expect([said.length, kept.told]).toEqual([0, undefined])
  now = 'focused'
  await clock.advance(61_000)
  expect([said.length, Object.keys(kept.told as object)]).toEqual([1, ['five_hour']])
  await ui.unmount()
})

test('a mouse that was here before says nothing about now', async ($, on) => {
  const { said, clock, ui, kept } = await warned($, on, { five: 80 })
  await ui.pointer({ type: 'move', x: 3, y: 0 })
  await ui.pointer({ type: 'leave', x: 3, y: 0 })
  await $.session.state({ status: 'busy' } as never)
  await measure($, windows(Date.now(), 95, 32))
  await clock.settle()
  expect([said.length, kept.told]).toEqual([1, undefined])
  await ui.unmount()
})

test('what could not be written down is written at the next look, and not told again', async ($, on) => {
  let isBroken = true
  const { said, clock, ui, kept } = await warned($, on, {
    focus: () => 'focused',
    isFirst: () => {
      if (isBroken) throw new Error('the store is busy')
      return true
    },
  })
  expect([said.length, kept.told]).toEqual([1, undefined])
  isBroken = false
  await clock.advance(61_000)
  expect([said.length, Object.keys(kept.told as object)]).toEqual([1, ['five_hour']])
  await ui.unmount()
})

test('where no bars are drawn that could tell, it comes within a minute', async ($, on) => {
  const { said, clock, ui } = await warned($, on, { surface: 'vscode' })
  expect(said.length).toBe(0)
  await clock.advance(61_000)
  expect(said.length).toBe(1)
  await ui.unmount()
})

test('a question in place of the bars does not hold the message back', async ($, on) => {
  const { said, clock, ui } = await warned($, on, { five: 80, surface: 'desktop' })
  await ui.setWindowFocused(false)
  await ui.advance(1100)
  await ui.unmount()
  const other = (await $.ui.mount(band('desktop', { hasSurvey: true }))) as never as { unmount: () => Promise<void> }
  await $.session.state({ status: 'busy' } as never)
  await measure($, windows(Date.now(), 95, 32))
  await clock.advance(61_000)
  expect(said.length).toBe(1)
  await other.unmount()
})

test('switched off, there is no message either', async ($, on) => {
  const { said, clock, ui } = await warned($, on, { kept: { mode: 'off' } })
  await clock.advance(61_000)
  expect(said.length).toBe(0)
  await $.command.run({ command: 'bars', args: 'on' } as never)
  await clock.settle()
  expect(said.length).toBe(1)
  await ui.unmount()
})

test('the demo shows the message too, and writes nothing down', async ($, on) => {
  const { said, clock, ui, kept } = await warned($, on, { five: 20 })
  await $.command.run({ command: 'bars', args: 'demo' } as never)
  await clock.advance(DEMO_CLOSE_MS + 10)
  expect(said.length).toBe(1)
  expect(/^Demo: 5-hour limit at 94%\. At this speed/.test(said[0]!.text)).toBe(true)
  expect(kept.told).toBe(undefined)
  await ui.unmount()
})

test('hidden by the [-], /bars says how to get them back', async ($, on) => {
  const { ui } = await warned($, on, { five: 20 })
  const answer = async (args: string): Promise<string> => ((await $.command.run({ command: 'bars', args } as never)) as { text: string }).text
  const says = async (): Promise<boolean[]> => {
    const all: boolean[] = []
    for (const args of ['', 'demo', 'still', 'on', 'off', '']) all.push((await answer(args)).includes('ctrl+x ctrl+a'))
    await answer('on')
    return all
  }
  expect(await says()).toEqual([false, false, false, false, false, false])
  await ui.unmount()
  const hidden = (await $.ui.mount(band('terminal', { isCollapsed: true }))) as never as { unmount: () => Promise<void> }
  // Switched off, they would not show either way.
  expect(await says()).toEqual([true, true, true, true, false, false])
  await hidden.unmount()
  // And back again.
  const shown = (await $.ui.mount(band('terminal'))) as never as { unmount: () => Promise<void> }
  expect(await says()).toEqual([false, false, false, false, false, false])
  await shown.unmount()
})

// ---- The status bar below ----

const E = '\x1b'
/** As the status bar writes them, styles and all. */
const CTX = `${E}[33m▲${E}[0m ${E}[31m${E}[38;2;46;204;64m█${E}[38;2;255;220;0m█${E}[35m│${E}[31m${E}[2m░${E}[31m${E}[0m ${E}[31m82% of 400k${E}[0m`
const FIVE = `5hr (2h1m) ${E}[32m█${E}[2m░${E}[32m${E}[0m ${E}[32m42%${E}[0m`
const WEEK = `wk (▲3d2h) ${E}[33m█${E}[35m│${E}[33m${E}[0m ${E}[33m71%${E}[0m~`
const OPUS = `wk:Opus (3d2h) ${E}[33m█${E}[2m░${E}[33m${E}[0m ${E}[33m81%${E}[0m`
const MODEL = `${E}[38;5;208m◆ Opus${E}[0m`
const ALL_THREE = ['context', 'five_hour', 'seven_day'] as const

test('of the status bar goes what stands above, and nothing else', () => {
  const place = `${E}[36mC:/my  project${E}[0m`
  expect(withoutBars(`${MODEL}  ${CTX}  ${FIVE}  ${WEEK}  2x usage (6d23h)  1m\n${place}`, ALL_THREE)).toBe(`${MODEL}  2x usage (6d23h)  1m\n${place}`)
  // One at a time, in any place.
  expect(withoutBars(`${CTX}  ${MODEL}  ${FIVE}`, ['context'])).toBe(`${MODEL}  ${FIVE}`)
  expect(withoutBars(`${CTX}  ${MODEL}  ${FIVE}`, ['five_hour'])).toBe(`${CTX}  ${MODEL}`)
  // The limit of one model shows nowhere else.
  expect(withoutBars(`${FIVE}  ${OPUS}`, ALL_THREE)).toBe(OPUS)
  // A line of its own leaves no gap, but a blank one stays as it was.
  expect(withoutBars(`${MODEL}\n${CTX}  ${FIVE}  ${WEEK}\n\n${place}`, ALL_THREE)).toBe(`${MODEL}\n\n${place}`)
  expect(withoutBars(`${CTX}  ${FIVE}`, ALL_THREE)).toBe('')
  expect(withoutBars(`${CTX}  ${FIVE}`, [])).toBe(`${CTX}  ${FIVE}`)
  // Somebody else's status line, and names that look a bit like a bar.
  for (const other of ['Opus  ████░░ 40%  $1.20', 'CPU  ██░ 20%', '5h  ██░ 42%  7d  █░░ 20%', '███░ 50%', 'ctx ███░░ 40%  $1.20', 'session 5h ██░ 42% | week █░░ 12%', '█ 40% done  main', 'wk 12%  5hr (2h)', '  indented  text  ']) expect(withoutBars(other, ALL_THREE)).toBe(other)
})

test('the promotion goes from the status bar by its own label', () => {
  const badge = `${E}[32m2x usage (6d12h)${E}[0m`
  expect(withoutBars(`${MODEL}  ${badge}  1m`, ['promo'], '2x')).toBe(`${MODEL}  1m`)
  expect(withoutBars(`${MODEL}  2x usage`, ['promo'], '2x')).toBe(MODEL)
  expect(withoutBars(`${MODEL}  1.5x more usage (<1m)`, ['promo'], '1.5x more')).toBe(MODEL)
  // Another one, no label, not asked for, or other words about usage.
  for (const [text, kinds, label] of [[badge, ['promo'], '3x'], [badge, ['promo'], undefined], [badge, ALL_THREE, '2x'], ['Monthly usage (3d)  12x usage (3d)  2x usage 40%  2x usage (3d) left  2x usage (a) (b)', ['promo'], '2x']] as const) expect(withoutBars(text, kinds, label)).toBe(text)
})

type Mounted = { unmount: () => Promise<void> }
/** So low that only the bars fit above, and the status bar keeps all its other words. */
const LOW = { maxRows: 1 }
/** A terminal with the status bar below, one session of `warned`, and what is left of the status bar's text. */
async function below($: Engine, on: On, text: string, more: { surface?: 'terminal' | 'desktop'; maxRows?: number; isBroken?: () => boolean; promo?: () => string; usage?: () => string; env?: Record<string, string>; conf?: string; view?: Record<string, unknown> } = {}) {
  const drawn: (string | null)[] = []
  const word: { now?: string } = {}
  on('ui.render', { component: 'StatusLine' }, (_, e, next) => (drawn.push(e.props.text), next(e)))
  on('session.id', () => ({ value: 'me-1' }) as never)
  on('state.set', { plugin: 'status-bar-moving-bars', key: 'above' }, (_, e, next) => (more.isBroken?.() ? ({ deny: 'not now' } as never) : next(e)))
  on('env.set', (_, e) => {
    const { name, value } = e as unknown as { name: string; value?: string }
    if (name === 'STATUSLINE_ABOVE') word.now = value
    return { value: {} } as never
  })
  const session = await warned($, on, { five: 42, surface: more.surface ?? 'terminal', ...(more.promo && { promo: more.promo }), ...(more.usage && { usage: more.usage }), ...(more.env && { env: more.env }), ...(more.conf && { conf: more.conf }), ...(more.view && { view: more.view }) })
  const props = { isManaged: false, isWorking: false, maxRows: more.maxRows ?? 5, columns: 110 }
  const draw = async (said = text): Promise<Mounted> => (await $.ui.mount({ plugin: 'status-bar-moving-bars', component: 'StatusLine', requestId: 'line', surface: 'terminal', viewport: { columns: 110, rows: 40, isFullscreen: true }, props: { ...props, text: said } } as never)) as never as Mounted
  const line = await draw()
  const left = async (): Promise<string | null | undefined> => {
    await session.clock.advance(1)
    await session.clock.settle()
    return drawn.at(-1)
  }
  /** Draws the band another way, and says what is left then. */
  const leftUnder = async (props: Record<string, unknown>): Promise<string | null | undefined> => {
    const other = (await $.ui.mount(band('terminal', { ...more.view, ...props }))) as never as Mounted
    const is = await left()
    await other.unmount()
    return is
  }
  return { ...session, line, draw, left, leftUnder, word }
}

test('the status bar leaves out what the terminal shows above, and gets it back when that goes', async ($, on) => {
  const text = `${FIVE}  ${WEEK}  ${MODEL}`
  const { ui, line, left, leftUnder, word } = await below($, on, text, { view: LOW })
  expect([await left(), word.now]).toEqual([MODEL, 'me-1 usage_5h usage_7d'])
  await ui.unmount()
  // Put away, back, a question in their place, room for one, and no row to spare.
  expect([await leftUnder({ isCollapsed: true }), word.now]).toEqual([text, undefined])
  expect(await leftUnder({})).toBe(MODEL)
  expect([await leftUnder({ hasSurvey: true }), word.now]).toEqual([text, undefined])
  expect([await leftUnder({ bodyColumns: 29 }), word.now]).toEqual([`${WEEK}  ${MODEL}`, 'me-1 usage_5h'])
  expect(await leftUnder({ maxRows: 0 })).toBe(text)
  const back = (await $.ui.mount(band('terminal', LOW))) as never as Mounted
  expect(await left()).toBe(MODEL)
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect([await left(), word.now]).toEqual([text, undefined])
  // The demo has no real numbers, so those stay below.
  await $.command.run({ command: 'bars', args: 'demo' } as never)
  expect(await left()).toBe(text)
  await back.unmount()
  await line.unmount()
})

test('the promotion leaves the status bar only where a card can tell it', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const badge = '2x usage (6d12h)'
  const text = `${FIVE}  ${WEEK}  ${MODEL}  ${badge}`
  const { ui, line, left, leftUnder, word } = await below($, on, text, { promo: () => promoLine(156), view: LOW })
  const both = 'me-1 usage_5h usage_7d'
  // Nobody knows yet if there is room for a card.
  expect([await left(), word.now]).toEqual([`${MODEL}  ${badge}`, both])
  const with_ = async (props: object): Promise<unknown[]> => {
    const cell = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: 8, ...props }))) as never as Mounted
    const is = await left()
    await cell.unmount()
    return [is, word.now]
  }
  const away = [MODEL, `${both} usage_promo`]
  const stays = [`${MODEL}  ${badge}`, both]
  expect(await with_({})).toEqual(away)
  // Too low and too narrow.
  expect(await with_({ floatRows: 6 })).toEqual(stays)
  expect(await with_({ floatRows: 7 })).toEqual(away)
  expect(await with_({ floatColumns: 39 })).toEqual(stays)
  expect(await with_({})).toEqual(away)
  // The desktop app has its own room.
  const other = (await $.ui.mount(beside('desktop', { floatRows: 2 }))) as never as Mounted
  expect(await left()).toBe(MODEL)
  await other.unmount()
  await ui.unmount()
  // Put away, everything is back, and a survey does the same.
  expect(await leftUnder({ isCollapsed: true })).toBe(text)
  expect(await leftUnder({})).toBe(MODEL)
  expect(await leftUnder({ hasSurvey: true })).toBe(text)
  await line.unmount()
})

/** The cell the card hangs from, in a window with room for it. */
const roomy = beside('terminal', { floatColumns: 40, floatRows: 8 })

for (const [why, promo, env] of [
  ['that is still to come', promoLine(9, '2x', 1), {}],
  ['that is over', promoLine(-1), {}],
  ['without a mouse to point with', promoLine(9), { CLAUDE_CODE_DISABLE_MOUSE: '1' }],
  ['without a mouse that clicks', promoLine(9), { CLAUDE_CODE_DISABLE_MOUSE_CLICKS: 'true' }],
] as const) {
  test(`a promotion ${why} is left to the status bar`, async ($, on) => {
    on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
    const { ui, line, left, word } = await below($, on, `${FIVE}  2x usage (1h0m)`, { promo: () => promo, env, view: LOW })
    const cell = (await $.ui.mount(roomy)) as never as Mounted
    expect([await left(), word.now]).toEqual(['2x usage (1h0m)', 'me-1 usage_5h usage_7d'])
    await cell.unmount()
    await line.unmount()
    await ui.unmount()
  })
}

test('a promotion made longer while nothing is drawn above shows in the status bar', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  let promo = promoLine(1)
  const { ui, clock, line, draw, left } = await below($, on, `${FIVE}  2x usage (1h0m)`, { promo: () => promo, view: LOW })
  const cell = (await $.ui.mount(roomy)) as never as Mounted
  expect(await left()).toBe('')
  // The card goes on with the old end, and would say nothing after it.
  promo = promoLine(50)
  await clock.advance(6000)
  await line.unmount()
  const again = await draw()
  expect(await left()).toBe('2x usage (1h0m)')
  await again.unmount()
  // The next drawing tells the card.
  await ui.unmount()
  const next = (await $.ui.mount(band('terminal', LOW))) as never as Mounted
  const last = await draw()
  expect(await left()).toBe('')
  for (const one of [last, cell, next]) await one.unmount()
})

test('the cell alone says nothing of the bars, as it may be drawn before them', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const clock = engine(on, { promo: () => promoLine(9) })
  let times = 0
  on('env.set', () => ((times += 1), { value: {} }) as never)
  on('session.id', () => ({ value: 'me-1' }) as never)
  await $.session.start(start)
  const cell = (await $.ui.mount(roomy)) as never as Mounted
  await clock.advance(100)
  expect(times).toBe(0)
  const ui = (await $.ui.mount(band('terminal'))) as never as Mounted
  await clock.advance(100)
  expect(times).toBe(1)
  for (const one of [ui, cell]) await one.unmount()
})

test('a badge that could not be given back at once is so at the next drawing of either', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  let isBroken = false
  const { ui, clock, line, left } = await below($, on, `${FIVE}  2x usage (9h0m)`, { promo: () => promoLine(9), isBroken: () => isBroken, view: LOW })
  const cell = (await $.ui.mount(roomy)) as never as Mounted
  expect(await left()).toBe('')
  await cell.unmount()
  isBroken = true
  const low = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: 5 }))) as never as Mounted
  await clock.advance(5000)
  expect(await left()).toBe('')
  await low.unmount()
  isBroken = false
  // Only the cell is drawn again, as low as it was.
  const still = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: 5 }))) as never as Mounted
  expect(await left()).toBe('2x usage (9h0m)')
  for (const one of [still, line, ui]) await one.unmount()
})

test('what the desktop app shows says nothing about the terminal', async ($, on) => {
  const { ui, line, left } = await below($, on, FIVE, { surface: 'desktop' })
  expect(await left()).toBe(FIVE)
  await line.unmount()
  await ui.unmount()
})

test('where rows are short the status bar stays as it is, as a changed one would lose a row', async ($, on) => {
  const text = `main\nEdit: a.ts\n${MODEL}  ${FIVE}`
  const { ui, line, left } = await below($, on, text, { maxRows: 1, view: LOW })
  expect(await left()).toBe(text)
  await line.unmount()
  await ui.unmount()
})

test('with no row at all below, what stands above is not told there again', async ($, on) => {
  const text = `${MODEL}  ${FIVE}\n${PLACE}\n${DOING}`
  const { ui, line, left } = await below($, on, text, { maxRows: 0, view: { maxRows: 2 } })
  expect([await left(), await wordsAbove(ui)]).toEqual(['', ['◆ Opus', 'C:\\my\\project on ↱ main']])
  await line.unmount()
  await ui.unmount()
})

test('the latest words stand above, also when older ones had to wait to be written', async ($, on) => {
  // The older ones are refused until the newer ones are there.
  let hasNew = false
  on('state.set', { plugin: 'status-bar-moving-bars', key: 'raised' }, (_, e, next) => {
    const isOld = JSON.stringify(e).includes('stash')
    if (isOld && !hasNew) return { deny: 'not now' } as never
    hasNew = true
    return next(e)
  })
  const { ui, clock, line, left, draw } = await below($, on, `${FIVE}\n${PLACE}  ${STASH}`)
  await left()
  await line.unmount()
  const last = await draw(`${FIVE}\n${PLACE}  ${LINES}`)
  await clock.advance(200)
  await clock.settle()
  expect(hasNew).toBe(true)
  expect(await wordsAbove(ui)).toEqual(['C:\\my\\project on ↱ main|+99 -2'])
  await last.unmount()
  await ui.unmount()
})

test('bars that went come back below, also when that could not be written at first', async ($, on) => {
  let isBroken = false
  const { ui, clock, line, left, leftUnder } = await below($, on, FIVE, { isBroken: () => isBroken })
  expect(await left()).toBe('')
  await ui.unmount()
  isBroken = true
  const away = (await $.ui.mount(band('terminal', { isCollapsed: true }))) as never as Mounted
  expect(await left()).toBe('')
  // Refused while something is still drawn. Nothing is drawn again after that, so it has to come by itself.
  await clock.advance(500)
  isBroken = false
  await clock.advance(60)
  expect(await left()).toBe(FIVE)
  await away.unmount()
  // And if it takes too long, the next drawing sees to it.
  expect(await leftUnder({})).toBe('')
  isBroken = true
  expect(await leftUnder({ isCollapsed: true })).toBe('')
  await clock.advance(5000)
  isBroken = false
  await clock.advance(5000)
  expect(await left()).toBe('')
  expect(await leftUnder({ isCollapsed: true })).toBe(FIVE)
  await line.unmount()
})

// ---- The frame round the limits ----

const PROMO: Promo = { label: '2x', from: T - HOUR, to: T + 156 * HOUR }
const three: Gauge[] = [room(60_000), five(42), { kind: 'seven_day', used: 31, resetAt: T + 90 * HOUR, at: T }]
const lines = (rows: readonly { text: string }[][]): string[] => rows.map(row => row.map(one => one.text).join(''))

test('the frame never costs a bar and never leaves its room', () => {
  const life = (columns: number) => begin({ gauges: three, promo: PROMO, isFramed: true, demoFrom: 0, isWorking: true, columns, look: DEFAULT_LOOK, isSmooth: false, isPlain: columns % 2 === 0, isStill: false }, T)
  let framed = 0
  for (let columns = 1; columns < 220; columns += 1) {
    const [bare, all] = [placed(readAll(three, T), columns, undefined, false), placed(readAll(three, T), columns, undefined, true)]
    expect(all.bars.map(({ bar }) => bar.kind)).toEqual(bare.bars.map(({ bar }) => bar.kind))
    if (!all.isFramed) {
      expect(all).toEqual(bare)
      continue
    }
    framed += 1
    const rows = lines(step(life(columns), columns, false, T + columns * 91).drawn.rows!)
    expect(rows.length).toBe(3)
    // It closes at the same place in all three.
    const ends = rows.map(row => [...row].length)
    expect([new Set(ends).size, ends[0]! <= columns]).toEqual([1, true])
    expect([/^ *╭.*╮$/, /│ 5h .* │$/, /^ *╰─+╯$/].map((like, i) => like.test(rows[i]!))).toEqual([true, true, true])
    expect(rows[0]!.indexOf('╭')).toBe(rows[2]!.indexOf('╰'))
    expect(rows[1]!.indexOf('│ 5h')).toBe(rows[2]!.indexOf('╰'))
    // The context stands outside, where it was.
    if (all.bars[0]!.bar.kind === 'context') expect(rows[1]!.startsWith('ctx ')).toBe(true)
  }
  expect(framed > 150).toBe(true)
  // It is for the limits, so the context alone has none.
  expect(placed(readAll([room(60_000)], T), 150, undefined, true).isFramed).toBe(false)
})

// ---- The weekly limit of one model ----

const fable = (used = 11, model = 'Fable'): ModelLimit => ({ kind: 'model_week', model, used, resetAt: T + 90 * HOUR, at: T })
/** As the status bar's script writes it down. */
const usageFile = (at: number, limits: unknown): string => `${Math.floor(at / 1000)} ${JSON.stringify({ five_hour: null, limits })}`
const weekly = (percent: unknown, name: unknown = 'Fable', resetAt = T + 90 * HOUR): object => ({ kind: 'weekly_scoped', group: 'weekly', percent, resets_at: new Date(resetAt).toISOString(), scope: { model: { id: null, display_name: name }, surface: null } })

test('the limit of one model is what the status bar wrote down, while that can be trusted', () => {
  const all = [{ kind: 'session', percent: 12, scope: null }, null, { kind: 'weekly_all', percent: 41, scope: null }, weekly(11)]
  expect(modelLimitFrom(usageFile(T, all), '', T)).toEqual(fable())
  // The highest of several.
  expect(modelLimitFrom(usageFile(T, [weekly(11), weekly(30, 'Opus'), weekly(2, 'Sonnet')]), '', T)).toEqual(fable(30, 'Opus'))
  expect([3600, 3601].map(secs => modelLimitFrom(usageFile(T - secs * 1000, all), '', T) !== null)).toEqual([true, false])
  expect(modelLimitFrom(usageFile(T - 3601_000, all), 'usage_cache_seconds=900', T) !== null).toBe(true)
  for (const [kept, conf] of [['', ''], ['oops', ''], [`${T / 1000} {"limits":`, ''], [usageFile(T, null), ''], [usageFile(T, []), ''], [usageFile(T, [weekly('11')]), ''], [usageFile(T, [weekly(11, null)]), ''], [usageFile(T, [weekly(11, ' ')]), ''], [usageFile(T, [weekly(11, 'Fable', T - 1)]), ''], [usageFile(T, [{ kind: 'weekly_scoped', percent: 4 }]), ''], [usageFile(T, all), 'usage_scoped=false']] as const) expect([kept, conf, modelLimitFrom(kept, conf, T)]).toEqual([kept, conf, null])
  expect(modelLimitFrom(usageFile(T, [weekly(140, `A${E}[2Jvery long name`)]), '', T)).toEqual(fable(100, 'A [2Jvery l…'))
})

test('its bar costs the others nothing but length, and says no more than it must', () => {
  const four = readAll([...three, fable()], T)
  let [fewest, most] = [Infinity, 0]
  for (let columns = 1; columns < 260; columns += 1) {
    for (const isWanted of [false, true]) {
      const [without, all] = [placed(readAll(three, T), columns, undefined, isWanted), placed(four, columns, undefined, isWanted)]
      const has = all.bars.some(({ bar }) => bar.kind === 'model_week')
      const notes = (some: typeof all.bars | typeof without.bars): string => some.filter(({ bar }) => bar.kind !== 'model_week').map(({ bar, hasNote }) => `${bar.kind} ${hasNote}`).join()
      expect([columns, all.isFramed, notes(all.bars)]).toEqual([columns, without.isFramed, notes(without.bars)])
      expect([columns, (all.bars.at(-1)?.end ?? 0) <= columns, !has || all.width >= 10]).toEqual([columns, true, true])
      if (has) fewest = Math.min(fewest, columns)
      else most = Math.max(most, columns)
    }
  }
  // The frame takes four more.
  expect([fewest, most]).toEqual([102, 105])
  const row = (gauge: Gauge): string => text({ ...scene(0, 0, 40), bars: [bar(gauge)] }).trimEnd()
  expect([/^fable .* 11%$/.test(row(fable())), /^fable .* 80% ▲ \S+$/.test(row(fable(80)))]).toEqual([true, true])
  expect(wordsOf(fable(), T, PROMO)).toEqual({ title: 'Weekly Fable limit', percent: '11%', isHigh: false, lines: wordsOf({ ...fable(), kind: 'seven_day' }, T, null).lines, bonus: null })
  expect(/^Weekly Fable limit at 92%\./.test(warningOf(fable(92), T))).toBe(true)
  expect(toldFrom({ model_week: 5, five_hour: 'x' })).toEqual({ model_week: 5 })
})

test('it stands above in place of the status bar\'s own, and goes with its file', async ($, on) => {
  let kept = usageFile(Date.now(), [weekly(81, 'Opus', Date.now() + 80 * HOUR)])
  const { ui, clock, line, left } = await below($, on, `${MODEL}  ${FIVE}  ${OPUS}\n${PLACE}`, { usage: () => kept })
  const names = async (): Promise<string[]> => {
    await (ui as never as Ui).advance(1200)
    return ((await ui.findAll({ type: 'Text', in: 'bars' })) as unknown as { text: string }[]).map(one => one.text.trim()).filter(one => /^(ctx|5h|wk|opus)$/.test(one))
  }
  expect([await left(), await wordsAbove(ui), await names()]).toEqual(['', ['◆ Opus', 'C:\\my\\project on ↱ main'], ['5h', 'wk', 'opus']])
  kept = ''
  await clock.advance(61_000)
  await left()
  // The status bar's own number is worth telling again then.
  expect([await names(), (await wordsAbove(ui)).at(-1)!.includes('wk:Opus')]).toEqual([['5h', 'wk'], true])
  await line.unmount()
  await ui.unmount()
})

test('the lights go round the frame once, and then it stands still, also while Claude works', () => {
  // At 0% there is no fill on its way.
  const of = (more: Partial<Props>) => begin({ gauges: [five(0)], promo: PROMO, isFramed: true, demoFrom: 0, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false, ...more }, T)
  type Way = ReturnType<typeof of>
  const colors = (life: Way, ms: number, isStill = false): string[] => {
    const [top, , bottom] = step(life, 100, isStill, T + ms).drawn.rows!
    // Clockwise, one for each cell, without the label, which is always green.
    const cells = (row: typeof top): string[] => row!.flatMap(({ text: one, color, bold }) => [...one].map(() => (bold ? '' : color!)))
    return [...cells(top), ...cells(bottom).reverse()]
  }
  const life = of({})
  const all = Array.from({ length: 65 }, (_, i) => colors(life, i * 100))
  const dull = colors(life, 6400)
  const [ok, grey] = [DEFAULT_LOOK.theme.ok, dull.find(one => one !== '')!]
  // Dull all round at both ends, and green, but no brighter than that, where a light is.
  expect([new Set(dull).size, grey === ok, all[0]!.join()]).toEqual([2, false, dull.join()])
  // It gets to every part of it, and there is always more dull than green.
  expect(dull.every((one, i) => one === '' || all.some(now => now[i] !== grey))).toBe(true)
  expect(all.every(now => now.filter(one => one === ok).length < now.length / 2) && all.some(now => now.includes(ok))).toBe(true)
  // One light starts at the top left.
  expect([all[4]![0] === grey, all[4]![40] === grey]).toEqual([false, true])

  expect([6300, 6500].map(ms => step(life, 100, false, T + ms).isMoving)).toEqual([true, false])
  const work = of({ isWorking: true })
  step(work, 100, false, T)
  for (const ms of [6400, 9000, 60_000]) expect(colors(work, ms)).toEqual(dull)
  // The room for it went and came back: that is no news.
  life.props = { ...life.props, isFramed: false }
  step(life, 100, false, T + 20_100)
  life.props = { ...life.props, isFramed: true }
  expect([step(life, 100, false, T + 20_200).isMoving, colors(life, 22_000)]).toEqual([false, dull])
  // Another promotion is.
  life.props = { ...life.props, promo: { ...PROMO, from: T + 1 } }
  expect([step(life, 100, false, T + 30_000).isMoving, colors(life, 33_000).includes(ok)]).toEqual([true, true])
  // Asked to hold still.
  const still = of({})
  expect([step(still, 100, true, T).isMoving, colors(still, 3000, true)]).toEqual([false, dull])
})

test('the frame goes the moment the promotion ends, and the bars stay', () => {
  const life = begin({ gauges: [five(42)], promo: { ...PROMO, to: T + HOUR }, isFramed: true, demoFrom: 0, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  expect(lines(step(life, 100, false, T + HOUR - 1).drawn.rows!)[0]!.startsWith('╭─ 2x usage, <1m left ─')).toBe(true)
  const [top, middle, bottom] = lines(step(life, 100, false, T + HOUR).drawn.rows!)
  expect([top, middle!.startsWith('5h '), bottom]).toEqual(['', true, ''])
})

test('a card hangs from where its bar stands in the frame', () => {
  const life = begin({ gauges: three, promo: PROMO, isFramed: true, demoFrom: 0, isWorking: false, columns: 150, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  for (const { bar, left, end } of placed(readAll(three, T), 150, undefined, true).bars) {
    for (const x of [left, end - 1]) {
      life.pointer = { x, at: T }
      expect([cardAt(life, 150, T)!.left, cardAt(life, 150, T)!.title]).toEqual([left, wordsOf(bar, T, null).title])
    }
  }
})

test('pointing works in all three rows of the frame, and where the bars moved to', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const clock = engine(on, { promo: () => promoLine(156) })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Ui).advance(120)
  expect(/╭─ 2x usage, 6d12h left ─+╮│ 5h .*wk .*│╰─+╯/.test(await said(ui))).toBe(true)
  for (const y of [0, 1, 2]) {
    await (ui as never as Point).pointer({ type: 'move', x: 5, y })
    expect(/^5-hour/.test((await cardIn($, beside('terminal')))!.text)).toBe(true)
    await (ui as never as Point).pointer({ type: 'leave', x: 5, y })
  }
  await ui.unmount()
})

type Framed = Ui & { redraw: (props: object) => Promise<void>; unmount: () => Promise<void> }
/** How many rows it asks for, and how many it draws. */
async function highOf(ui: Framed): Promise<[number, number]> {
  const [client] = (await ui.findAll({ type: 'Client' })) as unknown as { props: { height: number } }[]
  const rows = (await ui.findAll({ type: 'Box', in: 'bars' })) as unknown as { props: { height?: number } }[]
  return [client!.props.height, rows.filter(({ props }) => props.height === 1).length]
}

test('the frame comes and goes together with its rows, also while nothing moves', async ($, on) => {
  const clock = engine(on, { promo: () => promoLine(156) })
  await $.session.start(start)
  await clock.settle()
  const ui = (await $.ui.mount(band('terminal'))) as never as Framed
  await ui.advance(120)
  await ui.advance(13_000)
  const props = (band('terminal') as unknown as { props: object }).props
  for (const [maxRows, high] of [[10, 3], [4, 1], [10, 3], [4, 1]] as const) {
    await ui.redraw({ ...props, maxRows })
    expect([maxRows, ...(await highOf(ui)), /5h/.test(await said(ui))]).toEqual([maxRows, high, high, true])
  }
  await ui.unmount()
})

for (const [why, promo, highs] of [
  // Asked for in the test, as the seconds before it count.
  ['ends', () => promoLine(0), [3, 1]],
  ['starts', () => promoLine(9, '2x', 0.01), [1, 3]],
] as const) {
  test(`a promotion that ${why} while nothing happens is seen within a minute`, async ($, on) => {
    const kept = promo()
    const clock = engine(on, { promo: () => kept })
    await $.session.start(start)
    await clock.settle()
    const ui = (await $.ui.mount(band('terminal'))) as never as Framed
    await ui.advance(120)
    const before = (await highOf(ui))[0]
    await clock.advance(61_000)
    await clock.settle()
    expect([before, (await highOf(ui))[0]]).toEqual([...highs])
    await ui.unmount()
  })
}

for (const [why, surface, promo, more, view] of [
  ['without a promotion', 'terminal', '', {}, {}],
  ['before it starts', 'terminal', promoLine(9, '2x', 1), {}, {}],
  ['where rows are short', 'terminal', promoLine(9), { maxRows: 4 }, {}],
  ['while the bars are put away', 'terminal', promoLine(9), { isCollapsed: true }, {}],
  ['in the classic layout', 'terminal', promoLine(9), {}, { isFullscreen: false }],
  ['in the desktop app', 'desktop', promoLine(9), {}, {}],
] as const) {
  test(`there is no frame ${why}`, async ($, on) => {
    const clock = engine(on, { promo: () => promo })
    await $.session.start(start)
    await clock.settle()
    const at = band(surface, more) as unknown as { viewport?: object }
    const ui = await $.ui.mount({ ...at, viewport: { ...at.viewport, ...view } } as never)
    await (ui as never as Ui).advance(120)
    expect([/[╭│╰]/.test(await said(ui)), /5h/.test(await said(ui))]).toEqual([false, true])
    await ui.unmount()
  })
}

// ---- The status bar's own words beside and under the bars ----

const EFFORT = `${E}[0;36meff:xhigh${E}[0m`
const PLACE = `${E}[0;36mC:\\my\\project${E}[0m${E}[0;35m on ↱ main${E}[0m`
const LINES = `${E}[0;32m+99${E}[0m ${E}[0;31m-2${E}[0m`
const STASH = `${E}[0;33m≡ stash:1${E}[0m`
const [TOKENS, TIME, COST, RATE] = ['263k in 555 out', '82h25m', '$98.74', '$1.20/hr'].map(one => `${E}[0;36m${one}${E}[0m`) as [string, string, string, string]
const DOING = `${E}[2m⠸ ${E}[0;33mBash${E}[0m${E}[2m git log 3s  │  [Bash 2]${E}[0m`
const ALL_SAID = `${MODEL}  ${EFFORT}  ${CTX}  ${FIVE}  ${WEEK}  ${TOKENS}  ${TIME}  ${COST}  ${RATE}\n${PLACE}  ${LINES}  ${STASH}\n${DOING}`
const plain = (runs: readonly { text: string }[]): string => runs.map(one => one.text).join('')

test('what the status bar writes keeps its colours, and nothing in it can steer the terminal', () => {
  expect(styled(`${MODEL}  ${EFFORT}`)).toEqual([{ text: '◆ Opus', color: '#ff8700' }, { text: '  ', dim: true }, { text: 'eff:xhigh', color: 'cyan' }])
  expect(styled(DOING)).toEqual([{ text: '⠸ ', dim: true }, { text: 'Bash', color: 'yellow' }, { text: ' git log 3s  │  [Bash 2]', dim: true }])
  const one = (codes: string): object => styled(`${E}[${codes}mx`)[0]!
  expect(['38;2;46;204;64', '1;31', '0;90', '38;5;9', '38;5;244', '31;39', '1;22', '48;5;31;32', '48;2;1;2;3;1', '38;5', ''].map(one)).toEqual([
    { text: 'x', color: '#2ecc40' },
    { text: 'x', color: 'red', bold: true },
    { text: 'x', color: 'gray' },
    { text: 'x', color: 'redBright' },
    { text: 'x', color: '#808080' },
    { text: 'x', dim: true },
    { text: 'x', dim: true },
    { text: 'x', color: 'green' },
    { text: 'x', bold: true },
    { text: 'x', dim: true },
    { text: 'x', dim: true },
  ])
  for (const end of ['\x07', `${E}\\`]) expect(styled(`a ${E}]8;;https://x.y/1${end}#1${E}]8;;${end} b`)).toEqual([{ text: 'a ', dim: true }, { text: '#1', dim: true, href: 'https://x.y/1' }, { text: ' b', dim: true }])
  expect(plain(styled(`a${E}]0;title\x07b${E}[2Jc${E}[?25ld\x07\x08\x9be${E}`))).toBe('abcde')
  expect([wideOf(styled(PLACE)), wideOf(styled(''))]).toEqual([23, 0])
})

test('the line of what Claude is doing is told apart from the rest', () => {
  const [first, second] = ALL_SAID.split('\n')
  expect(saidBy(ALL_SAID)).toEqual({ words: `${first}\n${second}`, busy: DOING })
  for (const line of ['→ Read a.ts  [Read 1]', '✗ Bash x', '⚒ research 3s', '▶ Bash ls', '[Bash 2 · Read 1]', '██░░ 2/5 Tests']) expect(saidBy(`${FIVE}\n${line}\n1m`)).toEqual({ words: `${FIVE}\n1m`, busy: line })
  for (const line of ['', '→', '[main]', '░', PLACE]) expect(saidBy(`${FIVE}\n${line}`)!.busy).toBe('')
  // Without a bar of ours it is somebody else's status line.
  for (const other of ['', 'Opus  ████░░ 40%  $1.20\nmain', `${MODEL}\n${PLACE}\n${DOING}`]) expect([saidBy(other), leftBelow(other, ['words', 'busy'])]).toEqual([null, other])
  expect(['words', 'busy'].map(kind => leftBelow(ALL_SAID, [...ALL_THREE, kind as 'words']))).toEqual([DOING, `${MODEL}  ${EFFORT}  ${TOKENS}  ${TIME}  ${COST}  ${RATE}\n${second}`])
  expect([leftBelow(ALL_SAID, [...ALL_THREE, 'words', 'busy']), leftBelow(ALL_SAID, [])]).toEqual(['', ALL_SAID])
  // It can share a line with others, and then it is the last there, with all that belongs to it.
  const busy = `${DOING}  │  ██░ 2/3 Tests`
  expect(saidBy(`${FIVE}\n${PLACE}  ${LINES}  ${busy}\n1m`)).toEqual({ words: `${FIVE}\n${PLACE}  ${LINES}\n1m`, busy })
  const bar = `${E}[32m██${E}[2m░ 2/3 Tests`
  expect([todoOf(`⠸ Bash x  │  [Bash 2]  │  ${bar}`), todoOf(DOING), todoOf('')]).toEqual([bar, '', ''])
})

test('every part goes to its side, whatever line the status bar has it on', () => {
  const words = [MODEL, EFFORT, '⚡ fast', PLACE, LINES, STASH, '3 dirty', '↓1 ↑2', '#12', '● Claude: major outage', '↑ 2.40.0', TOKENS, TIME, '7m', '⏱ 1h2m', COST, RATE, '2x usage (6d3h)', OPUS]
  for (const gap of ['  ', '\n']) {
    const { lead, left, right } = sorted(words.join(gap))
    expect([lead, left, right].map(some => some.map(({ kind }) => kind))).toEqual([
      ['model', 'effort', 'fast'],
      ['place', 'lines', 'repo', 'repo', 'repo', 'other', 'status', 'update'],
      ['promo', 'limit'],
    ])
  }
  expect(plain(sideBySide(sorted(`${MODEL}  ${EFFORT}`).lead))).toBe('◆ Opus  eff:xhigh')
})

test('when room gets short the folder does first, then the least needed goes', () => {
  const { left, right } = sorted(withoutBars(ALL_SAID.split('\n').slice(0, 2).join('\n'), ALL_THREE))
  const rows: string[] = []
  for (let columns = 100; columns > 0; columns -= 1) {
    const row = plain(wordsRow(left, right, columns))
    // Alone the folder is cut by whoever draws it.
    if (columns >= 17) expect([columns, [...row].length <= columns]).toEqual([columns, true])
    const words = row.replace(/ {2,}/g, '|')
    if (words !== rows.at(-1)) rows.push(words)
  }
  expect(rows).toEqual([
    'C:\\my\\project on ↱ main|+99 -2|≡ stash:1',
    'project on ↱ main|+99 -2|≡ stash:1',
    'project on ↱ main|+99 -2',
    'project on ↱ main',
  ])
  // The right side ends where the row ends.
  expect([...plain(wordsRow(left, sorted(OPUS).right, 120))].length).toBe(120)
  // With colours the branch is a run of its own, without them it is not.
  for (const on of [`${E}[35m on ↱ fix/a`, ' on ↱ fix/a']) {
    const named = (path: string): string => plain(wordsRow(sorted(`${path}${on}`).left, [], 1)).replace(' on ↱ fix/a', '')
    expect(['~', '~/a/b', '/', '/a/b/', 'C:\\', 'C:/a'].map(named)).toEqual(['~', 'b', '/', 'b', 'C:\\', 'a'])
  }
  expect(plain(wordsRow(sorted('~/a/b').left, [], 1))).toBe('b')
  // Where the status bar has it short already.
  for (const place of ['project on ↱ main', 'my project on main', `${E}[36mproject${E}[0m${E}[35m on ↱ main${E}[0m`]) expect(sorted(place).left.map(({ kind }) => kind)).toEqual(['place'])
  // A limit without a bar above is not lost: its number stays, longer than the model.
  const narrow = sorted(`${CTX}  ${WEEK}  ${OPUS}\n~/a/a-rather-long-name on ↱ main`)
  const model = sorted(MODEL).lead
  expect([140, 80, 58, 50, 35, 20].map(columns => plain(wordsRow([...model, ...narrow.left], narrow.right, columns)).replace(/ {2,}/g, '|'))).toEqual([
    '◆ Opus|~/a/a-rather-long-name on ↱ main|▲ ██│░ 82% of 400k|wk (▲3d2h) █│ 71%~|wk:Opus (3d2h) █░ 81%',
    '◆ Opus|a-rather-long-name on ↱ main|ctx 82%|wk 71%|wk:Opus 81%',
    'a-rather-long… on ↱ main|ctx 82%|wk 71%|wk:Opus 81%',
    // It goes after the folder, as nothing else tells it.
    '|ctx 82%|wk 71%|wk:Opus 81%',
    '|ctx 82%|wk 71%|wk:Opus 81%',
    '|ctx 82%|wk 71%',
  ])
})

test('the folder\'s name stands out of its path', () => {
  const styles = (line: string): object[] => wordsRow(sorted(line).left, sorted(line).right, 1000).filter(one => one.text.trim() !== '')
  expect(styles(PLACE)).toEqual([{ text: 'C:\\my\\', dim: true }, { text: 'project', color: 'cyan' }, { text: ' on ↱ main', color: 'magenta' }])
  // A folder without a path, the root, and one with the branch in the same words.
  expect(styles(`${E}[36mproject${E}[0m${E}[35m on ↱ main`)[0]).toEqual({ text: 'project', color: 'cyan' })
  expect([styles(`${E}[36m/`), styles(`${E}[36m/a/b/`)]).toEqual([[{ text: '/', color: 'cyan' }], [{ text: '/a/', dim: true }, { text: 'b/', color: 'cyan' }]])
  expect(plain(styles('~/a/b on ↱ fix/c') as { text: string }[])).toBe('~/a/b on ↱ fix/c')
  // A limit keeps its colours.
  expect((styles(OPUS) as { color?: string }[]).some(({ color }) => color !== undefined)).toBe(true)
})

test('the words are known with other icons, and with none', () => {
  const kinds = (line: string): string[] => Object.values(sorted(line)).flatMap(some => some.map(({ kind }) => kind))
  expect(['⏱ 1h2m', '1h2m', '7m', '0m'].map(one => chatIn(`◆ Opus  ${one}`).time)).toEqual(['1h2m', '1h2m', '7m', '0m'])
  expect(kinds('◆ Opus 5.6  ↱ ~/my/project on ⑂ main  ⇄ +9 -2  ⏱ 1h2m')).toEqual(['model', 'place', 'lines'])
  expect(kinds('Opus 5.6  ~/my/project on main  +9 -2  1h2m')).toEqual(['model', 'place', 'lines'])
  expect(['Haiku 5.5', 'Claude Fable 5.2', 'Mythos', '● Claude: major outage', 'Claude: major outage', 'Opuses'].map(one => kinds(one)[0])).toEqual(['model', 'model', 'model', 'status', 'status', 'other'])
})

test('letters that take two cells count as two', () => {
  expect(['abc', '日本語', 'é', 'e\u0301', '⚡', '😀', '한글', 'ｆｕ', '│█✓⚒↱', '\u200d', '⚠️', '1️⃣', '⚡️', '\ufe0f'].map(cellsIn)).toEqual([3, 6, 1, 1, 2, 2, 4, 4, 5, 0, 2, 2, 2, 0])
  expect(['日本語', '日本', 'abc', 'abcd', ''].map(one => cutTo(one, 4))).toEqual(['日…', '日本', 'abc', 'abcd', ''])
  expect([cutTo('⚠️⚠️', 3), cutTo('abc', 1), cutTo('日本', 2), wideOf([{ text: '日本' }, { text: 'a' }])]).toEqual(['⚠️…', '…', '…', 5])
  // Nothing gets too wide by them.
  const busy = started(begun(IDLE, T), { id: 'a', tool: 'Bash', input: { description: '全部のテストを実行する 😀 そして結果を見る' } }, T)
  const { left, right } = sorted(`~/仕事/プロジェクト名前 on ↱ main  2x usage (6d3h)`)
  for (let columns = 80; columns > 26; columns -= 1) {
    const all = [busyRow({ busy, helpers: [{ about: 'バグを探す', at: T }], todo: '██░ 2/3 テスト', columns, look: DEFAULT_LOOK, isPlain: false, isStill: true }, T), wordsRow(left, right, columns)]
    expect([columns, ...all.map(runs => cellsIn(plain(runs)) <= columns)]).toEqual([columns, true, true])
  }
})

test('the bars end where the row does, the frame as near to them on both sides', () => {
  for (let columns = 90; columns < 220; columns += 1) {
    const bars = readAll(three, T)
    const bare = placed(bars, columns, undefined, false)
    expect([columns, bare.bars.at(-1)!.end]).toEqual([columns, columns])
    const life = begin({ gauges: three, promo: PROMO, isFramed: true, demoFrom: 0, isWorking: false, columns, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
    const middle = lines(step(life, columns, true, T).drawn.rows!)[1]!
    expect([columns, /│ 5h.*[^ ] │$/.test(middle), [...middle].length]).toEqual([columns, true, columns])
  }
})

test('the line of an even pace is seen on the fill too', () => {
  for (const used of [5, 60, 99]) {
    const line = rowOf(scene(used, used, 120)).filter(({ text }) => text === '┃')
    expect([used, line.length >= 2, line.every(({ back }) => back === TRACK)]).toEqual([used, true, true])
  }
})

/** The rows of the band that hold the status bar's words. */
async function wordsAbove(ui: unknown): Promise<string[]> {
  const all = (await (ui as Ui).findAll({ type: 'Text' })) as unknown as { text: string; props: { wrap?: string } }[]
  return all.filter(({ props }) => props.wrap === 'truncate-end').map(one => one.text.replace(/ {2,}/g, '|'))
}

test('all the words stand above where there is room, and are in one place only', async ($, on) => {
  const { ui, line, left, word } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''))
  expect([await left(), word.now]).toEqual(['', 'me-1 usage_5h usage_7d'])
  const [lead, under, doing] = ['◆ Opus|eff:xhigh', 'C:\\my\\project on ↱ main|+99 -2|≡ stash:1', '⠸ Bash git log 3s|│|[Bash 2]']
  expect(await wordsAbove(ui)).toEqual([lead, under, doing])
  await ui.unmount()
  const later = `${MODEL}  ${EFFORT}  ${TOKENS}  ${TIME}  ${COST}  ${RATE}\n${PLACE}  ${LINES}  ${STASH}`
  for (const [props, up, stays] of [
    // The last width where both bars are ten wide beside them, and one less.
    [{ bodyColumns: 69 }, [lead, under, doing], ''],
    [{ bodyColumns: 68 }, ['◆ Opus', `${under}|eff:xhigh`, doing], ''],
    [{ bodyColumns: 57 }, ['◆ Opus|eff:xhigh|project on ↱ main|+99 -2|≡ stash:1', doing], ''],
    [{ maxRows: 3 }, [lead, under, doing], ''],
    [{ maxRows: 2 }, [lead, under], DOING],
    [{ maxRows: 1 }, [], `${later}\n${DOING}`],
    // Not even room for one bar.
    [{ bodyColumns: 13 }, [], ALL_SAID.replace(`${CTX}  `, '')],
    [{ isCollapsed: true }, [], ALL_SAID.replace(`${CTX}  `, '')],
  ] as const) {
    const other = await $.ui.mount(band('terminal', props))
    expect([props, await left(), await wordsAbove(other)]).toEqual([props, stays, [...up]])
    await other.unmount()
  }
  await line.unmount()
})

test('the promotion is told in the words row, unless the frame or a card tells it', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const text = `${MODEL}  ${FIVE}  ${WEEK}  2x usage (6d12h)\n${PLACE}`
  const { ui, line, left } = await below($, on, text, { promo: () => promoLine(156), view: { maxRows: 4 } })
  const hasBadge = async (one: unknown): Promise<boolean> => (await wordsAbove(one)).some(row => row.includes('2x usage (6d12h)'))
  const told = async (one: unknown): Promise<unknown[]> => [await left(), await hasBadge(one)]
  // Too low for the frame, and nobody knows of a card yet.
  expect(await told(ui)).toEqual(['', true])
  for (const [rows, badge] of [[8, false], [6, true], [8, false]] as const) {
    const cell = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: rows }))) as never as Mounted
    expect([rows, ...(await told(ui))]).toEqual([rows, '', badge])
    await cell.unmount()
  }
  const low = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: 2 }))) as never as Mounted
  expect(await told(ui)).toEqual(['', true])
  await ui.unmount()
  // The frame says it by itself, and stands only where the words have their row too.
  for (const [maxRows, isFramed] of [[3, false], [4, false], [5, true], [10, true]] as const) {
    const other = await $.ui.mount(band('terminal', { maxRows }))
    expect([maxRows, ...(await told(other))]).toEqual([maxRows, '', !isFramed])
    await other.unmount()
  }
  await low.unmount()
  await line.unmount()
})

// ---- What Claude is doing ----

const S = 1000
const call = (id: string, name: string, input: object = {}): object => ({ type: 'tool_use', id, name, input })
const answer = (id: string, isError = false): object => ({ type: 'tool_result', tool_use_id: id, content: 'x', ...(isError && { is_error: true }) })
/** A row of what Claude is doing, `at` so many seconds after T. */
const row = (busy: Busy, at: number, columns = 120, more: { helpers?: Helper[]; todo?: string; isPlain?: boolean; isStill?: boolean } = {}): string => plain(busyRow({ busy, helpers: [], todo: '', columns, look: DEFAULT_LOOK, isPlain: false, isStill: false, ...more }, T + at * S)).replace(/ {2,}/g, '|')

test('what a call is about is said in few words, and nothing in them can steer the terminal', () => {
  for (const [input, says] of [
    [{ description: 'Run the tests', command: 'npm test' }, 'Run the tests'],
    [{ file_path: 'C:\\my\\project\\a.ts', old_string: 'x' }, 'a.ts'],
    [{ notebook_path: '/a/b.ipynb' }, 'b.ipynb'],
    [{ pattern: 'foo.*bar', path: '/src' }, 'foo.*bar'],
    [{ url: 'https://docs.x.y/a/b?token=1' }, 'docs.x.y'],
    [{ query: 'cats' }, 'cats'],
    [{ skill: 'dataviz' }, 'dataviz'],
    [{ command: 'git log\n  --oneline' }, 'git log --oneline'],
    [{ description: '  ', command: 'ls' }, 'ls'],
    [{ description: `a${E}[2J\x07b\u202ec` }, 'a [2J b c'],
    [{ command: 5 }, ''],
    [{}, ''],
    [null, ''],
    ['text', ''],
  ] as const) expect([input, aboutOf(input)]).toEqual([input, says])
  expect(aboutOf({ command: 'x'.repeat(500) }).length).toBe(80)
})

test('it says what runs in plain words, and what came of it when Claude is done', () => {
  const says = (tool: string, input: object): string => row(started(IDLE, { id: 'a', tool, input }, T), 0).slice(2).split('|')[0]!
  expect([
    says('Bash', { description: 'Run the tests', command: 'npm test' }),
    says('Bash', { command: 'npm test' }),
    says('Read', { file_path: '/a/b.ts' }),
    says('Edit', { file_path: 'C:\\a\\b.ts' }),
    says('Grep', { pattern: 'cat' }),
    says('WebFetch', { url: 'https://a.b/c' }),
    says('mcp__docs__find_page', { query: 'cats' }),
    says('Oddity', {}),
  ]).toEqual(['Run the tests', 'Running npm test', 'Reading b.ts', 'Editing b.ts', 'Searching for cat', 'Reading a.b', 'Using find page cats', 'Using Oddity'])

  let busy = begun(IDLE, T)
  expect([0, 1, 2, 61].map(at => row(busy, at).slice(2))).toEqual(['Thinking', 'Thinking', 'Thinking 2s', 'Thinking 1m1s'])
  busy = started(busy, { id: 'a', tool: 'Bash', input: { description: 'Run the tests' } }, T + 60 * S)
  expect([61, 62, 121].map(at => row(busy, at).slice(2))).toEqual(['Run the tests|▂', 'Run the tests 2s|▂', 'Run the tests 1m1s|▆'])
  // The wheel turns once a second, or not at all.
  expect([row(busy, 0)[0] !== row(busy, 1)[0], row(busy, 0, 120, { isStill: true })[0] === row(busy, 1, 120, { isStill: true })[0]]).toEqual([true, true])
  busy = started(busy, { id: 'b', tool: 'Read', input: { file_path: '/a.ts' } }, T + 62 * S)
  expect(row(busy, 65).slice(2)).toBe('Reading a.ts 3s and 1 more|▃▃')
  busy = ended(busy, 'b', false, T + 65 * S)
  busy = ended(busy, 'a', true, T + 70 * S)
  expect(row(busy, 74).slice(2)).toBe('Thinking 4s|▃✗|Read 1 · Bash 1')

  // Claude Code asks for the permission after the call was heard.
  busy = started(busy, { id: 'c', tool: 'Edit', input: { file_path: '/a.ts' } }, T + 80 * S)
  expect(row(paused(busy, 'permission prompt', T + 80 * S), 90)).toBe('? Waiting for your OK: Editing a.ts 10s|▃✗▄|Read 1 · Bash 1')
  expect(row(paused(busy, 'input needed', T + 80 * S), 90).split('|')[0]).toBe('? Waiting for you: Editing a.ts 10s')
  // The next call is no answer to it, nor is the end of a turn, as an agent may ask. Which of several calls it is about is not known.
  const asked = paused(busy, 'permission prompt', T + 80 * S)
  const two = started(asked, { id: 'q', tool: 'Read', input: { file_path: '/q.ts' } }, T + 81 * S)
  expect([row(two, 90).split('|')[0], row(stopped(two, T + 82 * S), 90).split('|')[0]]).toEqual(['? Waiting for your OK 10s', '? Waiting for your OK 10s'])
  expect(row(paused(busy, 'worker request', T + 80 * S), 90).split('|')[0]).toBe('? Waiting for your OK 10s')
  // It is the same turn after that, and the same file counts once.
  busy = begun(paused(busy, 'permission prompt', T + 80 * S), T + 90 * S)
  busy = ended(busy, 'c', false, T + 91 * S)
  busy = ended(started(busy, { id: 'd', tool: 'Write', input: { file_path: '/a.ts' } }, T + 91 * S), 'd', false, T + 92 * S)
  busy = ended(started(busy, { id: 'e', tool: 'Write', input: { file_path: '/b.ts' } }, T + 92 * S), 'e', true, T + 92 * S)
  busy = stopped(busy, T + 100 * S)
  expect(row(busy, 9999)).toBe('✓ 5 steps in 1m40s · 1 file changed · 2 failed|▃✗▄▂✗|Write 2 · Read 1 · Bash 1')
  expect(stopped(busy, T + 200 * S)).toEqual(busy)
  // A question that needs no tool leaves the marks of the work before it.
  expect([false, true].map(isCut => row(stopped(begun(busy, T + 300 * S), T + 310 * S, isCut), 320))).toEqual(['✓ Answered in 10s|▃✗▄▂✗|Write 2 · Read 1 · Bash 1', '■ Stopped after 10s|▃✗▄▂✗|Write 2 · Read 1 · Bash 1'])

  // An end without a beginning says nothing, the same call twice is one, and a call that Esc ended is none any more.
  expect(ended(busy, 'z', false, T)).toBe(busy)
  const twice = started(started(IDLE, { id: 'a', tool: 'Bash', input: {} }, T), { id: 'a', tool: 'Bash', input: {} }, T)
  expect([twice.now.length, stopped(twice, T).now.length]).toEqual([1, 0])
  // Esc counts also when the end was heard before it, and an end that says nothing new changes nothing.
  const over = stopped(twice, T + 5 * S)
  expect([stopped(over, T + 9 * S) === over, row(stopped(over, T + 9 * S, true), 20), row(stopped(stopped(over, T, true), T), 20)]).toEqual([true, '■ Stopped after 5s', '■ Stopped after 5s'])
  expect([0, 59_999, 60_000, 3_599_000, 3_600_000].map(lasted)).toEqual(['0s', '59s', '1m0s', '59m59s', '1h0m'])
})

test('a mark is as high as its step took long, coloured by what it was, and grey once the next turn runs', () => {
  let busy = begun(IDLE, T)
  const did = (tool: string, secs: number, isError = false): void => {
    busy = ended(started(busy, { id: 'x', tool, input: {} }, T), 'x', isError, T + secs * S)
  }
  for (const [i, tool] of ['Read', 'Edit', 'Bash', 'Skill', 'Read', 'Read', 'Read', 'Read'].entries()) did(tool, [0, 1, 3, 8, 20, 60, 180, 600][i]!)
  did('Bash', 1, true)
  const marks = (is: Busy, isPlain = false) => busyRow({ busy: is, helpers: [], todo: '', columns: 120, look: DEFAULT_LOOK, isPlain, isStill: true }, T).filter(({ text }) => /[▁-█✗]/.test(text))
  const { ok, med, high, pace } = DEFAULT_LOOK.theme
  expect(marks(busy)).toEqual([{ text: '▁', color: 'cyan' }, { text: '▂', color: ok }, { text: '▃', color: med }, { text: '▄', color: pace }, { text: '▅▆▇█', color: 'cyan' }, { text: '✗', color: high, bold: true }])
  expect(marks(begun(stopped(busy, T), T + S))).toEqual([{ text: '▁▂▃▄▅▆▇█✗', dim: true }])
  expect(plain(marks(busy, true)).trim()).toBe('▁▂▃▄▅▆▇█✗')
  // What is kept of a long chat has an end.
  for (let i = 0; i < 500; i += 1) busy = ended(started(busy, { id: `${i}`, tool: 'Edit', input: { file_path: `/${i}` } }, T), `${i}`, false, T)
  expect([busy.steps.length, busy.turn!.steps, busy.turn!.files.length, JSON.stringify(busy).length < 12_000]).toEqual([30, 509, 200, true])
})

test('the status bar\'s own counts go on from where they were', () => {
  expect(countsIn(DOING)).toEqual({ Bash: 2 })
  expect(countsIn('✗ Bash  │  [Bash 22 · PowerShell 3 · Some Tool 1]  │  ██░ 2/3 x')).toEqual({ Bash: 22, PowerShell: 3, 'Some Tool': 1 })
  expect([countsIn(''), countsIn('⠸ Read [1]')]).toEqual([{}, {}])
})

test('agents and the list of tasks stand beside it', () => {
  const helper = (about: string, at: number): Helper => ({ about, at: T + at * S })
  const agent = started(IDLE, { id: 'a', tool: 'Agent', input: { description: 'Look for bugs' } }, T)
  // An agent is told once, though its call runs as well.
  expect(row(agent, 5, 120, { helpers: [helper('Look for bugs', 0)] })).toBe('⚒ Look for bugs 5s')
  const both = started(agent, { id: 'b', tool: 'Read', input: { file_path: 'a.ts' } }, T + 4 * S)
  expect(row(both, 5, 120, { helpers: [helper('x', 0), helper('y', 3)], todo: `${E}[32m██${E}[2m░ 2/3 Tests` }).slice(2)).toBe('Reading a.ts|⚒ 2 agents 5s|██░ 2/3 Tests|▂')
  expect(row(IDLE, 0)).toBe('')
})

test('the row is never too wide, and its right part stands still while the words change', () => {
  const helpers: Helper[] = [{ about: 'Look for bugs in the parser', at: T }]
  const todo = '██░ 2/3 Write the tests'
  let busy: Busy = { ...begun(IDLE, T), counts: { Bash: 22, Edit: 9, Read: 4, Grep: 2, Glob: 1 } }
  for (let i = 0; i < 40; i += 1) busy = ended(started(busy, { id: 'x', tool: 'Bash', input: {} }, T), 'x', false, T + i * S)
  const long = started(busy, { id: 'a', tool: 'Bash', input: { description: 'Run all the tests of the project and then some more' } }, T)
  const brief = started(busy, { id: 'a', tool: 'Read', input: { file_path: 'a' } }, T)
  const right = (runs: readonly { text: string }[]): string => /[▁-█]{2,}(?! 2\/3)[^▁-█]*$/.exec(plain(runs))?.[0] ?? ''
  for (let columns = 200; columns > 0; columns -= 1) {
    for (const isPlain of [false, true]) {
      const [one, other] = [long, brief].map(is => busyRow({ busy: is, helpers, todo, columns, look: DEFAULT_LOOK, isPlain, isStill: true }, T + 40 * S))
      expect([columns, wideOf(one!) <= columns, wideOf(other!) <= columns]).toEqual([columns, true, true])
      if (columns >= 30) expect([columns, right(one!)]).toEqual([columns, right(other!)])
      if (isPlain) expect(one!.some(({ color }) => color !== undefined)).toBe(false)
    }
  }
  const marks = (n: number): string => '▄'.repeat(Math.max(0, n - 21)) + '▅'.repeat(Math.min(n, 21))
  expect([200, 110, 80, 60, 40].map(columns => row(long, 40, columns, { helpers, todo, isStill: true }))).toEqual([
    `⠋ Run all the tests of the project and then some more 40s|⚒ Look for bugs in the parser 40s|██░ 2/3 Write the tests|${marks(30)}|Bash 62 · Edit 9 · Read 4 · Grep 2`,
    `⠋ Run all the tests of… 40s|⚒ Look for bugs in the… 40s|${marks(30)}|Bash 62 · Edit 9`,
    `⠋ Run all the tests of the projec… 40s|${marks(20)}|Bash 62 · Edit 9`,
    `⠋ Run all the tests of… 40s|${marks(20)}|Bash 62`,
    `⠋ Run all the tests … 40s|${marks(12)}`,
  ])
})

test('the card of a mark tells which step it was', () => {
  let busy = ended(started(begun(IDLE, T), { id: 'a', tool: 'Bash', input: { description: 'Fix the panel and run all of the tests again please' } }, T), 'a', true, T + 22 * S)
  busy = started(busy, { id: 'b', tool: 'Read', input: { file_path: '/a.ts' } }, T + 30 * S)
  const at = (x: number, now = 40): unknown => markCard({ busy, helpers: [], todo: '', columns: 100, look: DEFAULT_LOOK, isPlain: false, isStill: false }, x, T + now * S)
  const whole = plain(busyRow({ busy, helpers: [], todo: '', columns: 100, look: DEFAULT_LOOK, isPlain: false, isStill: false }, T + 40 * S))
  let x = whole.indexOf('✗')
  expect(at(x)).toEqual({ title: 'Bash', percent: '22s', isHigh: true, lines: [{ text: 'Fix the panel and run all of the', isAlarm: false }, { text: 'tests again please', isAlarm: false }, { text: '▲ Failed 18s ago', isAlarm: true }], bonus: null, left: x, columns: 100 })
  expect(at(x + 1)).toEqual({ title: 'Read', percent: '10s', isHigh: false, lines: [{ text: 'a.ts', isAlarm: false }, { text: 'Still running', isAlarm: false }], bonus: null, left: x + 1, columns: 100 })
  expect([at(x - 1), at(x + 2), at(0)]).toEqual([null, null, null])
  busy = ended(busy, 'b', false, T + 30 * S)
  // The counts got longer.
  x -= ' · Read 1'.length
  expect([(at(x + 1, 31) as { lines: unknown[] }).lines.at(-1), (at(x + 1, 400) as { lines: unknown[] }).lines.at(-1), (at(x + 1) as { percent: string }).percent]).toEqual([{ text: 'Done just now', isAlarm: false }, { text: 'Done 6m ago', isAlarm: false }, '<1s'])
})

const append = ($: Engine, door: 'response' | 'tool-result', content: object[], agentId?: string): Promise<unknown> => $.session.append({ door, message: { role: door === 'response' ? 'assistant' : 'user', content }, ...(agentId !== undefined && { agentId }) } as never)

test('the tools are heard as they run, and until then the status bar\'s own line stands there', async ($, on) => {
  let agents: object[] = []
  let now = 'busy'
  on('session.info', () => ({ value: { state: { status: now } } }) as never)
  on('agent.list', () => ({ value: agents }) as never)
  on('agent.spawn', () => ({ model: 'x' }) as never)
  on('agent.report', (_, e) => ({ text: (e as { text: string }).text }) as never)
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  const { ui, clock, line, left } = await below($, on, `${MODEL}  ${FIVE}\n${DOING}`)
  /** The line of what Claude is doing, wherever it comes from. */
  const doing = async (): Promise<string> => {
    await clock.advance(5)
    await clock.settle()
    const live = await ui.findAll({ type: 'Text', in: 'activity' }).catch(() => [])
    return live.length > 0 ? live.map(one => one.text).join('').replace(/ {2,}/g, '|') : ((await wordsAbove(ui)).at(-1) ?? '')
  }
  expect([await left(), await doing()]).toEqual(['', '⠸ Bash git log 3s|│|[Bash 2]'])
  // Words alone, what an agent does by itself, and the end of a call that nobody heard of, change nothing.
  await append($, 'tool-result', [answer('before')])
  await append($, 'response', [{ type: 'text', text: 'hi' }])
  await append($, 'response', [call('x', 'Grep', { pattern: 'y' })], 'agent-1')
  expect(await doing()).toBe('⠸ Bash git log 3s|│|[Bash 2]')

  await append($, 'response', [{ type: 'text', text: 'hi' }, call('a', 'Bash', { description: 'Run the tests' }), call('b', 'Read', { file_path: '/a.ts' })])
  expect((await doing()).slice(2)).toBe('Reading a.ts and 1 more|▁▁|Bash 2')
  expect(await left()).toBe('')
  await append($, 'tool-result', [answer('b')])
  expect((await doing()).slice(2)).toBe('Run the tests|▁▁|Bash 2 · Read 1')
  await append($, 'tool-result', [answer('a', true)])
  expect((await doing()).slice(2)).toBe('Thinking|▁✗|Bash 3 · Read 1')
  // It waits for the person, and goes on.
  await append($, 'response', [call('w', 'Bash', { command: 'rm x' })])
  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' } as never)
  expect(await doing()).toBe('? Waiting for your OK: Running rm x|▁✗▁|Bash 3 · Read 1')
  // A dialog that the person opened meanwhile is none.
  await $.session.state({ status: 'waiting', waitingFor: 'dialog open' } as never)
  expect((await doing()).slice(2)).toBe('Running rm x|▁✗▁|Bash 3 · Read 1')
  await state($, 'busy')
  await append($, 'tool-result', [answer('w')])
  expect((await doing()).slice(2)).toBe('Thinking|▁✗▁|Bash 4 · Read 1')

  // An agent shows from its call to its end.
  agents = [{ status: 'running', kind: 'local_agent', description: `Look\n  for${E}[2J bugs`.replace(`${E}[2J`, '\u202e'), type: 'reviewer', startTime: Date.now() }, { status: 'running', kind: 'local_bash', description: 'a server', type: '', startTime: 1 }, { status: 'completed', kind: 'local_agent', description: 'old', type: '', startTime: 1 }, { status: 'running', kind: 'local_agent', parentId: 'z', description: 'one of its own', type: '', startTime: 1 }]
  await append($, 'response', [call('c', 'Agent', { description: 'Look for bugs' })])
  await $.agent.spawn({ description: 'Look for bugs', prompt: 'x', subagentType: 'reviewer' } as never)
  expect(await doing()).toBe('⚒ Look for bugs|▁✗▁|Bash 4 · Read 1')
  // In the background it works on after its call was answered.
  await append($, 'tool-result', [answer('c')])
  expect(await doing()).toBe('⚒ Look for bugs|▁✗▁▁|Bash 4 · Read 1')
  const [gone, one] = [[] as object[], agents]
  await $.agent.report({ agentId: 'q', text: 'none' } as never)
  agents = gone
  await clock.advance(400)
  expect((await doing()).slice(2)).toBe('Thinking|▁✗▁▁|Bash 4 · Read 1')

  // One whose end nobody tells goes too, a little later.
  agents = one
  await $.agent.spawn({ description: 'Look for bugs', prompt: 'x', subagentType: 'reviewer' } as never)
  expect((await doing()).startsWith('⚒ Look for bugs|')).toBe(true)
  agents = gone
  await clock.advance(5000)
  expect((await doing()).includes('Look for bugs')).toBe(false)

  // Each mark has a card, which goes with the pointer.
  const whole = (await ui.findAll({ type: 'Text', in: 'activity' })).map(one => one.text).join('')
  const point = (type: string, x: number): Promise<unknown> => ui.pointer({ type, x, y: 0, in: 'activity' } as never)
  await point('enter', whole.indexOf('✗'))
  await point('move', whole.indexOf('✗'))
  await clock.settle()
  const card = await cardIn($, beside('terminal'))
  expect([card!.text.includes('Run the tests'), card!.text.includes('▲ Failed')]).toEqual([true, true])
  await point('leave', 0)
  await clock.settle()
  expect(await cardIn($, beside('terminal'))).toBe(null)

  // Stopped by Esc, there is no end to hear, and an agent may work on. So the turn says it.
  await append($, 'response', [call('d', 'Bash', { command: 'sleep 99' })])
  expect((await doing()).slice(2).startsWith('Running sleep 99|')).toBe(true)
  await $.turn.complete({ turnId: 't', reason: 'answer', text: '', agentId: 'agent-1' } as never)
  expect((await doing()).slice(2).startsWith('Running sleep 99|')).toBe(true)
  await $.turn.complete({ turnId: 't', reason: 'aborted', text: '' } as never)
  expect(/^■ Stopped after 4 steps in \d+s · 1 failed\|▁✗▁▁\|Bash 4 · Read 1$/.test(await doing())).toBe(true)
  // The next one starts before it uses anything. Without a word about its end, being idle is one.
  await $.turn.start({ turnId: 'u', text: 'hi' } as never)
  expect((await doing()).slice(2).startsWith('Thinking')).toBe(true)
  await state($, 'idle')
  expect((await doing()).startsWith('✓ Answered in ')).toBe(true)

  // To say no is no failure, and ends the turn, unless Claude goes on.
  const no = (id: string, content: unknown): object => ({ type: 'tool_result', tool_use_id: id, is_error: true, content })
  for (const [content, more, says] of [
    ["The user doesn't want to proceed with this tool use. STOP", null, '■ Stopped after'],
    [[{ type: 'text', text: "The user doesn't want to take this action right now." }], null, '■ Stopped after'],
    ["The user doesn't want to proceed with this tool use. STOP", { type: 'text', text: 'All right.' }, '✓ Answered in'],
    ['exit code 1', null, '✓ 1 step in'],
  ] as const) {
    await $.turn.start({ turnId: 'n', text: 'hi' } as never)
    await append($, 'response', [call('n', 'Edit', { file_path: '/n.ts' })])
    await append($, 'tool-result', [no('n', content)])
    if (more !== null) await append($, 'response', [more])
    await $.turn.complete({ turnId: 'n', reason: 'answer', text: '' } as never)
    const is = await doing()
    expect([says, is.startsWith(says), is.includes('failed')]).toEqual([says, true, content === 'exit code 1'])
  }

  // A reload in the middle of a turn does not hear its end.
  await append($, 'response', [call('h', 'Bash', { command: 'sleep 1' })])
  expect((await doing()).slice(2).startsWith('Running sleep 1')).toBe(true)
  for (const [status, isOver] of [['busy', false], ['idle', true]] as const) {
    now = status
    await $.session.start(start)
    expect([status, (await doing()).startsWith('✓ ')]).toEqual([status, isOver])
  }

  // All at once, and still one after the other.
  await Promise.all(['e', 'f', 'g'].flatMap(id => [append($, 'response', [call(id, 'Read', { file_path: '/a.ts' })]), append($, 'tool-result', [answer(id)])]))
  expect((await doing()).slice(2)).toBe('Thinking|▁✗▁▁✗▁▁▁|Bash 4 · Read 4')
  await ui.unmount()
  await line.unmount()
})

test('the activity shows where the status bar would have it, and nowhere else', () => {
  for (const [conf, is] of [
    ['', true],
    ['show_activity=false', false],
    ['show_activity=no', false],
    ['show_activity=', false],
    ['show_activity="true" # yes', true],
    ['show_activity=false\nshow_activity="true"', true],
    ['# show_activity=false', true],
    ['layout=three-line', true],
    ['layout=stacked\nline3=""', false],
    ['layout="three-line"\r\nline2="dir branch"\r\n', true],
    ['line2="dir branch"', false],
    ['line2="dir branch activity"  # mine', true],
    ["line2='dir'\nline3='activity'", true],
    ['line2=activity', true],
    ['layout=three-line\nline2="dir activity"\nline3=', true],
    ['line2="my_activity"', false],
  ] as const) expect([conf, wantsActivity(conf)]).toEqual([conf, is])
})

for (const conf of ['show_activity=false\n', 'layout=three-line\nline3=""\n']) test(`with the activity switched off by ${conf.split('\n').at(-2)} there is no such row, whatever is heard`, async ($, on) => {
  const { ui, clock, line, left } = await below($, on, `${MODEL}  ${FIVE}\n${PLACE}`, { conf })
  await append($, 'response', [call('a', 'Bash', { command: 'ls' })])
  await clock.advance(5)
  expect([await left(), await wordsAbove(ui)]).toEqual(['', ['◆ Opus', 'C:\\my\\project on ↱ main']])
  expect(JSON.stringify(await ui.findAll({ type: 'Text' })).includes('ls')).toBe(false)
  await ui.unmount()
  await line.unmount()
})

test('every limit is in one place at any width, as a bar or in words, also with the frame and the model beside it', async ($, on) => {
  const { ui, line, left } = await below($, on, `${MODEL}  ${EFFORT}  ${FIVE}  ${WEEK}\n~/x on ↱ main`, { promo: () => promoLine(156) })
  await left()
  await ui.unmount()
  const seen = new Set<string>()
  for (let bodyColumns = 24; bodyColumns < 100; bodyColumns += bodyColumns < 80 ? 1 : 5) {
    const other = await $.ui.mount(band('terminal', { bodyColumns }))
    await left()
    // The room that the row really has: a test draws it as wide as the window.
    const row = ((await (other as never as { drawn: () => Promise<unknown> }).drawn()) as { children: { children: { type: string; props: { props: Props } }[] }[] }).children[0]!
    const { props } = row.children.find(({ type }) => type === 'Client')!
    const { bars, isFramed } = placed(readAll(props.props.gauges, T), props.props.columns, undefined, props.props.isFramed)
    const words = (await wordsAbove(other)).join('|')
    expect([bodyColumns, ...(['five_hour', 'seven_day'] as const).map((kind, i) => Number(bars.some(({ bar }) => bar.kind === kind)) + Number(words.includes(['5hr', 'wk'][i]!)))]).toEqual([bodyColumns, 1, 1])
    seen.add(`${isFramed ? 'framed' : 'bare'} ${bars.length} ${bodyColumns - props.props.columns}`)
    await other.unmount()
  }
  // With the frame and without, one bar and two, and nothing, the model alone or more on their left.
  expect([...seen].sort()).toEqual(['bare 2 0', 'framed 1 0', 'framed 2 0', 'framed 2 19', 'framed 2 8'])
  await line.unmount()
})

test('new words show at once, those that are gone go, and somebody else\'s status line stays where it is', async ($, on) => {
  const { ui, line, left, draw } = await below($, on, `${MODEL}  ${FIVE}\n${PLACE}  ${LINES}`)
  let last = line
  for (const [text, stays, up] of [
    [`${MODEL}  ${FIVE}\n${PLACE}  ${STASH}`, '', ['◆ Opus', 'C:\\my\\project on ↱ main|≡ stash:1']],
    [`${FIVE}\n${PLACE}`, '', ['C:\\my\\project on ↱ main']],
    ['my own  line', 'my own  line', []],
    // Nothing is left for a row of its own.
    [`${MODEL}  ${FIVE}`, '', ['◆ Opus']],
  ] as const) {
    await last.unmount()
    last = await draw(text)
    expect([text, await left(), await wordsAbove(ui)]).toEqual([text, stays, [...up]])
  }
  await last.unmount()
  await ui.unmount()
})

for (const [why, text, over] of [['without words', FIVE, 0], ['with the model', `${MODEL}  ${FIVE}`, 8], ['with more', `${MODEL}  ${EFFORT}  ${FIVE}`, 19]] as const) {
  test(`the card hangs where its bar starts, ${why} on its left`, async ($, on) => {
    on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
    const { ui, line, left } = await below($, on, text)
    await left()
    await ui.pointer({ type: 'enter', x: 3, y: 0 })
    await ui.pointer({ type: 'move', x: 3, y: 0 })
    // A card of 40 in a window of 110.
    expect((await cardIn($, beside('terminal')))!.right).toBe(70 - over)
    await line.unmount()
    await ui.unmount()
  })
}
