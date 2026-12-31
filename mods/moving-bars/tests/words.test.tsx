import { expect, test } from 'claude-code/testing'
import { wordsOf } from '../hooks/card'
import { cellsIn, cutTo, rowOf, TRACK } from '../hooks/cells'
import { isSet } from '../hooks/conf'
import { leftBelow, saidBy, todoOf, withoutBars } from '../hooks/below'
import Activity from '../hooks/activity'
import { aboutOf, begun, busyRow, ended, essenceOf, halted, EMOJIS, hushed, IDLE, isTests, lasted, markCard, paused, ran, resumed, started, stopped } from '../hooks/busy'
import { advance } from '../hooks/motion'
import type { Props } from '../hooks/motion'
import { modelLimitFrom } from '../hooks/scoped'
import { styled, wideOf } from '../hooks/styled'
import { DEFAULT_LOOK } from '../hooks/theme'
import { fitting, readAll } from '../hooks/view'
import { toldFrom, warningOf } from '../hooks/warning'
import { chatIn, sideBySide, sorted, wordsRow } from '../hooks/words'
import type { Busy, Gauge, Helper } from '../types'
import { ALL_SAID, ALL_THREE, COST, CTX, DOING, E, EFFORT, FIVE, HOUR, LINES, LOW, MODEL, OPUS, PLACE, PROMO, RATE, S, STASH, T, TIME, TOKENS, WEEK, answer, append, band, bar, below, beside, call, cardIn, engine, fable, five, measure, news, newsIn, pane, plain, promoLine, props, room, roomy, row, rowsUnder, run, said, scene, start, state, text, three, under, usageFile, warned, weekly, wordsAbove } from './lab'
import type { Mounted, Point, Ui } from './lab'

// ---- The status bar below ----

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

test('the status bar leaves out what the terminal shows above, and gets it back when that goes', async ($, on) => {
  const text = `${FIVE}  ${WEEK}  ${MODEL}`
  const { ui, line, left, leftUnder, word } = await below($, on, text, { view: LOW })
  expect([await left(), word.now]).toEqual([MODEL, 'me-1 usage_5h usage_7d'])
  await ui.unmount()
  // Put away with the [-] they are only out of sight, whatever rows the band is given then. Back, a question in their place, room for one, and no row to spare.
  expect([await leftUnder({ isCollapsed: true }), word.now]).toEqual([MODEL, 'me-1 usage_5h usage_7d'])
  expect([await leftUnder({ isCollapsed: true, maxRows: 0 }), word.now]).toEqual([MODEL, 'me-1 usage_5h usage_7d'])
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

test('a mod that is switched off or taken out gives the status bar its room back', async ($, on) => {
  on('session.end', () => ({ sessionId: 'me-1' }) as never)
  const { ui, line, left, word } = await below($, on, `${FIVE}  ${WEEK}  ${MODEL}`, { view: LOW })
  expect([await left(), word.now]).toEqual([MODEL, 'me-1 usage_5h usage_7d'])
  await $.session.end({ reason: 'unload', sessionId: 'me-1' } as never)
  expect(word.now).toBe(undefined)
  await ui.unmount()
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
  // Put away, nothing comes back. A survey brings everything back.
  expect(await leftUnder({ isCollapsed: true })).toBe(MODEL)
  expect(await leftUnder({})).toBe(MODEL)
  expect(await leftUnder({ hasSurvey: true })).toBe(text)
  await line.unmount()
})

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
  on('state.set', { plugin: 'usage-bars', key: 'raised' }, (_, e, next) => {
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
  const away = (await $.ui.mount(band('terminal', { maxRows: 0 }))) as never as Mounted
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
  expect(await leftUnder({ maxRows: 0 })).toBe('')
  await clock.advance(5000)
  isBroken = false
  await clock.advance(5000)
  expect(await left()).toBe('')
  expect(await leftUnder({ maxRows: 0 })).toBe(FIVE)
  await line.unmount()
})

// ---- The weekly limit of one model ----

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
  // Also when it warns: it needs no room for the time beside it.
  for (const used of [11, 60, 80, 95]) {
    const four = readAll([...three, fable(used)], T)
    let [fewest, most] = [Infinity, 0]
    for (let columns = 1; columns < 260; columns += 1) {
      const [without, all] = [fitting(readAll(three, T), columns), fitting(four, columns)]
      const has = all.bars.some(({ bar }) => bar.kind === 'model_week')
      const notes = (some: typeof all.bars | typeof without.bars): string => some.filter(({ bar }) => bar.kind !== 'model_week').map(({ bar, hasNote }) => `${bar.kind} ${hasNote}`).join()
      expect([columns, notes(all.bars)]).toEqual([columns, notes(without.bars)])
      expect([columns, (all.bars.at(-1)?.end ?? 0) <= columns, !has || all.width >= 10]).toEqual([columns, true, true])
      if (has) fewest = Math.min(fewest, columns)
      else most = Math.max(most, columns)
    }
    expect([used, fewest, most]).toEqual([used, 102, 101])
  }
  const row = (gauge: Gauge): string => text({ ...scene(0, 0, 40), bars: [bar(gauge)] }).trimEnd()
  expect([/^fable .* 11%$/.test(row(fable())), /^fable .* 80% ▲ \S+$/.test(row(fable(80)))]).toEqual([true, true])
  expect(wordsOf(fable(), T, PROMO)).toEqual({ title: 'Weekly Fable limit', percent: '11%', isHigh: false, lines: wordsOf({ ...fable(), kind: 'seven_day' }, T, null).lines, note: 'Also counts in your weekly limit', bonus: null })
  expect(three.map(gauge => wordsOf(gauge, T, null).note)).toEqual([null, null, null])
  expect(/^Weekly Fable limit at 92%\./.test(warningOf(fable(92), T))).toBe(true)
  expect(toldFrom({ model_week: 5, five_hour: 'x' })).toEqual({ model_week: 5 })
})

test('its card says that it is part of the week, where there is a row for that', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const clock = engine(on, { usage: () => usageFile(Date.now(), [weekly(11, 'Fable', Date.now() + 90 * HOUR)]) })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('desktop'))
  await (ui as never as Ui).advance(120)
  const at = async (x: number, floatRows: number): Promise<string> => {
    await (ui as never as Point).pointer({ type: 'move', x, y: 0 })
    return (await cardIn($, beside('desktop', { floatRows })))?.text ?? ''
  }
  // Along the row, from one bar to the next.
  let there = -1
  for (let x = 0; x < 100 && there < 0; x += 6) {
    const text = await at(x, 7)
    if (/Fable/.test(text)) there = x
    else expect(/Also counts/.test(text)).toBe(false)
  }
  const said = [await at(there, 7), await at(there, 6), await at(there, 5)]
  expect(said.map(text => [/^Weekly Fable limit\|11%\|/.test(text), /\|Also counts in your weekly limit$/.test(text)])).toEqual([[true, true], [true, false], [false, false]])
  await ui.unmount()
  const panel = await $.ui.mount(pane('terminal'))
  expect(((await panel.findAll({ type: 'Text' })) as unknown as { text: string }[]).filter(({ text }) => text === 'Also counts in your weekly limit').length).toBe(1)
  await panel.unmount()
})

test('it is told everywhere the other limits are, and never without them', async ($, on) => {
  const usage = (): string => usageFile(Date.now(), [weekly(93, 'Fable', Date.now() + 80 * HOUR)])
  const { said, clock, ui } = await warned($, on, { five: 42, usage })
  await clock.advance(61_000)
  expect(said.map(({ text }) => /^Weekly Fable limit at 93%/.test(text))).toEqual([true])
  await ui.unmount()
  const panel = await $.ui.mount(pane('terminal'))
  expect(JSON.stringify(await panel.findAll({ type: 'Text' })).includes('Weekly Fable limit')).toBe(true)
  await panel.unmount()
  const still = await $.ui.mount(band('vscode'))
  expect(JSON.stringify(await still.findAll({ type: 'Text' })).includes('fable')).toBe(true)
  await still.unmount()
})

for (const [why, hasLimits, hours] of [['without the other limits', false, 80], ['once it was reset', true, 0.01]] as const) {
  test(`${why} the limit of one model has no bar`, async ($, on) => {
    const at = Date.now()
    const kept = usageFile(at, [weekly(50, 'Fable', at + hours * HOUR)])
    const clock = engine(on, { usage: () => kept, hasLimits: () => hasLimits, room: () => ({ window: 200_000, tokens: 90_000 }) })
    await $.session.start(start)
    await clock.settle()
    const ui = await $.ui.mount(band('terminal'))
    await (ui as never as Ui).advance(120)
    if (hasLimits) expect(/fable/.test(await said(ui))).toBe(true)
    await clock.advance(61_000)
    await clock.settle()
    await (ui as never as Ui).advance(1200)
    expect(/fable/.test(await said(ui))).toBe(false)
    await ui.unmount()
  })
}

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

for (const [why, promo, isTold] of [
  // Asked for in the test, as the seconds before it count.
  ['ends', () => promoLine(0), [true, false]],
  ['starts', () => promoLine(9, '2x', 0.01), [false, true]],
] as const) {
  test(`a promotion that ${why} while nothing happens is seen within a minute`, async ($, on) => {
    const kept = promo()
    on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
    const { ui, clock, line, left } = await below($, on, `${MODEL}  ${FIVE}  2x usage (9h)\n${PLACE}`, { promo: () => kept })
    const cell = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: 8 }))) as never as Mounted
    // A limit's card tells it while it runs, so the row needn't.
    const now = async (): Promise<boolean> => ((await left()), !(await wordsAbove(ui)).join().includes('2x usage'))
    const before = await now()
    await clock.advance(61_000)
    await clock.settle()
    expect([before, await now()]).toEqual([...isTold])
    await cell.unmount()
    await ui.unmount()
    await line.unmount()
  })
}

test('the bars stand in one row without a line round them, also while a promotion runs', async ($, on) => {
  const clock = engine(on, { promo: () => promoLine(156) })
  await $.session.start(start)
  await clock.settle()
  for (const maxRows of [10, 4, 1]) {
    const ui = await $.ui.mount(band('terminal', { maxRows }))
    await (ui as never as Ui).advance(120)
    const [client] = (await ui.findAll({ type: 'Client' })) as unknown as { props: { height: number } }[]
    expect([maxRows, client!.props.height, /[╭│╰]/.test(await said(ui)), /5h/.test(await said(ui))]).toEqual([maxRows, 1, false, true])
    await ui.unmount()
  }
})

// ---- The status bar's own words beside and under the bars ----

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
      ['tokens', 'time', 'time', 'time', 'cost', 'rate', 'promo', 'limit'],
    ])
  }
  expect(sorted(words.join('  '), [], false).right.map(({ kind }) => kind)).toEqual(['promo', 'limit'])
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
    'C:\\my\\project on ↱ main|+99 -2|≡ stash:1|263k in 555 out|82h25m|$98.74|$1.20/hr',
    'project on ↱ main|+99 -2|≡ stash:1|263k in 555 out|82h25m|$98.74|$1.20/hr',
    'project on ↱ main|+99 -2|≡ stash:1|263k in 555 out|82h25m|$98.74',
    'project on ↱ main|+99 -2|≡ stash:1|263k in 555 out|$98.74',
    'project on ↱ main|+99 -2|≡ stash:1|$98.74',
    'project on ↱ main|+99 -2|$98.74',
    'project on ↱ main|$98.74',
    'project on ↱ main',
  ])
  // A promotion that no card tells stays longer than most: here is all there is of it.
  const badge = sorted('2x usage (6d12h)').right
  for (let columns = 100; columns > 34; columns -= 1) expect([columns, plain(wordsRow(left, badge, columns)).endsWith('2x usage (6d12h)')]).toEqual([columns, true])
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

test('the folder\'s name stands out of its path, and what the chat has used is no alarm', () => {
  const styles = (line: string): object[] => wordsRow(sorted(line).left, sorted(line).right, 1000).filter(one => one.text.trim() !== '')
  expect(styles(PLACE)).toEqual([{ text: 'C:\\my\\', dim: true }, { text: 'project', color: 'cyan' }, { text: ' on ↱ main', color: 'magenta' }])
  // A folder without a path, the root, and one with the branch in the same words.
  expect(styles(`${E}[36mproject${E}[0m${E}[35m on ↱ main`)[0]).toEqual({ text: 'project', color: 'cyan' })
  expect([styles(`${E}[36m/`), styles(`${E}[36m/a/b/`)]).toEqual([[{ text: '/', color: 'cyan' }], [{ text: '/a/', dim: true }, { text: 'b/', color: 'cyan' }]])
  expect(plain(styles('~/a/b on ↱ fix/c') as { text: string }[])).toBe('~/a/b on ↱ fix/c')
  for (const line of [TOKENS, TIME, `${E}[1;31m$98.74${E}[0m`, `${E}[31m$1.20/hr`]) expect(styles(line)).toEqual([{ text: plain(styled(line)), dim: true }])
  // A limit keeps its colours.
  expect((styles(OPUS) as { color?: string }[]).some(({ color }) => color !== undefined)).toBe(true)
})

test('the words are known with other icons, and with none', () => {
  const kinds = (line: string): string[] => Object.values(sorted(line)).flatMap(some => some.map(({ kind }) => kind))
  expect(['⏱ 1h2m', '1h2m', '7m', '0m'].map(one => chatIn(`◆ Opus  ${one}`).time)).toEqual(['1h2m', '1h2m', '7m', '0m'])
  expect(kinds('◆ Opus 5.6  ↱ ~/my/project on ⑂ main  ⇄ +9 -2  ⏱ 1h2m')).toEqual(['model', 'place', 'lines', 'time'])
  expect(kinds('Opus 5.6  ~/my/project on main  +9 -2  1h2m')).toEqual(['model', 'place', 'lines', 'time'])
  expect(['Haiku 5.5', 'Claude Fable 5.2', 'Mythos', '● Claude: major outage', 'Claude: major outage', 'Opuses'].map(one => kinds(one)[0])).toEqual(['model', 'model', 'model', 'status', 'status', 'other'])
})

test('letters that take two cells count as two', () => {
  expect(['abc', '日本語', 'é', 'e\u0301', '⚡', '😀', '한글', 'ｆｕ', '│█✓⚒↱', '\u200d', '⚠️', '1️⃣', '⚡️', '\ufe0f'].map(cellsIn)).toEqual([3, 6, 1, 1, 2, 2, 4, 4, 5, 0, 2, 2, 2, 0])
  expect(['日本語', '日本', 'abc', 'abcd', ''].map(one => cutTo(one, 4))).toEqual(['日…', '日本', 'abc', 'abcd', ''])
  expect([cutTo('⚠️⚠️', 3), cutTo('abc', 1), cutTo('日本', 2), wideOf([{ text: '日本' }, { text: 'a' }])]).toEqual(['⚠️…', '…', '…', 5])
  // Nothing gets too wide by them.
  const busy = ran(begun(IDLE, T), 'a', 'Bash', '全部のテストを実行する 😀 そして結果を見る', T)
  const { left, right } = sorted(`~/仕事/プロジェクト名前 on ↱ main  2x usage (6d3h)`)
  for (let columns = 80; columns > 26; columns -= 1) {
    const all = [busyRow({ busy, helpers: [{ about: 'バグを探す', at: T, isListed: false }], todo: '██░ 2/3 テスト', warmth: null, columns, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: true }, T + 9 * S), wordsRow(left, right, columns)]
    expect([columns, ...all.map(runs => cellsIn(plain(runs)) <= columns)]).toEqual([columns, true, true])
  }
})

test('the bars end where the row does', () => {
  for (let columns = 90; columns < 220; columns += 1) expect([columns, fitting(readAll(three, T), columns).bars.at(-1)!.end]).toEqual([columns, columns])
})

test('the line of an even pace is seen on the fill too', () => {
  for (const used of [5, 60, 99]) {
    const line = rowOf(scene(used, used, 120)).filter(({ text }) => text === '┃')
    expect([used, line.length >= 2, line.every(({ back }) => back === TRACK)]).toEqual([used, true, true])
  }
})

test('all the words stand above where there is room, and are in one place only', async ($, on) => {
  const { ui, line, left, word } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { conf: 'show_chat_above=false\n' })
  // The badge too: here it is told by the words above, or by nothing.
  expect([await left(), word.now]).toEqual(['', 'me-1 usage_5h usage_7d usage_promo'])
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
    // Put away with the [-]: nothing more comes back below.
    [{ isCollapsed: true }, [lead, under, doing], ''],
  ] as const) {
    const other = await $.ui.mount(band('terminal', props))
    expect([props, await left(), await wordsAbove(other)]).toEqual([props, stays, [...up]])
    await other.unmount()
  }
  await line.unmount()
})

test('split, the folder and the numbers stand under the message box, in one place only, and the bars need a row less', async ($, on) => {
  const { ui, line, left, word } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { conf: 'words_under=true\n' })
  await left()
  const [lead, place, used, doing] = ['◆ Opus|eff:xhigh', 'C:\\my\\project on ↱ main|+99 -2|≡ stash:1', '82h25m|$98.74', '⠸ Bash git log 3s|│|[Bash 2]']
  // The status bar's own text is not drawn, as all of it stands somewhere: the words it would have are, in its row.
  expect([word.now, await wordsAbove(ui), await wordsAbove(line)]).toEqual(['me-1 usage_5h usage_7d usage_promo', [lead, doing], [`${place}|${used}`]])
  // That row ends where the bars end.
  expect((await rowsUnder(line))[0]!.length).toBe(100)
  await ui.unmount()
  for (const [props, up, down] of [
    // Less room beside the bars: the word that has none goes down too.
    [{ bodyColumns: 68 }, ['◆ Opus', doing], ['project on ↱ main|+99 -2|≡ stash:1|eff:xhigh|82h25m|$98.74']],
    [{ maxRows: 2 }, [lead, doing], [`${place}|${used}`]],
    // No row above for what Claude is doing: the status bar's own line of it follows here.
    [{ maxRows: 1 }, [lead], [`${place}|${used}`, doing]],
    // Put away with the [-], the bars are out of sight and this row stays.
    [{ isCollapsed: true }, [lead, doing], [`${place}|${used}`]],
  ] as const) {
    const other = await $.ui.mount(band('terminal', props))
    await left()
    expect([props, await wordsAbove(other), await wordsAbove(line)]).toEqual([props, [...up], [...down]])
    await other.unmount()
  }
  await line.unmount()
})

test('split, the words stay above where the status bar has no row under the message box', async ($, on) => {
  const { ui, line, left } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { conf: 'words_under=true\nshow_chat_above=false\n', maxRows: 0 })
  await left()
  expect([await wordsAbove(ui), await wordsAbove(line)]).toEqual([['◆ Opus|eff:xhigh', 'C:\\my\\project on ↱ main|+99 -2|≡ stash:1', '⠸ Bash git log 3s|│|[Bash 2]'], []])
  await ui.unmount()
  await line.unmount()
})

test('split, after a clear the folder and the numbers are back under the message box', async ($, on) => {
  // Only the engine can answer with a new conversation, and it forgets what the mod wrote down then. Here the place of the words reads as nothing from then on, until it is written again.
  let isForgotten = false
  on('session.load', () => ({ skip: 'no engine here' }))
  on('state.get', { plugin: 'usage-bars', key: 'lower' }, (async (_: unknown, e: unknown, next: (e: unknown) => Promise<{ value: object }>) => {
    const is = await next(e)
    return isForgotten ? { ...is, value: { ...is.value, value: undefined } } : is
  }) as never)
  on('state.set', { plugin: 'usage-bars', key: 'lower' }, (_, e, next) => ((isForgotten = false), next(e)))
  const { ui, line, left } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { conf: 'words_under=true\n' })
  await left()
  const under = ['C:\\my\\project on ↱ main|+99 -2|≡ stash:1|82h25m|$98.74']
  expect(await wordsAbove(line)).toEqual(under)
  // The limits go as well, and with them the bars. The words are back before the limits are, as the status bar writes them down at once: so here they never go.
  isForgotten = true
  await measure($, [])
  await left()
  expect(await wordsAbove(line)).toEqual([])
  await $.session.load({ messages: [] } as never)
  await left()
  expect(await wordsAbove(line)).toEqual(under)
  await ui.unmount()
  await line.unmount()
})

test('split, the latest place of the words counts, also when an older one had to wait to be written', async ($, on) => {
  // The older one is refused until the newer one is there.
  let hasNew = false
  on('state.set', { plugin: 'usage-bars', key: 'lower' }, (_, e, next) => {
    const place = JSON.stringify((e as { value?: unknown }).value)
    if (place.includes('"wide":100') && !hasNew) return { deny: 'not now' } as never
    if (place.includes('"wide":68')) hasNew = true
    return next(e)
  })
  const { ui, clock, line, left } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { conf: 'words_under=true\n' })
  await left()
  await ui.unmount()
  // A narrower window: one word less has room beside the bars, so it goes under the message box too.
  const narrow = await $.ui.mount(band('terminal', { bodyColumns: 68 }))
  await clock.advance(200)
  await clock.settle()
  expect(hasNew).toBe(true)
  expect([await wordsAbove(narrow), await wordsAbove(line)]).toEqual([['◆ Opus', '⠸ Bash git log 3s|│|[Bash 2]'], ['project on ↱ main|+99 -2|≡ stash:1|eff:xhigh|82h25m|$98.74']])
  await narrow.unmount()
  await line.unmount()
})

test('the promotion is told in the words row, unless a card tells it', async ($, on) => {
  on('ui.render', { component: 'BesidePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  const text = `${MODEL}  ${FIVE}  ${WEEK}  2x usage (6d12h)\n${PLACE}`
  const { ui, line, left } = await below($, on, text, { promo: () => promoLine(156) })
  const hasBadge = async (one: unknown): Promise<boolean> => (await wordsAbove(one)).some(row => row.includes('2x usage (6d12h)'))
  const told = async (one: unknown): Promise<unknown[]> => [await left(), await hasBadge(one)]
  // Nobody knows of a card yet.
  expect(await told(ui)).toEqual(['', true])
  for (const [rows, badge] of [[8, false], [6, true], [8, false]] as const) {
    const cell = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: rows }))) as never as Mounted
    expect([rows, ...(await told(ui))]).toEqual([rows, '', badge])
    await cell.unmount()
  }
  const low = (await $.ui.mount(beside('terminal', { floatColumns: 40, floatRows: 2 }))) as never as Mounted
  expect(await told(ui)).toEqual(['', true])
  await ui.unmount()
  await low.unmount()
  await line.unmount()
})

// ---- What Claude is doing ----

test('what a call is about is said in few words, and nothing in them can steer the terminal', () => {
  for (const [input, says] of [
    [{ description: 'Run the tests', command: 'npm test' }, 'npm test'],
    [{ description: 'Look for bugs' }, 'Look for bugs'],
    [{ file_path: 'C:\\my\\project\\a.ts', old_string: 'x' }, 'a.ts'],
    [{ notebook_path: '/a/b.ipynb' }, 'b.ipynb'],
    [{ pattern: 'foo.*bar', path: '/src' }, 'foo.*bar'],
    [{ url: 'https://docs.x.y/a/b?token=1' }, 'docs.x.y'],
    [{ url: 'https://me:hunter2@docs.x.y/a' }, 'docs.x.y'],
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
  expect([aboutOf({ pattern: 'x'.repeat(500) }).length, aboutOf({ command: 'x'.repeat(500) }).length]).toEqual([80, 30])
})

test('a command is shown short, and without what looks like a password', () => {
  for (const [command, says] of [
    ['PGPASSWORD=hunter2 psql -h db', 'PGPASSWORD=*** psql -h db'],
    ['export API_KEY="a b c"; run', 'export API_KEY=***; run'],
    ["TOKEN='a b' x", 'TOKEN=*** x'],
    ['gh auth login --with-token abc123', 'gh auth login --with-token ***'],
    ['tool --password=hunter2 --user me', 'tool --password=*** --user me'],
    ['tool --no-auth --verbose', 'tool --no-auth --verbose'],
    ['curl -u me:hunter2 https://x.y', 'curl -u me:*** https://x.y'],
    ['git clone https://me:hunter2@github.com/a/b', 'git clone https://me:***@gith…'],
    ['curl -H "Authorization: Bearer abc.def" x', 'curl -H "Authorization: ***" x'],
    ['echo Bearer abc.def-1', 'echo Bearer ***'],
    ['curl "https://x.y/?api_key=abc&n=1"', 'curl "https://x.y/?api_key=**…'],
    ["$env:GH_TOKEN = 'ghp_hunter2'; gh pr list", '$env:GH_TOKEN = ***; gh pr li…'],
    ['curl -H "X-Api-Key: hunter2" x', 'curl -H "X-Api-Key: ***" x'],
    ['curl --user me:hunter2 https://x', 'curl --user me:*** https://x'],
    ['sshpass -p hunter2 ssh a@b', 'sshpass -p *** ssh a@b'],
    ['mysql -u me -phunter2 db', 'mysql -u me -p*** db'],
    ['echo ghp_hunter2hunter2', 'echo ***'],
    ['curl https://hunter2@x.y', 'curl https://***@x.y'],
    ['PASSWORD="hunter2 and more', 'PASSWORD=***'],
    // Nothing secret in it: as it is, to the status bar's own length.
    ['git log --oneline -5', 'git log --oneline -5'],
    ['cat key file.txt', 'cat key file.txt'],
    ['git commit -m "a long message about the work"', 'git commit -m "a long message…'],
  ] as const) {
    expect([command, aboutOf({ command })]).toEqual([command, says])
    expect([command, /hunter2|abc/.test(aboutOf({ command }))]).toEqual([command, false])
  }
  // Also when it stands far to the right, where the cut alone would have hidden it by luck.
  expect(hushed(`${'x'.repeat(60)} --token abc123`).endsWith('--token ***')).toBe(true)
})

test('a command is known without the way to its folder and what shortens its output', () => {
  for (const [command, is] of [
    ['cd /c/my/app && cargo test 2>&1 | tail -20', 'cargo test'],
    ['cd "/c/my app" && cd src; npm test | head -5', 'npm test'],
    ['Set-Location C:\\app; npm test | Select-Object -Last 5', 'npm test'],
    ['npm test', 'npm test'],
    ['cat a | grep b', 'cat a | grep b'],
    ['PGPASSWORD="hunter2 | tail" psql', 'PGPASSWORD=*** psql'],
    ['cd /c/my/app', 'cd /c/my/app'],
    ['cd /c/my/app && ', 'cd /c/my/app && '],
  ] as const) expect([command, essenceOf(command)]).toEqual([command, is])
})

/** A call, and for a command that it runs from then on. */
const go = (busy: Busy, id: string, tool: string, input: object, at: number): Busy => {
  const made = started(busy, { id, tool, input }, T + at * S)
  return 'command' in input ? ran(made, id, tool, String(input.command), T + at * S) : made
}
const over = (busy: Busy, id: string, at: number, isError = false): Busy => ended(halted(busy, id, false, T + at * S), id, isError, T + at * S)
const did = (busy: Busy, tool: string, input: object, from: number, to: number, isError = false): Busy => over(go(busy, 'did', tool, input, from), 'did', to, isError)

test('a call shows as it runs, each with its own time and how long it took before', () => {
  let busy = begun(IDLE, T)
  expect([row(busy, 1).slice(2), row(busy, 300).slice(2), row(IDLE, 0)]).toEqual(['Thinking', 'Thinking', ''])
  busy = go(busy, 'a', 'Bash', { command: 'cd /x && cargo test 2>&1 | tail -3', description: 'Run the tests' }, 0)
  expect([1, 5, 65].map(at => news(busy, at).slice(2))).toEqual(['cargo test', 'cargo test 5s', 'cargo test 1m5s'])
  busy = go(busy, 'b', 'PowerShell', { command: 'npm run build' }, 3)
  expect(news(busy, 4).slice(2)).toBe('cargo test 4s, npm run build')
  expect(news(busy, 10).slice(2)).toBe('cargo test 10s, npm run build 7s')
  // The wheel turns ten times a second, or not at all.
  expect([new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => news(busy, 10 + i / 10)[0])).size, news(busy, 10)[0] === news(busy, 11)[0], news(busy, 10, 120, { isStill: true })[0] === news(busy, 11, 120, { isStill: true })[0]]).toEqual([10, true, true])
  for (const [id, at] of [['c', 4], ['d', 5]] as const) busy = go(busy, id, 'WebFetch', { url: `https://${id}.x/y` }, at)
  expect(news(busy, 20, 200).slice(2)).toBe('cargo test 20s, npm run build 17s, WebFetch c.x 16s +1')
  // Between two steps the last one stands there still.
  const between = did(begun(IDLE, T), 'Bash', { command: 'cargo test' }, 0, 20)
  expect([row(between, 25, 120, { isStill: true }), row(begun(stopped(between, T + 30 * S), T + 40 * S), 41, 120, { isStill: true })]).toEqual(['⠋ Thinking, last: cargo test 20s|▅|1 command', '⠋ Thinking|▅'])

  // The same command again, also with another end.
  busy = did(begun(IDLE, T), 'Bash', { command: 'cd /x && cargo test | tail -3' }, 0, 20)
  busy = go(busy, 'a', 'Bash', { command: 'cd /x && cargo test | tail -50' }, 100)
  const said = (at: number, columns = 120): string => news(busy, at, columns).slice(2)
  const late = (at: number): boolean => busyRow({ busy, helpers: [], todo: '', warmth: null, columns: 120, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: true }, T + at * S).some(({ text, color }) => /^ \d+m?\d*s/.test(text) && color === DEFAULT_LOOK.theme.med)
  // How far it is, by the last time. Longer than that by a quarter and a bit, it is late.
  expect([101, 104, 110, 119, 120, 126].map(at => said(at))).toEqual(['cargo test ▱▱▱▱▱ 1s of about 20s', 'cargo test ▰▱▱▱▱ 4s of about 20s', 'cargo test ▰▰▱▱▱ 10s of about 20s', 'cargo test ▰▰▰▰▱ 19s of about 20s', 'cargo test ▰▰▰▰▰ 20s of about 20s', 'cargo test ▰▰▰▰▰ 26s of about 20s'])
  expect([said(127), said(110, 60)]).toEqual(['cargo test ▰▰▰▰▰ 27s, last time 20s', 'cargo test 10s of about 20s'])
  expect([late(110), late(126), late(127)]).toEqual([false, false, true])
  // One bar is enough.
  busy = go(go(did(busy, 'Bash', { command: 'make' }, 100, 130), 'c', 'Bash', { command: 'make' }, 140), 'd', 'Read', { file_path: 'a.ts' }, 140)
  expect(news(busy, 146, 200).slice(2)).toBe('cargo test ▰▰▰▰▰ 46s, last time 20s, make 6s of about 30s, Read a.ts 6s')
  // Where nobody knows, a minute is long.
  busy = go(begun(IDLE, T), 'a', 'Bash', { command: 'other' }, 0)
  expect([late(59), late(60)]).toEqual([false, true])
})

test('a command\'s time is what it ran for, not what it waited for', () => {
  const [build, test] = [{ command: 'npm run build' }, { command: 'npm test' }]
  // Made at once, they run one after the other.
  let busy = started(started(begun(IDLE, T), { id: 'a', tool: 'Bash', input: build }, T), { id: 'b', tool: 'Bash', input: test }, T)
  expect(news(busy, 60).slice(2)).toBe('npm run build, npm test')
  busy = ran(busy, 'a', 'Bash', build.command, T)
  expect(news(busy, 60).slice(2)).toBe('npm run build 1m0s, npm test')
  busy = ran(halted(busy, 'a', false, T + 60 * S), 'b', 'Bash', test.command, T + 60 * S)
  expect(news(busy, 66).slice(2)).toBe('npm test 6s')
  // Claude is told of both at the end.
  busy = ended(ended(halted(busy, 'b', false, T + 70 * S), 'a', false, T + 70 * S), 'b', false, T + 70 * S)
  expect([build, test].map(input => news(go(busy, 'c', 'Bash', input, 100), 106).slice(2))).toEqual(['npm run build ▱▱▱▱▱ 6s of about 1m0s', 'npm test ▰▰▰▱▱ 6s of about 10s'])

  // Nor the time somebody took to say yes. An agent's question stops no command of Claude's own.
  const asked = paused(started(begun(IDLE, T), { id: 'a', tool: 'Bash', input: test }, T), 'permission prompt', T)
  expect([news(asked, 4), news(asked, 90)]).toEqual(['', '? Waiting for you 1m30s'])
  expect(news(ran(resumed(asked, T + 90 * S), 'a', 'Bash', test.command, T + 90 * S), 97).slice(2)).toBe('npm test 7s')
  const runs = resumed(paused(go(begun(IDLE, T), 'a', 'Bash', test, 0), 'permission prompt', T + 100 * S), T + 110 * S)
  expect(news(runs, 116).slice(2)).toBe('npm test 1m56s')
  // Claude's own turn may be over by then.
  const waits = paused(stopped(begun(IDLE, T), T + 10 * S), 'permission prompt', T + 20 * S)
  expect(news(waits, 100)).toBe('? Waiting for you 1m20s')

  // It can be heard to run before the call itself is, and in the background it says nothing of its time.
  const early = ran(begun(IDLE, T), 'a', 'Bash', test.command, T)
  expect(started(early, { id: 'a', tool: 'Bash', input: test }, T + S)).toBe(early)
  const behind = ended(halted(early, 'a', true, T + 2 * S), 'a', false, T + 2 * S)
  expect([news(behind, 60), news(go(behind, 'b', 'Bash', test, 100), 106).slice(2)]).toEqual(['', 'npm test 6s'])
  // Another tool has no such start, but its wait doesn't count either.
  const web = resumed(paused(started(begun(IDLE, T), { id: 'a', tool: 'WebFetch', input: { url: 'https://x.y' } }, T), 'permission prompt', T), T + 90 * S)
  expect(news(web, 96).slice(2)).toBe('WebFetch x.y 6s')
})

test('the same command in another folder is another one, and so is another page of a site', () => {
  const inFolder = (name: string): object => ({ command: `cd ${name} && npm test | tail -5` })
  let busy = begun(IDLE, T)
  for (const name of ['a', 'b', 'c']) busy = did(busy, 'Bash', inFolder(name), 0, 1, true)
  expect(news(busy, 2)).toBe('3 steps failed')
  expect(news(did(did(busy, 'Bash', inFolder('a'), 2, 3), 'Bash', inFolder('b'), 2, 3), 4)).toBe('npm test failed')
  busy = begun(IDLE, T)
  for (const page of ['a', 'b', 'c']) busy = did(busy, 'WebFetch', { url: `https://x.y/${page}` }, 0, 1, true)
  expect(news(busy, 2)).toBe('3 steps failed')
})

test('what fails is told until it goes well, and louder when it does so again and again', () => {
  const test = { command: 'cargo test' }
  let busy = did(begun(IDLE, T), 'Bash', test, 0, 1, true)
  expect(news(busy, 2)).toBe('cargo test failed')
  busy = did(busy, 'Edit', { file_path: '/a/card.ts' }, 2, 3, true)
  expect(news(busy, 4)).toBe('2 steps failed')
  busy = did(did(busy, 'Edit', { file_path: '/a/card.ts' }, 4, 5), 'Bash', test, 5, 6, true)
  expect(news(busy, 7)).toBe('Changed card.ts|│|cargo test failed')
  busy = did(busy, 'Bash', { command: 'cargo test 2>&1 | tail -9' }, 7, 8, true)
  expect(news(busy, 9)).toBe('▲ cargo test failed 3x|│|⠋ Thinking, last: cargo test|│|Changed card.ts')
  // Also when the turn is over. The next one starts anew, and so does one that went well.
  expect(news(stopped(busy, T + 10 * S), 20)).toBe('✓ Done in 10s: thinking 5s, tests 3s, edits 2s|│|▲ cargo test failed 3x|│|Changed card.ts')
  expect([news(begun(stopped(busy, T + 10 * S), T + 20 * S), 21), news(did(busy, 'Bash', test, 10, 11), 12)]).toEqual(['', 'Changed card.ts'])
})

test('emojis stand beside the words for who switches them on', () => {
  const is = (busy: Busy, at: number, more = {}): string => row(busy, at, 170, { isStill: true, hasEmoji: true, ...more })
  const [test, fail] = [{ command: 'npm test' }, { command: 'make' }]
  let busy = did(did(begun(IDLE, T), 'Edit', { file_path: 'a.ts' }, 0, 1), 'Bash', test, 1, 11)
  expect(is(begun(IDLE, T), 1)).toBe('⠋ 💭 Thinking')
  expect(is(go(go(busy, 'a', 'Bash', test, 20), 'b', 'Read', { file_path: 'b.ts' }, 20), 26).split('|')[0]).toBe('⠋ 🔬 npm test ▰▰▰▱▱ 6s of about 10s, 📖 Read b.ts 6s')
  busy = did(busy, 'Bash', fail, 20, 21, true)
  expect(is(busy, 22).split('|').at(-1)).toBe('📁 1 file changed · 2 commands · ❌ 1 failed')
  busy = did(did(busy, 'Bash', fail, 22, 23, true), 'Bash', fail, 24, 25, true)
  const warm = { until: T + HOUR, keeps: HOUR, tokens: 170_000 }
  expect(is(stopped(busy, T + 26 * S), 60, { warmth: warm }).split('|│|').slice(0, 3)).toEqual(['✅ Done in 26s: thinking 12s, tests 10s, commands 3s', '🚨 make failed 3 times in a row|▂▄✗✗✗|📁 1 file changed · 4 commands', '🔥 Warm 59m'])
  expect([is(stopped(begun(IDLE, T), T + 9 * S, true), 4000, { warmth: warm }), is(paused(begun(IDLE, T), 'permission prompt', T), 9)]).toEqual(['⛔ Stopped after 9s|⛄ Cold: your next message re-reads 170k', '✋ Waiting for you 9s'])
  // Each is one sign, always two cells wide, and none is so new that an older computer has no picture of it.
  for (const [of, one] of Object.entries(EMOJIS)) expect([of, [...one].length, cellsIn(one), /^\p{Emoji_Presentation}$/u.test(one)]).toEqual([of, 1, 2, true])
  for (let columns = 200; columns > 20; columns -= 1) expect([columns, wideOf(busyRow({ busy, helpers: [], todo: '', warmth: null, columns, look: DEFAULT_LOOK, hasCounts: true, hasEmoji: true, isPlain: false, isStill: true }, T + 30 * S)) <= columns]).toEqual([columns, true])
})

for (const [conf, has] of [['', false], ['bars_emoji=true\n', true]] as const) {
  test(`emojis are ${has ? 'on when the settings say so' : 'off as it comes'}`, async ($, on) => {
    const { ui, line } = await below($, on, `${MODEL}  ${FIVE}`, { conf })
    await append($, 'response', [call('a', 'Read', { file_path: '/a.ts' })])
    expect(((await ui.findAll({ type: 'Client' })) as unknown as { props: { props: { hasEmoji?: boolean } } }[]).map(({ props }) => props.props.hasEmoji).find(one => one !== undefined)).toBe(has)
    await line.unmount()
    await ui.unmount()
  })
}

test('the wheel only turns fast while Claude works and somebody can see it', () => {
  const timers = new Map<() => void, number>()
  let draws = 0
  const surface = { elements: { Box: 'Box', Text: 'Text' }, columns: 120, isWindowFocused: true, isMotionReduced: false, setState: () => (draws += 1), post: () => undefined, onPointer: () => undefined, every: (ms: number, fn: () => void) => (timers.set(fn, ms), () => timers.delete(fn)) }
  const show = (busy: Busy, more = {}): void => void Activity({ busy, helpers: [], todo: '', warmth: null, columns: 120, look: DEFAULT_LOOK, hasCounts: true, hasEmoji: false, isPlain: false, isStill: false, ...more }, surface as never)
  /** One second goes by, and these timers are left. */
  const later = (): number[] => {
    for (const [fn, ms] of [...timers]) if (ms === 1000) fn()
    return [...timers.values()]
  }
  const works = begun(IDLE, Date.now())
  show(works)
  expect([later(), draws]).toEqual([[1000, 100], 1])
  // Once, however long it goes on.
  expect(later()).toEqual([1000, 100])
  surface.isWindowFocused = false
  expect(later()).toEqual([1000])
  surface.isWindowFocused = true
  expect(later()).toEqual([1000, 100])
  for (const [busy, more] of [[stopped(works, Date.now()), {}], [paused(works, 'permission prompt', Date.now()), {}], [works, { isStill: true }]] as const) {
    show(busy, more)
    expect(later()).toEqual([1000])
    show(works)
    expect(later()).toEqual([1000, 100])
  }
  surface.isMotionReduced = true
  expect(later()).toEqual([1000])
})

test('the files that were changed are told, the latest first, and how long it took', () => {
  let busy = begun(IDLE, T)
  for (const name of ['a.ts', 'b.ts', 'a.ts', 'c.ts', 'd.ts', 'e.ts']) busy = did(busy, 'Edit', { file_path: `C:\\x\\${name}` }, 1, 2)
  expect(news(busy, 3)).toBe('Changed e.ts, d.ts, c.ts +2')
  const end = stopped(busy, T + 100 * S)
  expect([110, 3880].map(at => news(end, at))).toEqual(['✓ Done in 1m40s|│|5 files changed', '✓ Done in 1m40s|│|5 files changed'])
  expect(stopped(end, T + 200 * S)).toEqual(end)
  const answered = stopped(begun(end, T + 300 * S), T + 310 * S)
  expect([news(answered, 320), news(stopped(begun(end, T), T + S), 2)]).toEqual(['✓ Done in 10s', '✓ Done'])
  // Stopped by Esc, which can be heard after the end.
  expect([news(stopped(answered, T + 311 * S, true), 320), stopped(stopped(answered, T, true), T) === stopped(answered, T, true)]).toEqual(['■ Stopped after 10s', false])

  // An end without a beginning says nothing, the same call twice is one, and a call that Esc ended is none any more.
  expect(ended(busy, 'z', false, T)).toBe(busy)
  const twice = go(go(IDLE, 'a', 'Bash', {}, 0), 'a', 'Bash', {}, 0)
  expect([twice.now.length, stopped(twice, T).now.length]).toEqual([1, 0])
  expect([0, 59_999, 60_000, 3_599_000, 3_600_000].map(lasted)).toEqual(['0s', '59s', '1m0s', '59m59s', '1h0m'])
  // What is kept of a long chat has an end, and no command as it was written.
  for (let i = 0; i < 500; i += 1) busy = did(did(busy, 'Edit', { file_path: `/${i}` }, 1, 2), 'Bash', { command: `run ${i} --token hunter2` }, 1, 2)
  expect([Object.keys(busy.known).length, busy.turn!.files.length, JSON.stringify(busy).length < 16_000, JSON.stringify(busy).includes('hunter2')]).toEqual([60, 200, true, false])
})

test('what came of it is told on the right, once and for this turn alone', () => {
  const right = (is: Busy, at: number, columns = 150, more = {}): string => row(is, at, columns, more).split('|').at(-1)!
  let busy = did(begun(IDLE, T), 'Read', { file_path: 'a.ts' }, 0, 1)
  expect(right(busy, 2)).toBe('1 step')
  busy = did(did(did(busy, 'Edit', { file_path: 'a.ts' }, 1, 2), 'Edit', { file_path: 'b.ts' }, 2, 3), 'Bash', { command: 'make' }, 3, 4)
  expect(right(busy, 5)).toBe('2 files changed · 1 command')
  busy = did(busy, 'Bash', { command: 'npm test' }, 5, 6, true)
  expect(row(busy, 7, 150, { isStill: true })).toBe('⠋ Thinking, last: npm test|▂▂▂▂✗|2 files changed · 2 commands · 1 failed')
  // Where the numbers have no room or are switched off, the names stand on the left. One of the two always says it.
  for (let columns = 200; columns >= 90; columns -= 1) {
    const is = row(busy, 7, columns)
    expect([columns, /Changed b.ts, a.ts/.test(is) !== /2 files changed/.test(is), /npm test failed/.test(is) !== /1 failed/.test(is)]).toEqual([columns, true, true])
  }
  expect(row(busy, 7, 150, { isStill: true, hasCounts: false })).toBe('⠋ Thinking, last: npm test|│|Changed b.ts, a.ts|│|npm test failed|▂▂▂▂✗|5 steps')
  // What keeps failing stands on the left, louder, and what went well since is no news. The next turn starts at nothing.
  const thrice = did(did(busy, 'Bash', { command: 'npm test' }, 7, 8, true), 'Bash', { command: 'npm test' }, 8, 9, true)
  expect([right(thrice, 10), /▲ npm test failed 3 times/.test(row(thrice, 10, 150)), right(did(busy, 'Bash', { command: 'npm test' }, 7, 8), 9)]).toEqual(['2 files changed · 4 commands', true, '2 files changed · 3 commands'])
  expect(right(did(begun(stopped(busy, T + 9 * S), T + 10 * S), 'Bash', { command: 'make' }, 11, 12), 13)).toBe('1 command')
})

test('once it is done the row tells where the time went', () => {
  const end = (is: Busy, at: number, more = {}): string => news(stopped(is, T + at * S), at + 5, 150, more)
  // 10 seconds of thought, 30 of a test, 20 of thought, 15 of a build with a file read beside it, 5 of thought.
  let busy = did(begun(IDLE, T), 'Bash', { command: 'cd /x && npm test | tail -5' }, 10, 40)
  busy = go(go(busy, 'a', 'Bash', { command: 'make' }, 60), 'b', 'Read', { file_path: 'a.ts' }, 62)
  busy = ended(ended(busy, 'b', false, T + 65 * S), 'a', false, T + 75 * S)
  expect(end(busy, 80)).toBe('✓ Done in 1m20s: thinking 35s, tests 30s, commands 15s')
  expect(news(stopped(busy, T + 80 * S, true), 90, 150)).toBe('■ Stopped after 1m20s: thinking 35s, tests 30s, commands 15s')
  expect(news(stopped(busy, T + 80 * S), 90, 40)).toBe('✓ Done in 1m20s')
  // All of it goes somewhere, once.
  expect(Object.values(stopped(busy, T + 80 * S).turn!.spent).reduce((a, b) => a + b, 0)).toBe(80 * S)
  // The wait for a yes is no work, and neither is a question.
  const test = { command: 'npm test' }
  const asked = paused(started(begun(IDLE, T), { id: 'a', tool: 'Bash', input: test }, T + 10 * S), 'permission prompt', T + 10 * S)
  expect(end(ended(ran(resumed(asked, T + 70 * S), 'a', 'Bash', test.command, T + 70 * S), 'a', false, T + 100 * S), 100)).toBe('✓ Done in 1m40s: waiting for you 1m0s, tests 30s, thinking 10s')
  expect(end(did(begun(IDLE, T), 'AskUserQuestion', {}, 5, 35), 40)).toBe('✓ Done in 40s: waiting for you 30s, thinking 10s')
  // Not for a short turn, nor where all of it was one thing.
  expect([end(did(begun(IDLE, T), 'Bash', test, 2, 8), 9), end(begun(IDLE, T), 60), end(did(begun(IDLE, T), 'Read', {}, 50, 51), 100)]).toEqual(['✓ Done in 9s', '✓ Done in 1m0s', '✓ Done in 1m40s'])
})

test('a command that runs tests is told from one that only speaks of them', () => {
  const yes = ['npm test', 'npm run test:unit -- x', 'cd /a && CI=1 npx vitest run', 'bash scripts/test.sh', 'php artisan test', './vendor/bin/pest', 'python -m pytest -q', 'claude plugin test mods/x', 'cat > a <<EOF\nx\nEOF\ncargo test', 'make || go test ./...']
  const no = ['git commit -m "fix the test"', 'grep -rn test src', 'ls tests; cat tests/a.ts', 'test -f x', 'echo "npm test"', 'cat > a.ts <<\'EOF\'\nnpm test\nEOF', 'cat > a.ts <<EOF\nnpm test', 'npm run latest', 'make contest', 'git add tests && git status', '']
  expect(yes.filter(one => !isTests(one))).toEqual([])
  expect(no.filter(one => isTests(one))).toEqual([])
})

test('agents and the list of tasks stand beside it', () => {
  const helper = (about: string, at: number, isListed = false): Helper => ({ about, at: T + at * S, isListed })
  const agent = go(IDLE, 'a', 'Agent', { description: 'Look for bugs' }, 0)
  // An agent is told once, though its call runs as well.
  expect(news(agent, 9, 120, { helpers: [helper('Look for bugs', 0)] })).toBe('⚒ Look for bugs 9s')
  const both = go(agent, 'b', 'Bash', { command: 'make' }, 3)
  expect(news(both, 9, 120, { helpers: [helper('x', 0), helper('y', 3)], todo: `${E}[32m██${E}[2m░ 2/3 Tests` }).slice(2)).toBe('make 6s|│|⚒ 2 agents 9s|│|██░ 2/3 Tests')
})

test('the row is never too wide, and what is needed least goes first', { timeoutMs: 30_000 }, () => {
  const helpers: Helper[] = [{ about: 'Look for bugs in the parser', at: T, isListed: false }]
  const todo = '██░ 2/3 Write the tests'
  let busy = did(begun(IDLE, T), 'Edit', { file_path: 'a/register.tsx' }, 0, 1)
  for (let i = 0; i < 3; i += 1) busy = did(busy, 'Bash', { command: 'cargo test' }, 1, 2, true)
  busy = go(did(busy, 'Bash', { command: 'npm run lint' }, 2, 3, true), 'a', 'Bash', { command: 'npm run build -- --all --verbose' }, 0)
  for (const is of [busy, stopped(busy, T + 9 * S), paused(busy, 'permission prompt', T)]) {
    for (let columns = 200; columns > 0; columns -= 1) {
      const runs = busyRow({ busy: is, helpers, todo, warmth: { until: T, keeps: HOUR, tokens: 170_000 }, columns, look: DEFAULT_LOOK, hasCounts: true, isPlain: true, isStill: true }, T + 40 * S)
      expect([columns, wideOf(runs) <= columns, runs.some(({ color }) => color !== undefined), columns < 22 || runs.length > 0]).toEqual([columns, true, false, true])
    }
  }
  expect([260, 200, 110, 80, 50, 20].map(columns => news(busy, 40, columns, { helpers, todo, isStill: true }))).toEqual([
    '▲ cargo test failed 3 times in a row|│|⠋ npm run build -- --all --verb… 40s|│|⚒ Look for bugs in the parser 40s|│|Changed register.tsx|│|npm run lint failed|│|██░ 2/3 Write the tests',
    '▲ cargo test failed 3 times in a row|│|⠋ npm run build -- --all… 40s|│|⚒ Look for bugs in the p… 40s|│|Changed register.tsx|│|npm run lint failed|│|██░ 2/3 Write the tests',
    '▲ cargo test failed 3x|│|⠋ npm run build -- --all… 40s|│|⚒ Look for bugs in the p… 40s',
    '▲ cargo test failed 3x|│|⠋ npm run build -- --all --ve… 40s',
    '▲ cargo test failed 3x',
    '▲ cargo t… failed 3x',
  ])
})

test('a mark is as high as its step took long, coloured by what it was, and grey once the next turn runs', () => {
  let busy = begun(IDLE, T)
  const did = (tool: string, secs: number, isError = false): void => {
    busy = ended(started(busy, { id: 'x', tool, input: {} }, T), 'x', isError, T + secs * S)
  }
  for (const [i, tool] of ['Read', 'Edit', 'Bash', 'Skill', 'Read', 'Read', 'Read', 'Read'].entries()) did(tool, [0, 1, 3, 8, 20, 60, 180, 600][i]!)
  did('Bash', 1, true)
  const marks = (is: Busy, isPlain = false) => busyRow({ busy: is, helpers: [], todo: '', warmth: null, columns: 120, look: DEFAULT_LOOK, hasCounts: true, isPlain, isStill: true }, T).filter(({ text }) => /[▁-█✗]/.test(text))
  const { ok, med, high, pace } = DEFAULT_LOOK.theme
  expect(marks(busy)).toEqual([{ text: '▁', color: 'cyan' }, { text: '▂', color: ok }, { text: '▃', color: med }, { text: '▄', color: pace }, { text: '▅▆▇█', color: 'cyan' }, { text: '✗', color: high, bold: true }])
  expect(marks(begun(stopped(busy, T), T + S))).toEqual([{ text: '▁▂▃▄▅▆▇█✗', dim: true }])
  expect(plain(marks(busy, true)).match(/[▁-█✗]+/)![0]).toBe('▁▂▃▄▅▆▇█✗')
  // What is kept of a long chat has an end.
  for (let i = 0; i < 500; i += 1) busy = ended(started(busy, { id: `${i}`, tool: 'Edit', input: { file_path: `/${i}` } }, T), `${i}`, false, T)
  expect([busy.steps.length, busy.turn!.steps, busy.turn!.files.length, JSON.stringify(busy).length < 16_000]).toEqual([30, 509, 200, true])
})

test('what an older version of the mod wrote down is no error', () => {
  const { steps: _, ...older } = did(begun(IDLE, T), 'Edit', { file_path: 'a.ts' }, 0, 1)
  const { steps: __, runs: ___, spent: ____, ...turn } = older.turn!
  expect(row({ ...older, turn } as never, 5, 120, { isStill: true })).toBe('⠋ Thinking|│|Changed a.ts')
})
test('the card of a mark tells which step it was', () => {
  let busy = ended(started(begun(IDLE, T), { id: 'a', tool: 'Bash', input: { description: 'Fix the panel and run all of the tests again please' } }, T), 'a', true, T + 22 * S)
  busy = started(busy, { id: 'b', tool: 'Read', input: { file_path: '/a.ts' } }, T + 30 * S)
  const at = (x: number, now = 40): unknown => markCard({ busy, helpers: [], todo: '', warmth: null, columns: 100, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: false }, x, T + now * S)
  const whole = plain(busyRow({ busy, helpers: [], todo: '', warmth: null, columns: 100, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: false }, T + 40 * S))
  const x = whole.indexOf('✗')
  expect(at(x)).toEqual({ title: 'Bash', percent: '22s', isHigh: true, lines: [{ text: 'Fix the panel and run all of the', isAlarm: false }, { text: 'tests again please', isAlarm: false }, { text: '▲ Failed 18s ago', isAlarm: true }], note: null, bonus: null, left: x, columns: 100 })
  expect(at(x + 1)).toEqual({ title: 'Read', percent: '10s', isHigh: false, lines: [{ text: 'a.ts', isAlarm: false }, { text: 'Still running', isAlarm: false }], note: null, bonus: null, left: x + 1, columns: 100 })
  expect([at(x - 1), at(x + 2), at(0)]).toEqual([null, null, null])
  busy = ended(busy, 'b', false, T + 30 * S)
  expect([(at(x + 1, 31) as { lines: unknown[] }).lines.at(-1), (at(x + 1, 400) as { lines: unknown[] }).lines.at(-1), (at(x + 1) as { percent: string }).percent]).toEqual([{ text: 'Done just now', isAlarm: false }, { text: 'Done 6m ago', isAlarm: false }, '<1s'])
})

test('how long the chat stays warm is the last thing in the row, at every width that has room for it, and moves no card', () => {
  let busy = begun(IDLE, T)
  for (let i = 0; i < 9; i += 1) busy = did(busy, 'Bash', { command: `make ${i}` }, 2 * i, 2 * i + 2)
  busy = stopped(busy, T + 20 * S)
  for (const [keeps, says] of [[HOUR, /◔|●|◑|◕/], [1, /❄ Cold.* 170k$/]] as const) {
    for (let columns = 200; columns > 20; columns -= 1) {
      const scene = { busy, helpers: [], todo: '', warmth: { until: T + keeps, keeps, tokens: 170_000 }, columns, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: true }
      const whole = plain(busyRow(scene, T + 30 * S))
      expect([columns, cellsIn(whole) <= columns, whole.startsWith('✓ Done in 20s')]).toEqual([columns, true, true])
      if (columns >= 30) expect([columns, says.test(whole), cellsIn(whole)]).toEqual([columns, true, columns])
      const first = whole.search(/[▁-█]/)
      if (first >= 0) expect([columns, markCard(scene, first, T + 30 * S)?.title, markCard(scene, first - 1, T + 30 * S)]).toEqual([columns, 'Bash', null])
    }
  }
})

test('once Claude is done the row tells how long the chat stays warm, and what a cold one costs', () => {
  const done = stopped(begun(IDLE, T), T)
  const warm = (at: number, columns = 150, more: { tokens?: number; keeps?: number; is?: Busy } = {}): string => row(more.is ?? done, at, columns, { warmth: { until: T + (more.keeps ?? HOUR), keeps: more.keeps ?? HOUR, tokens: more.tokens ?? 170_000 } }).split('|').slice(1).join('|')
  expect([1, 1000, 2000, 3000, 3541, 3600].map(at => warm(at))).toEqual(['● Warm 59m', '◕ Warm 43m', '◑ Warm 26m', '◔ Warm 10m', '◔ Warm 59s', '❄ Cold: your next message re-reads 170k'])
  expect([100, 60].map(columns => warm(9999, columns))).toEqual(['❄ Cold: re-reads 170k', '❄ Cold 170k'])
  expect([warm(1, 150, { keeps: 300_000 }), warm(9999, 150, { tokens: 19_999 }), row(done, 9999)]).toEqual(['● Warm 4m', '', '✓ Done'])
  // Not while Claude works, as each request makes it warm again, but while it waits for the person.
  expect([warm(9999, 150, { is: begun(IDLE, T) }), warm(100, 150, { is: paused(begun(IDLE, T), 'permission prompt', T) })]).toEqual(['', '● Warm 58m'])
  // A quick yes makes nothing flash.
  expect(row(paused(begun(IDLE, T), 'permission prompt', T), 1, 150, { warmth: { until: T + HOUR, keeps: HOUR, tokens: 170_000 } })).toBe('')
  const last = (at: number): unknown => busyRow({ busy: done, helpers: [], todo: '', warmth: { until: T + HOUR, keeps: HOUR, tokens: 170_000 }, columns: 150, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: true }, T + at * S).at(-1)
  expect([last(2999), last(3001)]).toEqual([{ text: '◔ Warm 10m', dim: true }, { text: '◔ Warm 9m', color: DEFAULT_LOOK.theme.med }])
})

test('the row knows from Claude Code how long the chat stays warm', async ($, on) => {
  const { ui, clock, line } = await below($, on, `${MODEL}  ${FIVE}`)
  await $.turn.start({ turnId: 'u', text: 'hi' } as never).catch(() => undefined)
  await append($, 'response', [call('a', 'Bash', { command: 'ls' })])
  const heard = async (promptCache: object | undefined): Promise<unknown> => {
    await $.session.measure({ context: { window: 0 }, rateLimits: [], promptCache, changed: ['promptCache'] } as never)
    await clock.settle()
    return ((await ui.findAll({ type: 'Client' })) as unknown as { props: { props: { warmth?: unknown } } }[]).map(({ props }) => props.props.warmth).find(one => one !== undefined)
  }
  expect(await heard({ isWarm: true, expiresAt: T + HOUR, ttl: '1h', recacheTokens: 170_000 })).toEqual({ until: T + HOUR, keeps: HOUR, tokens: 170_000 })
  expect(await heard({ isWarm: true, expiresAt: T + 300_000, ttl: '5m', recacheTokens: 9 })).toEqual({ until: T + 300_000, keeps: 300_000, tokens: 9 })
  // Right after a compact nobody knows how big the chat is.
  expect([await heard({ isWarm: true, expiresAt: T + HOUR, ttl: '1h' }), await heard(undefined)]).toEqual([null, null])
  await ui.unmount()
  await line.unmount()
})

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
  const { ui, clock, line, left } = await below($, on, `${MODEL}  ${FIVE}\n${DOING}`, { conf: 'show_tool_counts=false\n' })
  /** The line of what Claude is doing, wherever it comes from. How long a step takes here is up to the computer. */
  const doing = async (): Promise<string> => {
    await clock.advance(5)
    await clock.settle()
    const live = await ui.findAll({ type: 'Text', in: 'activity' }).catch(() => null)
    return live !== null ? newsIn(live.map(one => one.text).join('').replace(/ {2,}/g, '|')).replace(/(Done|Stopped) (?:in|after) [^|]*/, '$1') : ((await wordsAbove(ui)).at(-1) ?? '')
  }
  /** What it holds of Claude's work. The row reckons with the computer's own time, so no call gets old here. */
  const holds = async (): Promise<{ calls: string; waits: string | null; isOver: boolean }> => {
    await doing()
    const busy = ((await ui.findAll({ type: 'Client' })) as unknown as { props: { props: { busy?: Busy } } }[]).map(({ props }) => props.props.busy).find(one => one !== undefined)!
    return { calls: busy.now.map(({ name, about }) => `${name} ${about}`).join(), waits: busy.waits, isOver: busy.turn?.until !== null }
  }
  expect([await left(), await doing()]).toEqual(['', '⠸ Bash git log 3s'])
  // Words alone, what an agent does by itself, and the end of a call that nobody heard of, change nothing.
  await append($, 'tool-result', [answer('before')])
  await append($, 'response', [{ type: 'text', text: 'hi' }])
  await append($, 'response', [call('x', 'Grep', { pattern: 'y' })], 'agent-1')
  expect(await doing()).toBe('⠸ Bash git log 3s')

  await append($, 'response', [{ type: 'text', text: 'hi' }, call('a', 'Bash', { command: 'npm test' }), call('b', 'Read', { file_path: '/a.ts' })])
  expect([(await doing()).slice(2), await left()]).toEqual(['Read a.ts, npm test', ''])
  expect(await holds()).toEqual({ calls: 'Bash npm test,Read a.ts', waits: null, isOver: false })
  await append($, 'tool-result', [answer('b')])
  expect((await holds()).calls).toBe('Bash npm test')
  await append($, 'tool-result', [answer('a', true)])
  expect(await doing()).toBe('npm test failed')
  // It waits for the person, and goes on.
  await append($, 'response', [call('w', 'Bash', { command: 'rm x' })])
  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' } as never)
  expect(await holds()).toEqual({ calls: 'Bash rm x', waits: 'permission prompt', isOver: false })
  // A dialog that the person opened meanwhile is none.
  await $.session.state({ status: 'waiting', waitingFor: 'dialog open' } as never)
  expect(await holds()).toEqual({ calls: 'Bash rm x', waits: null, isOver: false })
  await state($, 'busy')
  await append($, 'tool-result', [answer('w')])
  expect(await doing()).toBe('npm test failed')

  // An agent shows from its call to its end.
  agents = [{ status: 'running', kind: 'local_agent', description: `Look\n  for${E}[2J bugs`.replace(`${E}[2J`, '\u202e'), type: 'reviewer', startTime: Date.now() }, { status: 'running', kind: 'local_bash', description: 'a server', type: '', startTime: 1 }, { status: 'completed', kind: 'local_agent', description: 'old', type: '', startTime: 1 }, { status: 'running', kind: 'local_agent', parentId: 'z', description: 'one of its own', type: '', startTime: 1 }]
  await append($, 'response', [call('c', 'Agent', { description: 'Look for bugs' })])
  await $.agent.spawn({ description: 'Look for bugs', prompt: 'x', subagentType: 'reviewer' } as never)
  expect(await doing()).toMatch(/^⚒ Look for bugs \ds\|│\|npm test failed$/)
  // In the background it works on after its call was answered.
  await append($, 'tool-result', [answer('c')])
  expect(await doing()).toMatch(/^⚒ Look for bugs \ds\|│\|npm test failed$/)
  const [gone, one] = [[] as object[], agents]
  await $.agent.report({ agentId: 'q', text: 'none' } as never)
  agents = gone
  await clock.advance(400)
  expect(await doing()).toBe('npm test failed')

  // One whose end nobody tells goes too, a little later.
  agents = one
  await $.agent.spawn({ description: 'Look for bugs', prompt: 'x', subagentType: 'reviewer' } as never)
  expect((await doing()).startsWith('⚒ Look for bugs ')).toBe(true)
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
  expect([card!.text.includes('npm test'), card!.text.includes('▲ Failed')]).toEqual([true, true])
  await point('leave', 0)
  await clock.settle()
  expect(await cardIn($, beside('terminal'))).toBe(null)

  // Stopped by Esc, there is no end to hear, and an agent may work on. So the turn says it.
  await append($, 'response', [call('d', 'Bash', { command: 'sleep 99' })])
  expect((await holds()).calls).toBe('Bash sleep 99')
  await $.turn.complete({ turnId: 't', reason: 'answer', text: '', agentId: 'agent-1' } as never)
  expect((await holds()).calls).toBe('Bash sleep 99')
  await $.turn.complete({ turnId: 't', reason: 'aborted', text: '' } as never)
  expect(await doing()).toBe('■ Stopped|│|npm test failed')
  // The next one starts anew. Without a word about its end, being idle is one.
  await $.turn.start({ turnId: 'u', text: 'hi' } as never)
  expect([await doing(), (await holds()).isOver]).toEqual(['', false])
  await state($, 'idle')
  expect([await doing(), (await holds()).isOver]).toEqual(['✓ Done', true])

  // To say no is no failure, and ends the turn, unless Claude goes on.
  const no = (id: string, content: unknown): object => ({ type: 'tool_result', tool_use_id: id, is_error: true, content })
  for (const [content, more, says] of [
    ["The user doesn't want to proceed with this tool use. STOP", null, '■ Stopped'],
    [[{ type: 'text', text: "The user doesn't want to take this action right now." }], null, '■ Stopped'],
    ["The user doesn't want to proceed with this tool use. STOP", { type: 'text', text: 'All right.' }, '✓ Done'],
    ['exit code 1', null, '✓ Done|│|Edit n.ts failed'],
  ] as const) {
    await $.turn.start({ turnId: 'n', text: 'hi' } as never)
    await append($, 'response', [call('n', 'Edit', { file_path: '/n.ts' })])
    await append($, 'tool-result', [no('n', content)])
    if (more !== null) await append($, 'response', [more])
    await $.turn.complete({ turnId: 'n', reason: 'answer', text: '' } as never)
    expect([content, await doing()]).toEqual([content, says])
  }

  // A reload in the middle of a turn does not hear its end.
  await append($, 'response', [call('h', 'Bash', { command: 'sleep 1' })])
  expect((await holds()).calls).toBe('Bash sleep 1')
  for (const [status, isOver] of [['busy', false], ['idle', true]] as const) {
    now = status
    await $.session.start(start)
    expect([status, (await holds()).isOver]).toEqual([status, isOver])
  }

  // All at once, and still one after the other.
  await Promise.all(['e', 'f', 'g'].flatMap(id => [append($, 'response', [call(id, 'Edit', { file_path: `/${id}.ts` })]), append($, 'tool-result', [answer(id)])]))
  expect(await doing()).toBe('Changed g.ts, f.ts, e.ts')
  await ui.unmount()
  await line.unmount()
})

test('a command tells its start and its end, and an agent\'s own is none of it', async ($, on) => {
  let finish = (_: object): void => undefined
  on('tool.run', () => new Promise(resolve => (finish = resolve)) as never)
  const { ui, clock, line } = await below($, on, `${MODEL}  ${FIVE}\n${DOING}`)
  const now = async (): Promise<unknown[]> => {
    await clock.settle()
    const busy = ((await ui.findAll({ type: 'Client' })) as unknown as { props: { props: { busy?: Busy } } }[]).map(({ props }) => props.props.busy).find(one => one !== undefined)
    return (busy?.now ?? []).map(({ ranAt, tookMs, before }) => [ranAt !== null, tookMs, before])
  }
  const run = (id: string, more = {}): Promise<unknown> => $.tool.run({ tool: 'Bash', tool_use_id: id, command: 'npm test', ...more } as never)
  await append($, 'response', [call('a', 'Bash', { command: 'npm test' })])
  expect(await now()).toEqual([[false, null, null]])
  for (const [id, more, result, is, next] of [
    ['a', {}, {}, 4000, 4000],
    // In the background, asked for or not, it says nothing of its time.
    ['b', { run_in_background: true }, {}, null, 4000],
    ['c', {}, { backgroundTaskId: 'x' }, null, 4000],
  ] as const) {
    const done = run(id, more)
    expect((await now()).map(one => (one as unknown[])[0])).toEqual([true])
    await clock.advance(4000)
    finish({ result })
    expect(await done).toEqual({ result })
    expect((await now()).map(one => (one as unknown[])[1])).toEqual([is])
    await append($, 'tool-result', [answer(id)])
    await append($, 'response', [call(`${id}2`, 'Bash', { command: 'npm test' })])
    expect(await now()).toEqual([[false, null, next]])
    await append($, 'tool-result', [answer(`${id}2`)])
  }
  const other = run('z', { agentId: 'agent-1' })
  expect(await now()).toEqual([])
  finish({ result: {} })
  await other
  await ui.unmount()
  await line.unmount()
})

test('a very long command is looked through at once', () => {
  const from = performance.now()
  for (const letter of ['a', '-', ' ', '"', 'token']) expect(aboutOf({ command: `x ${letter.repeat(40_000)}` }).length <= 30).toBe(true)
  for (const letter of ['a', '-', ' ']) started(IDLE, { id: 'a', tool: 'Bash', input: { command: `x ${letter.repeat(40_000)}` } }, T)
  expect(performance.now() - from < 1000).toBe(true)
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
  ] as const) expect([conf, isSet(conf, 'show_activity')]).toEqual([conf, is])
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

test('every limit is in one place at any width, as a bar or in words, also with the model beside it', async ($, on) => {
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
    const { bars } = fitting(readAll(props.props.gauges, T), props.props.columns)
    const words = (await wordsAbove(other)).join('|')
    expect([bodyColumns, ...(['five_hour', 'seven_day'] as const).map((kind, i) => Number(bars.some(({ bar }) => bar.kind === kind)) + Number(words.includes(['5hr', 'wk'][i]!)))]).toEqual([bodyColumns, 1, 1])
    seen.add(`${bars.length} ${bodyColumns - props.props.columns}`)
    await other.unmount()
  }
  // One bar and two, and nothing, the model alone or more on their left.
  expect([...seen].sort()).toEqual(['1 0', '2 0', '2 19', '2 8'])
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
