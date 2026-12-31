import { expect, test } from 'claude-code/testing'
import { WORDS_WIDE, wordsOf } from '../hooks/card'
import { DEMO_CLOSE_MS } from '../hooks/demo'
import { bonusOf, promoFrom } from '../hooks/promo'
import { liftOf } from '../hooks/float'
import { advance, begin, CARD_MS, cardAt, step } from '../hooks/motion'
import { boxesOf } from '../hooks/smooth'
import { DEFAULT_LOOK } from '../hooks/theme'
import { toldFrom, warningOf } from '../hooks/warning'
import { chatIn } from '../hooks/words'
import type { Gauge, Limit, Promo } from '../types'
import { ALL_SAID, E, FIVE, HOUR, PLACE, T, TIME, answer, band, below, beside, cardIn, engine, five, linesOf, measure, pane, paned, promoLine, props, room, run, said, scene, start, state, text, warned, windows, wordsIn } from './lab'
import type { Panel, Point, Ui } from './lab'

// ---- The card on a bar ----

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
    const life = begin({ gauges, promo: null, demoFrom: 0, isWorking: false, columns, look: DEFAULT_LOOK, isSmooth, isPlain: false, isStill: false }, T)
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
  const life = begin({ gauges: [room(60_000), five(42)], promo: null, demoFrom: 0, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  const lit = (): string[] => step(life, 100, true, T).drawn.runs.filter(({ text: one, bold }) => bold === true && /ctx|5h/.test(one)).map(one => one.text.trim())
  expect(lit()).toEqual([])
  life.pointer = { x: 1, at: T }
  expect(lit()).toEqual(['ctx'])
  life.pointer = { x: 70, at: T }
  expect(lit()).toEqual(['5h'])
})

test('a pointer that is gone without a word takes its card with it', () => {
  const life = begin({ gauges: [five(42)], promo: null, demoFrom: 0, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  life.pointer = { x: 5, at: T }
  expect(cardAt(life, 100, T + CARD_MS - 1) === null).toBe(false)
  expect(cardAt(life, 100, T + CARD_MS)).toBe(null)
  // In the demo it tells the demo's numbers.
  const demo = begin({ gauges: [], promo: null, demoFrom: T, isWorking: false, columns: 100, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, T)
  demo.pointer = { x: 1, at: T }
  expect(cardAt(demo, 100, T)!.lines[0]!.text).toBe('38k of 200k tokens used')
  // Nor is there one for a limit that is over.
  life.pointer = { x: 5, at: T + 3 * HOUR }
  expect(cardAt(life, 100, T + 3 * HOUR)).toBe(null)
})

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

type Floated = { findAll: (query: object) => Promise<{ props: { bottom?: number } }[]>; resize: (size: object) => Promise<void>; setBeneath: (shapes: never[]) => Promise<void>; unmount: () => Promise<void> }
test('a card stands clear of the lines Claude Code keeps for itself', async ($, on) => {
  const at = (y: number, rows = 1, kind = 'interface') => ({ x: 0, y, columns: 40, rows, kind }) as never
  // 18 rows for a card of 6. The chat is painted over, so it moves nothing.
  expect(liftOf(18, 6, [])).toBe(0)
  expect(liftOf(18, 6, [at(0, 18, 'conversation')])).toBe(0)
  expect(liftOf(18, 6, [at(17)])).toBe(1)
  expect(liftOf(18, 6, [at(14)])).toBe(4)
  // Two lines with too little between them.
  expect(liftOf(18, 6, [at(17), at(12)])).toBe(6)
  expect(liftOf(18, 6, [at(11)])).toBe(0)
  // Nowhere is free: where the least of it is hidden. No room to move at all: where it was.
  expect(liftOf(8, 6, [at(6, 2), at(1)])).toBe(2)
  expect(liftOf(6, 6, [at(5)])).toBe(0)

  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const clock = engine(on)
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  await (ui as never as Ui).advance(120)
  await (ui as never as Point).pointer({ type: 'move', x: 3, y: 0 })
  const cell = (await $.ui.mount(beside('terminal'))) as never as Floated
  const bottom = async (): Promise<number | undefined> => (await cell.findAll({ type: 'Box', in: 'card' })).find(one => one.props.bottom !== undefined)?.props.bottom
  // Nothing before it has a size, so it never jumps.
  await cell.resize({ columns: 0, rows: 0 })
  expect(await bottom()).toBe(undefined)
  await cell.resize({ columns: 40, rows: 18 })
  expect(await bottom()).toBe(0)
  await cell.setBeneath([at(16)])
  expect(await bottom()).toBe(2)
  await cell.setBeneath([])
  expect(await bottom()).toBe(0)
  await cell.unmount()
  await ui.unmount()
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
  const { ui, line, left, draw } = await below($, on, ALL_SAID, { conf: 'show_cost_rate=true\nshow_tokens=true\n' })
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
  expect([times, /Compacting\./.test(await wordsIn(ui)), (await ui.findAll({ type: 'Button' })).map(one => one.text)]).toEqual([1, true, ['Usage', 'Agents', 'Settings']])
  end({ messages: [{ role: 'user', text: 'summary', toolUses: [], toolResults: [] }], tokensBefore: 99_000, tokensAfter: 28_000 })
  await clock.settle()
  const words = await wordsIn(ui)
  // 28k is the chat alone, without the tools and the memory files.
  expect([/Done\./.test(words), /28k/.test(words)]).toEqual([true, false])
  await ui.unmount()
})

test('when it cannot compact it says why, and it does not ask while Claude works', async ($, on) => {
  let times = 0
  const { clock } = paned(on, { compact: () => ((times += 1), Promise.resolve({ skip: `${E}[31ma hook\tsaid no${E}[0m\u0007` })) })
  await $.session.start(start)
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  await clock.settle()
  const ui = (await $.ui.mount(pane('terminal'))) as never as Panel
  await ui.press({ key: 'compact' })
  await ui.press({ key: 'compact-yes' })
  await clock.settle()
  // In colour it was, and with a bell.
  expect(/Not compacted: a hook said no(\||$)/.test(await wordsIn(ui))).toBe(true)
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
