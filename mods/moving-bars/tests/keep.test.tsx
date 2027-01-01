import { expect, mock, test } from 'claude-code/testing'
import { begun, IDLE, stopped } from '../hooks/busy'
import { blockIn, changed, CHOICES, chosenIn } from '../hooks/conf'
import { ASKS, followed, isDue, keepMsIn, keptTill, nudged, TRIES } from '../hooks/keep'
import type { Keeping, Limit, Warmth } from '../types'
import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { append, band, call, engine, HOUR, row, S, start, state, T, tabbed } from './lab'
import type { Ui } from './lab'

const MIN = 60 * S
const WARM: Warmth = { until: T + HOUR, keeps: HOUR, tokens: 170_000 }
const known = (more: { warm?: Warmth | null; keeping?: Keeping | null; hours?: number; limits?: Limit[] } = {}) => ({ warm: more.warm === undefined ? WARM : more.warm, keeping: more.keeping ?? null, ms: (more.hours ?? 2) * HOUR, limits: more.limits ?? [] })
const cheap = { isAnswered: true, usage: { cache_read_input_tokens: 169_000 } }

// ---- When ----

test('only the three times switch it on', () => {
  expect(['', 'bars_keep_warm=off', 'bars_keep_warm=2', 'bars_keep_warm="4"', 'bars_keep_warm=8', 'bars_keep_warm=3', 'bars_keep_warm=true', 'bars_keep_warm=', '# bars_keep_warm=4', 'bars_keep_warm=constructor', 'echo bars_keep_warm=8', 'bars_keep_warm="4"0', '# bars_keep_warm=8\nbars_keep_warm=4 # h'].map(keepMsIn)).toEqual([0, 0, 2 * HOUR, 4 * HOUR, 8 * HOUR, 0, 0, 0, 0, 0, 0, 0, 4 * HOUR])
  const choice = CHOICES.find(({ key }) => key === 'keep')!
  const four = changed('', {}, undefined, { key: 'keep', value: '4' })
  expect([chosenIn('', choice), chosenIn('bars_keep_warm=3', choice), blockIn(four), chosenIn(four, choice), changed(four, {}, undefined, { key: 'keep', value: 'off' })]).toEqual(['off', 'off', 'bars_keep_warm=4\n', '4', ''])
})

test('a nudge comes in the last five minutes, and never when it may be too late', () => {
  const at = (left: number, more = {}): boolean => isDue(known(more), T + HOUR - left)
  expect([HOUR, 5 * MIN + 1, 5 * MIN, MIN, 31 * S, 30 * S, 0, -MIN].map(left => at(left))).toEqual([false, false, true, true, true, false, false, false])
  // Off, a small chat, one of an unknown size, and servers that keep it for five minutes only.
  expect([{ hours: 0 }, { warm: { ...WARM, tokens: 19_999 } }, { warm: null }, { warm: { ...WARM, keeps: 5 * MIN } }].map(more => at(MIN, more))).toEqual([false, false, false, false])
  // A limit that is nearly used up is for the person's own work, until it starts anew.
  const limit = (used: number, resetAt = T + 5 * HOUR): Limit => ({ kind: 'five_hour', used, resetAt, at: T })
  expect([[limit(89)], [limit(90)], [limit(99, T)]].map(limits => at(MIN, { limits }))).toEqual([true, false, true])
})

test('it goes on for as long as was picked after the chat was used last, and a message starts that anew', () => {
  const nudges = (hours: number): [number, number] => {
    let [warm, keeping, count] = [WARM, null as Keeping | null, 0]
    for (let now = T; now < T + 24 * HOUR; now += MIN) {
      if (!isDue(known({ warm, keeping, hours }), now)) continue
      const after = { ...warm, until: now + HOUR }
      keeping = nudged(warm, keeping, cheap, after, now)
      warm = after
      count += 1
    }
    return [count, (warm.until - T) / MIN]
  }
  expect([2, 4, 8].map(nudges)).toEqual([[2, 170], [4, 280], [8, 500]])
  const once = nudged(WARM, null, cheap, { ...WARM, until: T + 115 * MIN }, T + 55 * MIN)
  expect(once).toEqual({ from: T, until: T + 115 * MIN, fails: 0, isOver: false })
  const later = { ...WARM, until: T + 3 * HOUR }
  expect([keptTill(known({ warm: { ...WARM, until: T + 115 * MIN }, keeping: once }), T + HOUR), keptTill(known({ warm: later, keeping: once }), T + 2 * HOUR), followed(later, { ...once, isOver: true }).isOver]).toEqual([T + 2 * HOUR, T + 4 * HOUR, false])
})

test('a nudge that did not help is the last one, and one that failed is tried three times', () => {
  const after = { ...WARM, until: T + 115 * MIN }
  const over = (reply: Parameters<typeof nudged>[2], is: Warmth | null = after): boolean => nudged(WARM, null, reply, is, T + 55 * MIN).isOver
  expect([over(cheap), over({ isAnswered: true, usage: { cache_read_input_tokens: 26_000 } }), over({ isAnswered: true, usage: { input_tokens: 46_298, cache_read_input_tokens: 159_488, cache_creation_input_tokens: 34_468 } }), over(cheap, WARM), over(cheap, null), over({ isAnswered: false, reason: 'nothing-to-fork' }, WARM)]).toEqual([false, true, true, true, true, true])
  // Without an answer: paid for in full is the last one too, and an end that moved is no use of the chat.
  expect(over({ isAnswered: false, reason: 'empty-reply', usage: { cache_read_input_tokens: 9 } })).toBe(true)
  expect(nudged(WARM, null, { isAnswered: false, reason: 'empty-reply', usage: cheap.usage }, after, T + 55 * MIN)).toEqual({ from: T, until: after.until, fails: 1, isOver: false })
  // Where nobody says what became of the end, what is heard of it later is still that nudge's.
  const blind = nudged(WARM, null, cheap, null, T + 55 * MIN + 900)
  expect([blind.isOver, followed(after, blind).isOver, followed({ ...WARM, until: T + 120 * MIN }, blind).isOver]).toEqual([true, true, false])
  let keeping: Keeping | null = null
  const tried: boolean[] = []
  for (let i = 0; i < TRIES; i += 1) tried.push((keeping = nudged(WARM, keeping, { isAnswered: false, reason: 'api-error' }, WARM, T + 55 * MIN)).isOver)
  expect([tried, keptTill(known({ keeping }), T)]).toEqual([[false, false, true], null])
  expect(nudged(WARM, { from: T, until: WARM.until, fails: 2, isOver: false }, cheap, after, T + 55 * MIN).fails).toBe(0)
})

test('the row tells until when the chat is kept warm, and then a short time left is no alarm', () => {
  const done = stopped(begun(IDLE, T), T + S)
  const kept = T + 4 * HOUR
  const clock = new Date(kept)
  const time = [clock.getHours(), clock.getMinutes()].map(n => `${n}`.padStart(2, '0')).join(':')
  const at = (columns: number, more = {}): string => row(done, 100, columns, { warmth: { ...WARM, kept, ...more } }).split('│|').at(-1)!
  expect([150, 100, 60].map(columns => at(columns))).toEqual([`● Warm 58m, kept till ${time}`, '● Warm 58m, kept', '● Warm 58m'])
  expect(row(done, 9999, 150, { warmth: { ...WARM, kept } })).toMatch(/Cold/)
  // Too late for a nudge, so nothing is promised any more.
  expect([31 * S, 30 * S].map(left => keptTill(known(), T + HOUR - left))).toEqual([T + 2 * HOUR, null])
})

// ---- In a chat ----

type Given = { limit?: object; model?: () => string; conf?: string; status?: () => string; isInteractive?: boolean; reply?: () => object; five?: number; kept?: Record<string, unknown>; isMoved?: boolean }
async function chat($: Engine, on: On, { conf = 'bars_keep_warm=2\n', status = () => 'idle', isInteractive = true, reply = () => cheap, five = 42, kept = {}, isMoved = true, limit, model }: Given = {}) {
  const asked: object[] = []
  const cache = { isWarm: true, expiresAt: 0, ttl: '1h', recacheTokens: 170_000 }
  on('session.info', () => ({ value: { state: { status: status() } } }) as never)
  on('agent.list', () => ({ value: [] }) as never)
  on('ui.panes', () => ({ value: [] }) as never)
  let at = Date.now()
  const now = (): number => at
  on('store.get', (_, e) => ({ value: kept[(e as unknown as { key: string }).key] }) as never)
  on('store.set', (_, e) => {
    const { key, value } = e as unknown as { key: string; value: unknown }
    kept[key] ??= value
    return { value: { isSet: true, version: 1 } } as never
  })
  const clock = engine(on, { conf, five, kept: null, cache: () => ({ ...cache }), ...(model && { model }), ...(limit && { limit }), clock: mock.clock(on, { now: at }) })
  on('model.fork', async (_, e) => {
    asked.push(e)
    const value = (await reply()) as { isAnswered: boolean }
    if (value.isAnswered && isMoved) cache.expiresAt = now() + HOUR
    return { value } as never
  })
  // Used last 53 minutes ago, so that no test has to sit through them.
  cache.expiresAt = now() + 7 * MIN
  await $.session.start({ ...start, isInteractive } as never)
  await clock.settle()
  const wait = async (minutes: number): Promise<number> => {
    for (let i = 0; i < minutes; i += 1) {
      at += MIN
      await clock.advance(MIN)
      await clock.settle()
    }
    return asked.length
  }
  /** What the row is told of it. */
  const told = async (): Promise<Warmth | undefined> => {
    await append($, 'response', [call('a', 'Bash', { command: 'ls' })])
    const ui = (await $.ui.mount(band('terminal'))) as never as Ui & { unmount: () => Promise<void> }
    await clock.settle()
    const is = ((await ui.findAll({ type: 'Client' })) as unknown as { props: { props: { warmth?: Warmth } } }[]).map(({ props }) => props.props.warmth).find(one => one !== undefined)
    await ui.unmount()
    return is ?? undefined
  }
  return { asked, cache, wait, now, told }
}

test('an open chat is nudged about once an hour, for as long as was picked', async ($, on) => {
  const { asked, cache, wait, now } = await chat($, on)
  expect([await wait(1), await wait(2), await wait(53), await wait(3)]).toEqual([0, 1, 1, 2])
  // No `effort`: another one than the chat's can cost the whole chat anew.
  expect(asked[0]).toEqual({ prompt: ASKS })
  // The person came back: it starts anew.
  cache.expiresAt = now() + 7 * MIN
  await $.session.measure({ context: { window: 0 }, rateLimits: [], promptCache: { ...cache }, changed: ['promptCache'] } as never)
  expect([await wait(1), await wait(2)]).toEqual([2, 3])
})

test('not as it comes', async ($, on) => {
  const { wait } = await chat($, on, { conf: '' })
  expect(await wait(8)).toBe(0)
})
test('not with the bars off', async ($, on) => {
  const { wait } = await chat($, on, { kept: { mode: 'off' } })
  expect(await wait(8)).toBe(0)
})
test('not in a chat that a program runs', async ($, on) => {
  const { wait } = await chat($, on, { isInteractive: false })
  expect(await wait(8)).toBe(0)
})
test('not with a limit nearly used up', async ($, on) => {
  const { wait } = await chat($, on, { five: 90 })
  expect(await wait(8)).toBe(0)
})

test('not when another chat has switched the bars off just now', async ($, on) => {
  const kept: Record<string, unknown> = {}
  const { wait } = await chat($, on, { kept })
  expect(await wait(1)).toBe(0)
  // Even between this minute's look at the other chats and the nudge.
  Object.defineProperty(kept, 'limits', { get: () => void (kept.mode = 'off'), set: () => undefined })
  expect(await wait(7)).toBe(0)
})
test('not with a limit that has no bar here and is nearly used up', async ($, on) => {
  const { wait, told } = await chat($, on, { limit: { kind: 'spend_limit', percentUsed: 99 } })
  // And the row promises nothing.
  expect([(await told())?.kept, await wait(8)]).toEqual([undefined, 0])
})
test('a limit whose window is over holds nothing back', async ($, on) => {
  const { wait } = await chat($, on, { limit: { kind: 'five_hour', percentUsed: 99, resetsAt: new Date(Date.now() - MIN).toISOString() } })
  expect(await wait(4)).toBe(1)
})
test('not after another model was picked', async ($, on) => {
  let model = 'opus'
  on('turn.complete', () => ({ text: '' }) as never)
  const { wait, told } = await chat($, on, { model: () => model })
  await $.turn.complete({ turnId: 't', reason: 'answer', text: '' } as never)
  expect([await wait(1), (await told())?.kept !== undefined]).toEqual([0, true])
  model = 'haiku'
  expect((await told())?.kept).toBe(undefined)
  expect(await wait(7)).toBe(0)
})
test('a message that comes during a nudge starts the hours anew', async ($, on) => {
  on('turn.start', (_, e) => ({ turnId: e.turnId }) as never)
  const { wait } = await chat($, on, {
    reply: async () => {
      await $.turn.start({ turnId: 'u', text: 'hi' } as never)
      return { isAnswered: true, usage: { cache_read_input_tokens: 9 } }
    },
  })
  // That one read nothing from the cache, which says nothing of the new message's chat.
  expect([await wait(3), await wait(57)]).toEqual([1, 2])
})

test('the clock is known while Claude waits for the person in the middle of a turn', async ($, on) => {
  let cache: object | undefined
  on('session.info', () => ({ value: { state: { status: 'waiting' } } }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }) as never)
  const clock = engine(on, { conf: 'bars_keep_warm=2\n', cache: () => cache })
  await $.session.start(start)
  await clock.settle()
  const ui = (await $.ui.mount(band('terminal'))) as never as Ui & { unmount: () => Promise<void> }
  await $.turn.start({ turnId: 'u', text: 'hi' } as never)
  await append($, 'response', [call('a', 'Bash', { command: 'ls' })])
  const known = async (): Promise<unknown> => {
    await clock.settle()
    return ((await ui.findAll({ type: 'Client' })) as unknown as { props: { props: { warmth?: unknown } } }[]).map(({ props }) => props.props.warmth).find(one => one !== undefined)
  }
  expect(await known()).toBe(null)
  cache = { isWarm: true, expiresAt: T + HOUR, ttl: '1h', recacheTokens: 170_000 }
  await state($, 'waiting')
  // Nothing of being kept: it can't be, until the person has answered.
  expect(await known()).toEqual(WARM)
  await ui.unmount()
})

test('nothing is asked while Claude works or waits for the person, and once it is done it is', async ($, on) => {
  let status = 'busy'
  const { wait } = await chat($, on, { status: () => status })
  expect(await wait(3)).toBe(0)
  status = 'waiting'
  expect(await wait(1)).toBe(0)
  status = 'idle'
  expect(await wait(1)).toBe(1)
})

test('a computer that slept through the end asks nothing', async ($, on) => {
  const { cache, wait, now } = await chat($, on)
  await wait(1)
  // The chat went cold meanwhile, which the mod has not heard yet.
  cache.expiresAt = now() - 1
  expect(await wait(8)).toBe(0)
})

test('one that reads the chat at the full price is the last', async ($, on) => {
  const { wait } = await chat($, on, { conf: 'bars_keep_warm=8\n', reply: () => ({ isAnswered: true, usage: { cache_read_input_tokens: 27_000 } }) })
  expect(await wait(64)).toBe(1)
})
test('one that does not move the end is the last', async ($, on) => {
  const { wait } = await chat($, on, { conf: 'bars_keep_warm=8\n', isMoved: false })
  expect(await wait(9)).toBe(1)
})
test('one that fails is tried three times', async ($, on) => {
  const { wait } = await chat($, on, { conf: 'bars_keep_warm=8\n', reply: () => ({ isAnswered: false, reason: 'api-error' }) })
  expect(await wait(9)).toBe(3)
})

test('the settings tab has it on every surface, and says what it does', async ($, on) => {
  const { ui, clock, now } = await tabbed($, on, '', { surface: 'vscode', version: '', isMore: false })
  const all = (await ui.findAll({ type: 'Select' })) as unknown as { props: { label: string; options: { value: string }[]; value: string } }[]
  const keep = all.find(({ props }) => props.label === 'Keep warm')!.props
  expect([keep.value, keep.options.map(({ value }) => value)]).toEqual(['off', ['off', '2', '4', '8']])
  expect((await ui.findAll({ type: 'Text' })).some(one => /^Keep warm: .*limits\.$/.test(one.text))).toBe(true)
  await ui.select({ key: 'keep', value: '4' })
  await clock.settle()
  expect(blockIn(now()!)).toBe('bars_keep_warm=4\n')
})
