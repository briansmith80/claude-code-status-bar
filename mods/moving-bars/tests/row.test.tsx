import { expect, test } from 'claude-code/testing'
import { wordsOf } from '../hooks/card'
import { rowOf } from '../hooks/cells'
import { isSet } from '../hooks/conf'
import { demoAt, DEMO_MS } from '../hooks/demo'
import { clockOf, forecast, pacingTarget } from '../hooks/pacing'
import { answered as afterAnswer, joined, renewed } from '../hooks/known'
import { advance, begin, FRAME_MS, keepUp, SHINE_MS, step } from '../hooks/motion'
import type { Props } from '../hooks/motion'
import { readingOf, size } from '../hooks/reading'
import { boxesOf } from '../hooks/smooth'
import { DEFAULT_LOOK, parseConf, THEME_NAMES, THEMES, USUAL } from '../hooks/theme'
import { fitting, readAll } from '../hooks/view'
import type { Context, Gauge, Limit } from '../types'
import { CONTEXTS, VECTORS } from './vectors'
import { HOUR, T, answer, band, bar, changes, engine, five, measure, plain, props, room, row, run, said, scene, slowStore, start, state, talk, text, three, twoChats, windows } from './lab'
import type { Ui } from './lab'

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
    for (let used = 0; used <= 100; used += 0.7) for (const isPlain of [false, true]) widths.add([...text(scene(used, 100 - used, columns, { t: T + used * 91 }), isPlain)].length)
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
  const at = (t: number): string => JSON.stringify(rowOf(scene(95, 80, 100, { isStill: true, t })))
  expect(at(T)).toBe(at(T + 777))
})

test('every theme draws in the terminal and in the app', () => {
  for (const name of THEME_NAMES) {
    const look = { ...DEFAULT_LOOK, theme: THEMES[name]! }
    const s = scene(63, 97, 100, { look })
    expect(rowOf(s).every(({ color }) => color === undefined || /^#[0-9a-f]{6}$/.test(color))).toBe(true)
    expect(boxesOf(s).length).toBe(3)
  }
})

test('the app\'s boxes stay inside their track and fill it as far as was used', () => {
  for (let used = 0; used <= 100; used += 1.3) {
    for (const one of boxesOf(scene(used, 50, 120, { t: T + used * 37 }))) {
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

test('/bars off in another chat is followed here within a minute, and what is picked here stays', async ($, on) => {
  // The store is every chat's: `other` is what another chat has written there.
  let other: unknown
  let isBroken = false
  const clock = engine(on, { kept: null })
  on('store.get', (_, e) => {
    if (isBroken) throw new Error('not now')
    return { value: (e as { key?: string }).key === 'mode' ? other : undefined } as never
  })
  on('store.set', (_, e) => {
    const { key, value } = e as { key?: string; value?: unknown }
    if (key === 'mode') other = value
    return { value: { isSet: true, version: 1 } } as never
  })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const isDrawn = async (): Promise<boolean> => {
    await clock.advance(60_000)
    await clock.settle()
    return (await ui.find({ type: 'Client' })) !== undefined
  }
  expect(await isDrawn()).toBe(true)
  other = 'off'
  expect(await isDrawn()).toBe(false)
  other = 'moving'
  expect(await isDrawn()).toBe(true)
  // Picked here, it is kept for the others, and nobody picked anything else since.
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect([other, await isDrawn(), await isDrawn()]).toEqual(['off', false, false])
  await $.command.run({ command: 'bars', args: 'on' } as never)
  expect([other, await isDrawn()]).toEqual(['moving', true])
  // A store that can't be read says nothing: they stay as they are.
  isBroken = true
  expect(await isDrawn()).toBe(true)
  isBroken = false
  other = 'still'
  expect(await isDrawn()).toBe(true)
  expect(((await $.command.run({ command: 'bars', args: '' } as never)) as { text: string }).text).toContain('still')
  await ui.unmount()
})

test('a /bars word typed here while the store is being read is not undone by that older answer', async ($, on) => {
  let other: unknown
  /** While set, a read of the mode waits for it, and then answers what was there when it was asked. */
  let hold: Promise<void> | undefined
  let entered = (): void => undefined
  const held: unknown[] = []
  const clock = engine(on, { kept: null })
  on('store.get', async (_, e) => {
    if ((e as { key?: string }).key !== 'mode') return { value: undefined } as never
    const was = other
    if (hold !== undefined) {
      held.push(was)
      entered()
      await hold
    }
    return { value: was } as never
  })
  on('store.set', (_, e) => {
    const { key, value } = e as { key?: string; value?: unknown }
    if (key === 'mode') other = value
    return { value: { isSet: true, version: 1 } } as never
  })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const isThere = async (): Promise<boolean> => (await ui.find({ type: 'Client' })) !== undefined
  await clock.advance(60_000)
  await clock.settle()
  expect(await isThere()).toBe(true)
  // This chat's next look asks the store, and /bars off is typed here before the answer is back.
  let release = (): void => undefined
  hold = new Promise<void>(done => (release = done))
  const asked = new Promise<void>(done => (entered = done))
  const look = clock.advance(60_000)
  await asked
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect([other, await isThere()]).toEqual(['off', false])
  hold = undefined
  release()
  await look
  await clock.settle()
  // The answer that came back was from before the word, and the word stands.
  expect([held, await isThere()]).toEqual([['moving'], false])
  await clock.advance(60_000)
  await clock.settle()
  expect(await isThere()).toBe(false)
  await ui.unmount()
})

test('a /bars word typed here is not undone by an older answer that comes back before the word is written down', async ($, on) => {
  const { shared, ui, clock, hold, stands, later } = await slowStore($, on)
  expect(await later()).toEqual(['moving', true, 'Moving bars: on'])
  // Another chat picks still. This chat's next look asks the store, and /bars off is typed here before the answer is back.
  shared.mode = 'still'
  const read = hold('read')
  const look = clock.advance(60_000)
  await read.came
  const write = hold('write')
  const word = $.command.run({ command: 'bars', args: 'off' } as never)
  await write.came
  // The answer from before the word comes back first, and only then is the word written down.
  read.go()
  await look
  write.go()
  await word
  await clock.settle()
  expect(await stands()).toEqual(['off', false, 'Moving bars: off'])
  // The store and this chat agree from here on, so no later look would put it right.
  expect(await later()).toEqual(['off', false, 'Moving bars: off'])
  await ui.unmount()
})

test('the same /bars word typed here again is not undone by an older answer either', async ($, on) => {
  const { shared, ui, clock, hold, stands, later } = await slowStore($, on)
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect(await later()).toEqual(['off', false, 'Moving bars: off'])
  // Another chat switches them on, this chat's look asks the store, and /bars off is typed here again before the answer is back.
  shared.mode = 'moving'
  const read = hold('read')
  const look = clock.advance(60_000)
  await read.came
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect(await stands()).toEqual(['off', false, 'Moving bars: off'])
  read.go()
  await look
  await clock.settle()
  // The word is the one that stood before, and it is still newer than the answer.
  expect(await stands()).toEqual(['off', false, 'Moving bars: off'])
  expect(await later()).toEqual(['off', false, 'Moving bars: off'])
  await ui.unmount()
})

test('a look that starts before a /bars word typed here is written down does not undo it', async ($, on) => {
  const { shared, ui, clock, hold, stands, later } = await slowStore($, on)
  expect(await later()).toEqual(['moving', true, 'Moving bars: on'])
  // Another chat picks still, and /bars off is typed here before this chat has looked. The word is on its way to the store when the look comes.
  shared.mode = 'still'
  const write = hold('write')
  const word = $.command.run({ command: 'bars', args: 'off' } as never)
  await write.came
  expect(await later()).toEqual(['still', false, 'Moving bars: off'])
  write.go()
  await word
  await clock.settle()
  expect(await stands()).toEqual(['off', false, 'Moving bars: off'])
  expect(await later()).toEqual(['off', false, 'Moving bars: off'])
  await ui.unmount()
})

test('a look that starts before a /bars word typed here is written down, and is answered after that, does not undo it either', async ($, on) => {
  const { shared, ui, clock, hold, stands, later } = await slowStore($, on)
  expect(await later()).toEqual(['moving', true, 'Moving bars: on'])
  // Another chat picks off, and /bars still is typed here. The look asks the store while the word is on its way there, and is answered what stood there before it.
  shared.mode = 'off'
  const write = hold('write')
  const word = $.command.run({ command: 'bars', args: 'still' } as never)
  await write.came
  const read = hold('read')
  const look = clock.advance(60_000)
  await read.came
  write.go()
  await word
  read.go()
  await look
  await clock.settle()
  expect(await stands()).toEqual(['still', true, 'Moving bars: still'])
  expect(await later()).toEqual(['still', true, 'Moving bars: still'])
  await ui.unmount()
})

test('/bars on in another chat is followed here too, also right after /bars off here', async ($, on) => {
  const { shared, ui, isThere, isDrawn } = await twoChats($, on)
  expect(await isDrawn()).toBe(true)
  await $.command.run({ command: 'bars', args: 'off' } as never)
  expect([shared.mode, await isThere()]).toEqual(['off', false])
  // The other chat switches them on before this one has looked again: the last pick counts here as well.
  shared.mode = 'moving'
  expect(await isDrawn()).toBe(true)
  await ui.unmount()
})

test('what another chat picked and could not be taken over here at once is taken over at the next look', async ($, on) => {
  const { shared, ui, isDrawn } = await twoChats($, on)
  expect(await isDrawn()).toBe(true)
  shared.isRefused = true
  shared.mode = 'off'
  expect(await isDrawn()).toBe(true)
  shared.isRefused = false
  expect(await isDrawn()).toBe(false)
  await ui.unmount()
})

test('/bars alone says how the bars are, in the words that switch them', async ($, on) => {
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const says = async (args: string): Promise<string | undefined> => ((await $.command.run({ command: 'bars', args } as never)) as { text?: string }).text
  const how = ' Type /bars on, still, off, under, above, split, panel, agents, settings or demo.'
  expect(await says('')).toBe(`Moving bars: on.${how}`)
  await says('still')
  expect(await says('')).toBe(`Moving bars: still.${how}`)
  await says('off')
  expect(await says('where')).toBe(`Moving bars: off.${how}`)
  // A name every object has is a word like any other it does not know.
  expect(await says('constructor')).toBe(`Moving bars: off.${how}`)
  expect(await says('__proto__')).toBe(`Moving bars: off.${how}`)
})

for (const [title, held, stands] of [
  ['the first load writes the mode down, so the status bar finds the add-on in use from the first chat on', undefined, 'moving'],
  // Another chat picked it after this one had looked.
  ['the first load writes nothing over a mode that somebody picked', 'off', 'off'],
] as const) {
  test(title, async ($, on) => {
    // The store as Claude Code keeps it: a write that asks for version 0 lands only while nothing stands there.
    const store = new Map<string, unknown>()
    const asked: unknown[] = []
    let reads = 0
    const clock = engine(on, { kept: null })
    on('store.get', (_, e) => {
      const { key } = e as unknown as { key: string }
      if (key === 'mode' && (reads += 1) === 1 && held !== undefined) {
        store.set(key, held)
        return { value: undefined } as never
      }
      return { value: store.get(key) } as never
    })
    on('store.set', (_, e) => {
      const { key, value, ifVersion } = e as unknown as { key: string; value: unknown; ifVersion?: number }
      if (key === 'mode') asked.push(ifVersion)
      const isSet = ifVersion === undefined || (ifVersion === 0 && !store.has(key))
      if (isSet) store.set(key, value)
      return { value: { isSet, version: 1 } } as never
    })
    await $.session.start(start)
    await clock.settle()
    expect([store.get('mode'), asked]).toEqual([stands, [0]])
  })
}

test('a limit whose window is over is dropped without anyone asking', async ($, on) => {
  const clock = engine(on, { weekHours: 2.25 })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const kinds = async (): Promise<string[] | undefined> => ((await ui.find({ type: 'Client' })) as { props: { props: { gauges: Gauge[] } } } | undefined)?.props.props.gauges.map(({ kind }) => kind)
  expect(await kinds()).toEqual(['five_hour', 'seven_day'])
  await clock.advance(2 * HOUR + 2000)
  expect(await kinds()).toEqual(['seven_day'])
  await clock.advance(HOUR / 4)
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
  // Two on one line, as bash reads them, and one behind a `#`.
  expect(parseConf('colour_theme="nord"; bar_gradient=false # bars_shine=false')).toMatchObject({ theme: THEMES.nord, gradient: 'false', hasShine: true })
})

test('the bars follow the status bar\'s settings for the time, the forecast and the context warning', async ($, on) => {
  const says = (conf: string): object => parseConf(conf).says
  expect(says('# usage_label=clock\nusage_forecast="true"\ncontext_warn_threshold=auto')).toEqual(USUAL)
  expect(says("usage_label='clock' # as I like it\r\nusage_forecast=false\r\ncontext_warn_threshold=60\r\n")).toEqual({ isClock: true, hasForecast: false, warnAt: 60 })
  // As in bash: the last one counts, nothing at all is the usual, and what is no number is never reached.
  expect(says('context_warn_threshold=60\ncontext_warn_threshold=""\nusage_forecast=')).toEqual(USUAL)
  expect(readingOf(room(199_000), T, parseConf('context_warn_threshold=never').says).isHigh).toBe(false)

  const clock = { ...USUAL, isClock: true }
  const at = (day: number, hour: number, minute: number): number => Math.floor(new Date(2026, 11, day, hour, minute).getTime() / 1000)
  expect([clockOf(at(30, 14, 29), 18_000), clockOf(at(30, 14, 30), 18_000), clockOf(at(30, 23, 45), 18_000), clockOf(at(30, 12, 0), 18_000), clockOf(at(25, 3, 10), 604_800)]).toEqual(['2pm', '3pm', '12am', '12pm', 'fri,3am'])
  expect(/^\d+(am|pm)$/.test(readingOf(five(42), T, clock).note)).toBe(true)
  // What runs out is still told, unless that is off too.
  expect(readingOf(five(80), T, clock).note).toBe('▲ 45m')
  const calm = readingOf(five(80), T, { ...USUAL, hasForecast: false })
  expect([calm.note, calm.isOver]).toEqual(['2h0m', false])
  const early = { ...USUAL, warnAt: 40 }
  expect([[78_000, 80_000].map(tokens => readingOf(room(tokens), T, early).isHigh), readingOf(room(null), T, early).isHigh]).toEqual([[false, true], false])
  expect(wordsOf(room(80_000), T, null, early).lines.at(-1)!.isAlarm).toBe(true)

  // And on the screen, from the file.
  const lab = engine(on, { conf: 'usage_forecast=false\nusage_label=clock\n', five: 80 })
  await $.session.start(start)
  await lab.settle()
  const row = await $.ui.mount(band('terminal'))
  await (row as never as Ui).advance(1200)
  expect(/80% \d+(am|pm)/.test(await said(row))).toBe(true)
  await row.unmount()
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

test('a shine runs along a bar once when it moved, on that bar only, and not just because Claude works', () => {
  const both = (tokens: number, used: number): Props => ({ ...props(used, { isWorking: true }), gauges: [room(tokens), five(used)] })
  const life = begin(both(40_000, 30), T)
  // They come in without one, or all would shine together.
  const first = run(life, 5000, T)
  expect([first.isMoving, run(life, 20_000, first.now).changes]).toEqual([false, 1])
  /** Which bars shine at some time in the next seconds, how often one starts, and whether it is over then. */
  let now = first.now + 20_000
  const shining = (): [string, number, boolean] => {
    const seen = new Set<string>()
    let [starts, was, isMoving] = [0, false, false]
    for (const end = now + 3000; now < end; now += 40) {
      isMoving = step(life, 100, false, now).isMoving
      const lit = [...life.kept].filter(([, one]) => now - one.shinesFrom < SHINE_MS).map(([kind]) => kind)
      for (const kind of lit) seen.add(kind)
      if (lit.length > 0 && !was) starts += 1
      was = lit.length > 0
    }
    return [[...seen].join(), starts, isMoving]
  }
  life.props = both(46_000, 30)
  expect(shining()).toEqual(['context', 1, false])
  life.props = both(46_000, 31)
  expect(shining()).toEqual(['five_hour', 1, false])
  // Too little to see adds up until it can be seen.
  life.props = both(46_600, 31)
  expect(shining()).toEqual(['', 0, false])
  life.props = both(47_200, 31)
  expect(shining()).toEqual(['context', 1, false])
  // What moved while nobody looked is no news once somebody does.
  life.props = both(60_000, 40)
  step(life, 100, true, now)
  expect(shining()).toEqual(['', 0, false])
  // Switched off, the fill still goes there.
  life.props = { ...both(80_000, 40), look: parseConf('bars_shine=false') }
  expect([shining(), life.kept.get('context')?.shown]).toEqual([['', 0, false], 40])
})

test('the shine is seen on the fill, and only there', () => {
  const at = (shine: number | null): string => {
    const is = scene(60, 40, 100)
    return JSON.stringify(rowOf({ ...is, bars: is.bars.map((one, i) => ({ ...one, beat: 0, shine: i === 1 ? shine : null })) }))
  }
  expect([at(0.5) === at(null), at(0.5) === at(0.7), at(0) === at(null), at(1) === at(null)]).toEqual([false, false, true, true])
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

test('a limit that the other account does not have goes once two answers leave it out, here and for the other sessions', async ($, on) => {
  const written: unknown[] = []
  const now = Date.now()
  const old: Limit[] = [{ kind: 'five_hour', used: 60, resetAt: now + 2 * HOUR, at: now - 1000 }, { kind: 'seven_day', used: 85, resetAt: now + 90 * HOUR, at: now - 1000 }]
  const clock = engine(on, { kept: null, five: 60 })
  on('store.get', (_, e) => ({ value: (e as { key?: string }).key === 'limits' ? (written.at(-1) ?? old) : undefined }) as never)
  on('store.set', (_, e) => {
    if ((e as { key?: string }).key === 'limits') written.push((e as { value?: unknown }).value)
    return { value: { isSet: true, version: 1 } } as never
  })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await measure($, windows(now, 60, 85))
  await (ui as never as Ui).advance(1100)
  expect(/5h .* 60%.*wk .* 85%/.test(await said(ui))).toBe(true)
  // The account that answers now has a 5-hour limit and no weekly one. Left out once may be a slip, twice is not.
  const answer = async (five: number, week?: number): Promise<[boolean, boolean, unknown]> => {
    await state($, 'busy')
    await measure($, windows(now, five, week, -HOUR))
    await state($, 'idle')
    await clock.settle()
    await (ui as never as Ui).advance(1100)
    const text = await said(ui)
    return [new RegExp(`5h .* ${five}%`).test(text), /wk/.test(text), (written.at(-1) as Limit[]).map(({ kind, used }) => [kind, used])]
  }
  expect(await answer(3)).toEqual([true, true, [['five_hour', 3], ['seven_day', 85]]])
  expect(await answer(4)).toEqual([true, false, [['five_hour', 4]]])
  // It is back with the answer that names it, and one slip later it is still there.
  expect(await answer(5, 9)).toEqual([true, true, [['five_hour', 5], ['seven_day', 9]]])
  expect(await answer(6)).toEqual([true, true, [['five_hour', 6], ['seven_day', 9]]])
  expect(await answer(7, 9)).toEqual([true, true, [['five_hour', 7], ['seven_day', 9]]])
  await ui.unmount()
  // One that is named without its end is kept as it was known.
  const fresh: Limit[] = [{ kind: 'five_hour', used: 3, resetAt: now + HOUR, at: now }]
  expect(afterAnswer(old, fresh, ['five_hour', 'seven_day'], now).map(({ kind, used }) => [kind, used])).toEqual([['five_hour', 3], ['seven_day', 85]])
  expect(afterAnswer(old, fresh, ['five_hour'], now).map(({ kind }) => kind)).toEqual(['five_hour'])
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
