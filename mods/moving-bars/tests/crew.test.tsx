// The agents: their place in the row, the card over it, and the panel's tab.

import { expect, test } from 'claude-code/testing'

import { begun, hushed, IDLE, rowAt, started } from '../hooks/busy'
import { cellsIn } from '../hooks/cells'
import { changed, isListHidden } from '../hooks/conf'
import { crewCard } from '../hooks/crew'
import { DEFAULT_LOOK } from '../hooks/theme'
import type { Helper } from '../types'
import { agentList, agentText, answered, band, beside, cardIn, listed, pane, paned, row, S, start, T, wordsIn, worker } from './lab'
import type { Panel, Point, Ui } from './lab'

const helper = (about: string, more: Partial<Helper> = {}): Helper => ({ id: about, about, at: T, isListed: true, status: 'running', doing: 'Reads the parser', type: 'Explore', model: 'Haiku', tokens: 75_300, window: 200_000, usd: 0.034, ...more })
const textsOf = (list: Helper[]) => crewCard(list, 0, 110, T + 9 * S)

test('the card of one agent says all about it, and leaves out what nobody knows', () => {
  const card = textsOf([helper('Look for bugs')])!
  expect([card.title, card.percent, ...card.lines.map(({ text }) => text)]).toEqual(['Look for bugs', '9s', 'Reads the parser', 'Explore · Haiku', '75k of 200k tokens · $0.03', 'Click for more'])
  const bare = textsOf([{ about: 'x', at: T, isListed: false }])!
  expect([bare.title, ...bare.lines.map(({ text }) => text)]).toEqual(['x', 'Click for more'])
  // Its first words are what it was started for, and are not told twice.
  expect(textsOf([helper('x', { doing: 'x', usd: null, window: 0 })])!.lines.map(({ text }) => text)).toEqual(['Explore · Haiku', '75k tokens', 'Click for more'])
})

test('the card of several has a line each, counts the rest, and leaves out the ones that are over', () => {
  const lines = (n: number) => textsOf(Array.from({ length: n }, (_, i) => helper(`Agent ${i + 1} ${'long '.repeat(12)}`)))!
  expect([2, 4, 5, 9].map(n => [lines(n).title, lines(n).lines.length, lines(n).lines.at(-2)!.text.startsWith('and ')])).toEqual([['2 agents', 3, false], ['4 agents', 5, false], ['5 agents', 5, true], ['9 agents', 5, true]])
  expect(lines(9).lines.at(-2)!.text).toBe('and 6 more')
  expect(lines(9).lines.every(({ text }) => cellsIn(text) <= 36)).toBe(true)
  expect([textsOf([helper('a'), helper('b', { status: 'completed' })])!.title, textsOf([helper('b', { status: 'failed' })])]).toEqual(['a', null])
})

test('the place to point at is where the agents stand, at every width', () => {
  const read = started(begun(IDLE, T), { id: 'r', tool: 'WebFetch', input: { url: 'https://x.y' } }, T)
  const asked = started(begun(IDLE, T), { id: 'a', tool: 'Agent', input: { description: 'Look' } }, T)
  const at = (busy: typeof read, columns: number, helpers: Helper[], hasEmoji = false): string | null => {
    const { runs, agents } = rowAt({ busy, helpers, todo: '', warmth: null, columns, look: DEFAULT_LOOK, hasCounts: true, hasEmoji, isPlain: false, isStill: true }, T + 9 * S)
    const cells = [...runs.map(({ text }) => text).join('')].flatMap(one => [one, ...Array<string>(cellsIn(one) - 1).fill('')])
    return agents === null ? null : cells.slice(agents.from, agents.to).join('')
  }
  const two = [helper('a'), helper('b')]
  expect([at(read, 120, two), at(read, 120, two, true), at(read, 120, two.map(one => ({ ...one, isListed: false }))), at(read, 120, [])]).toEqual(['⚒ 2 agents', '🤖 2 agents', '⚒ 2 agents 9s', null])
  // While Claude only waits for it, those words are the place.
  expect(at(asked, 120, [helper('Look')])!.includes('Waiting for the agent 9s')).toBe(true)
  for (let columns = 120; columns > 10; columns -= 1) expect([null, '⚒ 2 agents'].includes(at(read, columns, two))).toBe(true)
})

test('a click on the agents opens their tab, where one can open the chat of each', async ($, on) => {
  const { was, clock } = paned(on)
  const all = [listed('a1', { startTime: Date.now() - 25 * S, label: `Reads the parser ${'word '.repeat(200)}` }), listed('a2', { description: 'Old one', label: 'Old one', status: 'completed' }), listed('a3', { parentId: 'a1', description: 'One of its own' })]
  const views: unknown[] = []
  let deny: string | undefined
  on('agent.list', () => ({ value: all }) as never)
  on('agent.spawn', () => ({ model: 'x' }) as never)
  on('ui.view', (_, e) => (views.push((e as { agentId?: string }).agentId ?? 'main'), { value: deny === undefined ? {} : { deny } }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  await $.session.start(start)
  await clock.settle()
  await $.turn.start({ turnId: 't' } as never)
  await $.agent.spawn({ description: 'x', prompt: 'x', subagentType: 'x' } as never)
  await clock.settle()
  const ui = (await $.ui.mount(band('terminal'))) as never as Ui & Point & { unmount: () => Promise<void> }
  const whole = ((await ui.findAll({ type: 'Text', in: 'activity' } as never)) as { text: string }[]).map(one => one.text).join('')
  expect(whole.includes('⚒ 1 agent')).toBe(true)
  const x = whole.indexOf('⚒') + 2
  const act = async (type: string, at = x, button = 'left'): Promise<void> => {
    await ui.pointer({ type, x: at, y: 0, button, in: 'activity' })
    await clock.settle()
  }
  await act('move')
  const card = (await cardIn($, beside('terminal')))!.text
  expect(['Count files slowly', 'Reads the parser', 'Click for more'].every(one => card.includes(one))).toBe(true)
  await act('down', x, 'right')
  expect(was.open).toBe(false)
  await act('down')
  expect([was.open, await cardIn($, beside('terminal'))]).toEqual([true, null])

  const panel = (await $.ui.mount(pane('terminal'))) as never as Panel
  const words = await wordsIn(panel)
  expect(['Count files slowly', 'Reads the parser', 'general-purpose · Haiku', '75k of 200k tokens · $0.03', 'Old one', 'Done'].every(one => words.includes(one))).toBe(true)
  expect(words.includes('One of its own')).toBe(false)
  // Its own words may be long, and are cut.
  expect(words.split('|').every(one => cellsIn(one) <= 160)).toBe(true)
  await panel.press({ key: 'open-a1' })
  await clock.settle()
  expect([views, was.toasts.length]).toEqual([['a1'], 0])
  deny = 'gone'
  await panel.press({ key: 'open-a2' })
  await clock.settle()
  expect([views, was.toasts.length]).toEqual([['a1', 'a2'], 1])
  await panel.unmount()
  // With one in view it says who hears what is typed, and how to get back.
  deny = undefined
  const viewing = (await $.ui.mount(pane('terminal', { view: { agentId: 'a1' } }))) as never as Panel
  expect((await wordsIn(viewing)).includes('What you type now goes to that agent')).toBe(true)
  await viewing.press({ key: 'agent-back' })
  await clock.settle()
  expect(views.at(-1)).toBe('main')
  await viewing.unmount()
  await answered($)
  await ui.unmount()
})

test('/bars agents opens the tab, also with nobody at work', async ($, on) => {
  const { was, clock } = paned(on)
  on('agent.list', () => ({ value: [] }) as never)
  await $.session.start(start)
  await clock.settle()
  const says = async (args: string): Promise<string | undefined> => ((await $.command.run({ command: 'bars', args } as never)) as { text?: string }).text
  await says('panel')
  // From another tab it goes there, and only the second time it closes.
  expect([await says('agents'), was.open]).toEqual(['Panel opened. /bars agents closes it.', true])
  const panel = (await $.ui.mount(pane('terminal'))) as never as Panel
  expect((await wordsIn(panel)).includes('No agents at work.')).toBe(true)
  await panel.unmount()
  expect([await says('agents'), was.open]).toEqual(['Panel closed.', false])
})

test('the agents are looked at again while their tab is open, and a list that comes late or not at all takes nobody away', async ($, on) => {
  const { clock } = paned(on)
  const one = (id: string, more = {}): object => listed(id, { startTime: Date.now(), ...more })
  let answer: () => Promise<object[]> = async () => [one('old', { status: 'completed', description: 'Check TOKEN=abc123 now', label: 'x' })]
  on('agent.list', (async () => ({ value: await answer() })) as never)
  on('agent.spawn', () => ({ model: 'x' }) as never)
  await $.session.start(start)
  await clock.settle()
  const says = async (): Promise<string> => {
    const panel = (await $.ui.mount(pane('terminal'))) as never as Panel
    const words = await wordsIn(panel)
    await panel.unmount()
    return words
  }
  const spawn = async (): Promise<void> => {
    await $.agent.spawn({ description: 'x', prompt: 'x', subagentType: 'x' } as never)
    await clock.settle()
  }
  await $.command.run({ command: 'bars', args: 'agents' } as never)
  await clock.settle()
  // A secret in what it was started for is no more told than one in a command.
  expect([(await says()).includes('Check TOKEN='), (await says()).includes('abc123')]).toEqual([true, false])
  // One that started and one that is gone, with no word of either.
  answer = async () => [one('new', { description: 'A new one' })]
  await clock.advance(5000)
  await clock.settle()
  expect([(await says()).includes('A new one'), (await says()).includes('Check')]).toEqual([true, false])
  // No answer.
  answer = async () => {
    throw new Error('no')
  }
  await clock.advance(5000)
  await clock.settle()
  expect((await says()).includes('A new one')).toBe(true)
  // An older look that ends after a newer one.
  let late: (all: object[]) => void = () => undefined
  answer = () => new Promise(done => (late = done))
  await clock.advance(5000)
  answer = async () => Array.from({ length: 23 }, (_, i) => one(`n${i}`, { description: `Number ${i}.` }))
  await spawn()
  late([])
  await clock.settle()
  // All that work are told, however many.
  expect([(await says()).includes('Number 0.'), (await says()).includes('Number 22.')]).toEqual([true, true])
})

test('with no answer it asks again, though it knows of nobody yet, but not for ever', async ($, on) => {
  const { clock } = paned(on)
  let asked = 0
  let isBroken = true
  on('agent.list', (() => {
    asked += 1
    if (isBroken) throw new Error('no')
    return { value: [listed('a1', { startTime: Date.now(), description: 'A late one' })] }
  }) as never)
  on('agent.spawn', () => ({ model: 'x' }) as never)
  await $.session.start(start)
  await clock.settle()
  const spawn = async (): Promise<void> => {
    await $.agent.spawn({ description: 'x', prompt: 'x', subagentType: 'x' } as never)
    await clock.settle()
  }
  const pass = async (times: number): Promise<void> => {
    for (let i = 0; i < times; i += 1) {
      await clock.advance(5000)
      await clock.settle()
    }
  }
  await spawn()
  await pass(8)
  const after = asked
  await pass(4)
  expect([asked - after, asked < 9]).toEqual([0, true])
  isBroken = false
  await spawn()
  const panel = (await $.ui.mount(pane('terminal'))) as never as Panel
  await $.command.run({ command: 'bars', args: 'agents' } as never)
  await clock.settle()
  expect((await wordsIn(panel)).includes('A late one')).toBe(true)
  await panel.unmount()
})

test('once all are over the row says so, and one can still point there', () => {
  const over = (status: string, about = status): Helper => helper(about, { status, ended: T })
  const says = (...helpers: Helper[]): string => row(begun(IDLE, T), 9, 120, { helpers, isStill: true }).split('|│|').at(-1)!
  expect([says(over('completed'), over('completed')), says(over('completed')), says(over('failed')), says(over('completed'), over('completed'), over('failed'), over('killed'))]).toEqual(['⚒ 2 agents done', '⚒ 1 agent done', '⚒ 1 agent failed', '⚒ 4 agents: 2 done, 1 failed, 1 stopped'])
  // Not while others work, and not one that was over all along.
  expect([says(over('completed'), helper('x')), says(helper('x', { status: 'completed' }))]).toEqual(['⚒ 1 agent', '⠋ Thinking'])
  const card = textsOf([over('completed', 'Look'), over('failed', 'Read')])!
  expect([card.title, ...card.lines.map(({ text }) => text.replace(/ {2,}/g, '|'))]).toEqual(['2 agents', 'Look|Done', 'Read|Failed', 'Click for more'])
  expect([textsOf([over('completed', 'Look')])!.percent, textsOf([over('completed', 'Look')])!.lines[0]!.text]).toEqual(['Done', 'Explore · Haiku'])
})

test('that they are done stands there until the next message of the person, whatever Claude Code tells itself meanwhile', async ($, on) => {
  const { clock } = paned(on)
  let all: object[] = [listed('a1', { startTime: Date.now() }), listed('old', { status: 'completed' })]
  on('agent.list', () => ({ value: all }) as never)
  on('agent.spawn', () => ({ model: 'x' }) as never)
  on('agent.report', (_, e) => ({ text: (e as { text: string }).text }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }) as never)
  on('prompt.submit', (_, e) => ({ text: (e as { text: string }).text }) as never)
  await $.session.start(start)
  await clock.settle()
  await $.turn.start({ turnId: 't' } as never)
  await $.agent.spawn({ description: 'x', prompt: 'x', subagentType: 'x' } as never)
  await clock.settle()
  const ui = (await $.ui.mount(band('terminal'))) as never as Ui & { unmount: () => Promise<void> }
  const says = async (): Promise<string> => /⚒ \d agents?(?: done)?/.exec(((await ui.findAll({ type: 'Text', in: 'activity' } as never)) as { text: string }[]).map(one => one.text).join(''))?.[0] ?? ''
  const send = async (kind: string): Promise<void> => {
    await $.prompt.submit({ text: 'x', wait: false, origin: { kind } } as never)
    await clock.settle()
  }
  expect(await says()).toBe('⚒ 1 agent')
  all = [listed('a1', { status: 'completed' }), listed('old', { status: 'completed' })]
  await $.agent.report({ agentId: 'a1', text: 'x' } as never)
  await clock.advance(400)
  await clock.settle()
  expect(await says()).toBe('⚒ 1 agent done')
  await send('task-notification')
  await $.turn.start({ turnId: 't2' } as never)
  await clock.settle()
  expect(await says()).toBe('⚒ 1 agent done')
  // Claude Code drops it. It is still told, but has no chat to open.
  all = []
  await $.command.run({ command: 'bars', args: 'agents' } as never)
  await clock.settle()
  const panel = (await $.ui.mount(pane('terminal'))) as never as Panel
  expect([await says(), (await wordsIn(panel)).includes('Count files slowly'), await panel.find({ key: 'open-a1' }) ?? null]).toEqual(['⚒ 1 agent done', true, null])
  await panel.unmount()
  await send('composer')
  expect(await says()).toBe('')
  await ui.unmount()
})

test('one that worked the longest is still told when many others ended before it', async ($, on) => {
  const { clock } = paned(on)
  const all = (status: string): object[] => [listed('long', { startTime: 1, description: 'The long one', status: status === 'completed' ? 'failed' : status }), ...Array.from({ length: 25 }, (_, i) => listed(`s${i}`, { startTime: 100 + i, status }))]
  let now = all('running')
  on('agent.list', () => ({ value: now }) as never)
  await $.session.start(start)
  await clock.settle()
  await $.command.run({ command: 'bars', args: 'agents' } as never)
  await clock.settle()
  now = all('completed')
  await clock.advance(5000)
  await clock.settle()
  const panel = (await $.ui.mount(pane('terminal'))) as never as Panel
  expect((await wordsIn(panel)).includes('The long one|Failed')).toBe(true)
  await panel.unmount()
})

test("Claude Code's list of agents can be hidden, but only while the row above tells of them", async ($, on) => {
  const off = changed('', { bars_agent_list: false })
  expect([isListHidden('', true), isListHidden(off, true), isListHidden(changed(off, { show_activity: false }), true), isListHidden(changed(off, { bars_under: true }), true), isListHidden(changed(off, { bars_under: true }), false)]).toEqual([false, true, false, false, true])
  const hidden: unknown[] = []
  on('ui.render', { component: 'AgentRow' }, (_, e, next) => (hidden.push((e.props as { isHidden: boolean }).isHidden), next(e)))
  on('turn.start', (_, e) => ({ turnId: e.turnId }) as never)
  const { rowOf } = await agentList($, on, { conf: 'bars_agent_list=false\n' })
  // No row above yet, so the list stays.
  expect(await rowOf(0)).toContain('Count files slowly')
  expect(hidden).toEqual([])
  await $.turn.start({ turnId: 't' } as never)
  const ui = await $.ui.mount(band('terminal'))
  await rowOf(0)
  expect(hidden).toEqual([true])
  await ui.unmount()
  // Put away with the [-], or with no room for the row, the list is there again.
  for (const more of [{ isCollapsed: true }, { maxRows: 1 }]) {
    const other = await $.ui.mount(band('terminal', more))
    await rowOf(0)
    await other.unmount()
  }
  expect(hidden).toEqual([true])
})

test('a very long name full of such words is looked through at once, and an agent\'s own row hides a password too', () => {
  for (const one of ['--key-', 'secret_key_', 'key', '-', 'token ', 'key=']) {
    const from = performance.now()
    hushed(one.repeat(4000))
    expect([one, performance.now() - from < 200]).toEqual([one, true])
  }
  expect(agentText(worker({ label: 'Running PGPASSWORD=hunter2 psql' }))).toMatch(/PGPASSWORD=\*\*\* psql/)
})

test('many agents that report at once are looked at once, and the row is handed only so much of them', async ($, on) => {
  const { clock } = paned(on)
  let asked = 0
  let status = 'running'
  on('agent.list', () => ((asked += 1), { value: Array.from({ length: 400 }, (_, i) => listed(`a${i}`, { status, startTime: Date.now(), description: 'long '.repeat(15) })) }) as never)
  on('agent.report', (_, e) => ({ text: (e as { text: string }).text }) as never)
  await $.session.start(start)
  await clock.settle()
  status = 'completed'
  asked = 0
  for (let i = 0; i < 50; i += 1) await $.agent.report({ agentId: `a${i}`, text: 'x' } as never)
  await clock.advance(400)
  await clock.settle()
  expect(asked).toBe(1)
})

test('the little wheel only takes its time while it shows', () => {
  const at = (helpers: Helper[]): boolean => rowAt({ busy: begun(IDLE, T), helpers, todo: '', warmth: null, columns: 120, look: DEFAULT_LOOK, hasCounts: false, isPlain: false, isStill: false }, T + S).isTurning
  expect([at([]), at([helper('Look for bugs', { isListed: false })])]).toEqual([true, false])
})
