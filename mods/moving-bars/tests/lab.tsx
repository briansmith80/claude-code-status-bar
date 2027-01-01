// What the tests share: a stand-in engine, made-up numbers and ways to read what is drawn.

import { mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'
import { wordsOf } from '../hooks/card'
import { rowOf } from '../hooks/cells'
import { changed, isOn, isSet, SETTINGS } from '../hooks/conf'
import { agentRow, namesWide } from '../hooks/agents'
import type { Agent } from '../hooks/agents'
import { busyRow } from '../hooks/busy'
import { advance, step } from '../hooks/motion'
import type { Life, Props } from '../hooks/motion'
import { readingOf } from '../hooks/reading'
import type { Styled } from '../hooks/styled'
import { DEFAULT_LOOK } from '../hooks/theme'
import { cellsOf, drawnRow, rowsIn, spotsIn, toldBy } from '../hooks/under'
import type { Spot } from '../hooks/under'
import { viewOf } from '../hooks/view'
import type { Scene } from '../hooks/view'
import type { Busy, Context, Gauge, Helper, Limit, ModelLimit, Promo, Warmth } from '../types'

export const HOUR = 3600e3
export const T = 1_793_700_000_000
export const room = (tokens: number | null, window = 200_000, compactAt: number | null = window - 33_000): Context => ({ kind: 'context', tokens, window, compactAt })
export const bar = (gauge: Gauge) => {
  const reading = readingOf(gauge, T)
  return { kind: gauge.kind, reading, shown: reading.used ?? 0, beat: 1, shine: 0.5 }
}
export const scene = (five: number, week: number, columns: number, more: Partial<Scene> = {}, tokens: number | null = five * 2000): Scene => ({
  bars: [bar(room(tokens)), bar({ kind: 'five_hour', used: five, resetAt: T + 2 * HOUR, at: T }), bar({ kind: 'seven_day', used: week, resetAt: T + 90 * HOUR, at: T })],
  columns,
  t: T,
  isStill: false,
  look: DEFAULT_LOOK,
  ...more,
})
export const text = (s: Scene, isPlain = false): string => rowOf(s, isPlain).map(run => run.text).join('')


export const band = (surface: string, more: Record<string, unknown> = {}): never =>
  ({
    plugin: 'usage-bars',
    component: 'AbovePrompt',
    requestId: 'band',
    surface,
    viewport: { columns: 110, rows: 40, isFullscreen: true },
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 9 }, view: {}, ...more },
  }) as never

export type Ui = { advance: (ms: number) => Promise<void>; setWindowFocused: (is: boolean) => Promise<void>; setMotionReduced: (is: boolean) => Promise<void>; findAll: (q: object) => Promise<{ text: string }[]> }
/** What the terminal's bar says, letters and all. */
export const said = async (ui: unknown): Promise<string> => (await (ui as Ui).findAll({ type: 'Text', in: 'bars' })).map(one => one.text).join('')
/** How often it looks different, over so many of its frames. */
export async function changes(ui: unknown, frames: number): Promise<number> {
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
export const windows = (now: number, five: number | undefined, week: number | undefined, late = 0) =>
  [
    { kind: 'five_hour', percentUsed: five, resetsAt: new Date(now + 2 * HOUR + late).toISOString() },
    { kind: 'seven_day', percentUsed: week, resetsAt: new Date(now + 90 * HOUR + late).toISOString() },
  ].filter(one => one.percentUsed !== undefined)
export const measure = ($: Engine, rateLimits: object[], changed = ['rateLimits']): Promise<unknown> => $.session.measure({ context: { window: 0 }, rateLimits, changed } as never)

/** The files there are, by their path. `fails` names the calls that are refused, and `before` may do something first, as another chat would. */
export type Files = { all: Map<string, string>; fails?: RegExp; before?: (call: string) => void; said: string[] }
export function disk(on: On, files: Files): void {
  type Asked = { path: string; text: string; from: string; to: string }
  // On Windows the engine asks for `C:\home\me`.
  const plain = (path = ''): string => path.replace(/^[A-Za-z]:/, '').replaceAll('\\', '/')
  const call = (name: string, by: (e: Asked) => unknown): void =>
    void (on as unknown as (name: string, hook: (_: unknown, e: Asked) => unknown) => unknown)(name, (_, { path, text, from, to }) => {
      const is = `${name} ${plain(path ?? to)}`
      files.before?.(is)
      return files.fails?.test(is) ? { deny: 'not allowed' } : by({ path: plain(path), text, from: plain(from), to: plain(to) })
    })
  const none = { deny: 'ENOENT' }
  const put = (word: string, path: string, text: string | undefined): object => {
    if (text === undefined) return none
    files.said.push(`${word} ${path}`)
    files.all.set(path, text)
    return { value: undefined }
  }
  call('fs.read', ({ path }) => (files.all.has(path) ? { value: files.all.get(path) } : none))
  call('fs.exists', ({ path }) => ({ value: files.all.has(path) }))
  call('fs.write', ({ path, text }) => put('write', path, text))
  call('fs.copy', ({ from, to }) => put('copy', to, files.all.get(from)))
  call('fs.rename', ({ from, to }) => {
    const done = put('rename', to, files.all.get(from))
    files.all.delete(from)
    return done
  })
  call('fs.remove', ({ path }) => {
    files.said.push(`remove ${path}`)
    files.all.delete(path)
    return { value: undefined }
  })
}
export function engine(on: On, { conf = '', promo = () => '', usage = () => '', kept = {}, five = 42, weekHours = 90, env = {}, room = () => ({ window: 0 }), hasLimits = () => true, model = () => 'opus', cache, limit, files, clock: given }: { files?: Files; conf?: string; promo?: () => string; usage?: () => string; kept?: Record<string, unknown> | null; five?: number; weekHours?: number; env?: Record<string, string>; room?: (isAsked: boolean) => object | Promise<object>; clock?: ReturnType<typeof mock.clock>; hasLimits?: () => boolean; model?: () => string; cache?: () => object | undefined; limit?: object } = {}) {
  const now = Date.now()
  const clock = given ?? mock.clock(on, { now })
  if (kept !== null) mock.store(on, kept)
  // Most of what follows is about the place above the message box, so that is picked unless a test picks another.
  if (!/^words_under=/m.test(conf)) conf = `${conf}${conf === '' || conf.endsWith('\n') ? '' : '\n'}words_under=false\n`
  const rateLimits = [
    { kind: 'five_hour', percentUsed: five, resetsAt: new Date(now + 2 * HOUR).toISOString() },
    { kind: 'seven_day', percentUsed: 31.9, resetsAt: new Date(now + weekHours * HOUR).toISOString() },
  ]
  on('env.get', (_, e) => ({ value: ({ HOME: '/home/me', ...env } as Record<string, string>)[(e as unknown as { name: string }).name] }) as never)
  if (files === undefined) on('fs.read', (_, e) => ({ value: /promo-cache$/.test((e as unknown as { path: string }).path) ? promo() : /usage-cache$/.test((e as unknown as { path: string }).path) ? usage() : conf }) as never)
  else disk(on, files)
  on('command.register', () => ({ value: { command: 'bars' } }) as never)
  on('session.usage', async (_, e) => ({ value: { startedAt: 0, context: await room((e as { breakdown?: string }).breakdown === 'summary'), rateLimits: hasLimits() ? [...rateLimits, ...(limit ? [limit] : [])] : [], ...(cache && { promptCache: cache() }) } }) as never)
  on('session.model', () => ({ value: model() }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.state', (_, e) => ({ status: e.status }))
  return clock
}
export const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const

/** This chat beside another one, with a store that takes its time. `shared.mode` is what the store of them both says. A read or a write of the mode that is held waits until it is let go, and a read answers what stood there when it was asked. */
export async function slowStore($: Engine, on: On) {
  type Call = 'read' | 'write'
  const shared: { mode?: unknown } = {}
  const held: Partial<Record<Call, { until: Promise<void>; came: () => void }>> = {}
  const wait = async (call: Call): Promise<void> => {
    held[call]?.came()
    await held[call]?.until
  }
  const clock = engine(on, { kept: null })
  on('store.get', async (_, e) => {
    if ((e as { key?: string }).key !== 'mode') return { value: undefined } as never
    const was = shared.mode
    await wait('read')
    return { value: was } as never
  })
  on('store.set', async (_, e) => {
    const { key, value } = e as { key?: string; value?: unknown }
    if (key === 'mode') {
      await wait('write')
      shared.mode = value
    }
    return { value: { isSet: true, version: 1 } } as never
  })
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  /** Holds the next call of that kind. `came` is done once it waits, and `go` lets it through. */
  const hold = (call: Call): { came: Promise<void>; go: () => void } => {
    let go = (): void => undefined
    let came = (): void => undefined
    const until = new Promise<void>(done => (go = done))
    const waits = new Promise<void>(done => (came = done))
    held[call] = { until, came }
    return {
      came: waits,
      go: () => {
        delete held[call]
        go()
      },
    }
  }
  /** What the store says, whether the bars are drawn here, and what `/bars` alone calls them. */
  const stands = async (): Promise<[unknown, boolean, string]> => [shared.mode, (await ui.find({ type: 'Client' })) !== undefined, ((await $.command.run({ command: 'bars', args: '' } as never)) as { text: string }).text.split('.')[0]!]
  /** The same after this chat's next look, which comes once a minute. */
  const later = async (): Promise<[unknown, boolean, string]> => {
    await clock.advance(60_000)
    await clock.settle()
    return stands()
  }
  return { shared, ui, clock, hold, stands, later }
}

/** This chat beside another one. `shared.mode` is what the store of them both says, and while `shared.isRefused` this chat can't write its own mode down. */
export async function twoChats($: Engine, on: On) {
  const shared: { mode?: unknown; isRefused: boolean } = { isRefused: false }
  const clock = engine(on, { kept: null })
  on('store.get', (_, e) => ({ value: (e as { key?: string }).key === 'mode' ? shared.mode : undefined }) as never)
  on('store.set', (_, e) => {
    const { key, value } = e as { key?: string; value?: unknown }
    if (key === 'mode') shared.mode = value
    return { value: { isSet: true, version: 1 } } as never
  })
  on('state.set', { plugin: 'usage-bars', key: 'mode' }, (_, e, next) => (shared.isRefused ? ({ deny: 'not now' } as never) : next(e)))
  await $.session.start(start)
  await clock.settle()
  const ui = await $.ui.mount(band('terminal'))
  const isThere = async (): Promise<boolean> => (await ui.find({ type: 'Client' })) !== undefined
  /** After this chat's next look, which comes once a minute. */
  const isDrawn = async (): Promise<boolean> => {
    await clock.advance(60_000)
    await clock.settle()
    return isThere()
  }
  return { shared, ui, isThere, isDrawn }
}

/** Runs the motion for so long, as the timer would, and says how often the picture changed and whether it still moves. */
export function run(life: Life, ms: number, from: number, isStill = false): { changes: number; isMoving: boolean; now: number } {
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
export const props = (five: number, more: Partial<Props> = {}): Props => ({
  gauges: [{ kind: 'five_hour', used: five, resetAt: T + 2 * HOUR, at: T }],
  promo: null,
  demoFrom: 0,
  isWorking: false,
  columns: 100,
  look: DEFAULT_LOOK,
  isSmooth: false,
  isPlain: false,
  isStill: false,
  ...more,
})


/** A made-up conversation: what Claude Code would say, and how often it was asked. */
export function talk(tokens: number | undefined, window = 200_000, set = window) {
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
export const state = ($: Engine, status: 'busy' | 'waiting' | 'idle'): Promise<unknown> => $.session.state({ status } as never)


export const linesOf = (gauge: Gauge): string[] => wordsOf(gauge, T, null).lines.map(({ text: one }) => one)
export const five = (used: number, left = 2 * HOUR): Limit => ({ kind: 'five_hour', used, resetAt: T + left, at: T })


/** As the status bar's script writes it down, running for so many hours more. */
export const promoLine = (hours: number, label = '2x', from = -24): string => {
  const now = Math.floor(Date.now() / 1000)
  return `${now} ${now + from * 3600} ${now + hours * 3600 + 30} ${label}\n`
}

export const beside = (surface: string, more: Record<string, unknown> = {}): never =>
  ({
    plugin: 'usage-bars',
    component: 'BesidePrompt',
    requestId: 'cell',
    surface,
    viewport: { columns: 110, rows: 40, isFullscreen: true },
    props: { maxColumns: 20, floatRows: 20, floatColumns: 110, isWorking: false, view: {}, ...more },
  }) as never
export type Point = { pointer: (e: object) => Promise<void> }
/** The card's text and how far from the right it stands, or nothing. */
export async function cardIn($: Engine, input: never): Promise<{ text: string; right: number } | null> {
  const ui = await $.ui.mount(input).catch(() => null)
  if (ui === null) return null
  const boxes = (await ui.findAll({ type: 'Box' })) as unknown as { props: { position?: string; right: number } }[]
  const card = boxes.find(({ props }) => props.position === 'absolute')
  const words = card === undefined ? '' : ((await ui.findAll({ type: 'Text', in: 'card' } as never)) as unknown as { text: string }[]).map(one => one.text).join('|')
  await ui.unmount()
  return card === undefined ? null : { text: words, right: card.props.right }
}


export const PARTS = [
  { id: 'system_tools', name: 'System tools', tokens: 18_400, color: 'inactive', kind: 'used' },
  { id: 'messages', name: 'Messages', tokens: 61_000, color: 'permission', kind: 'used' },
  { id: 'custom_agents', name: 'Custom agents', tokens: 300, color: 'permission', kind: 'used' },
  { id: 'mcp_tools_deferred', name: 'MCP tools (deferred)', tokens: 90_000, color: 'inactive', kind: 'deferred' },
  { id: 'free_space', name: 'Free space', tokens: 290_000, color: 'promptBorder', kind: 'free' },
]
export const pane = (surface: string, more: Record<string, unknown> = {}): never =>
  ({ plugin: 'usage-bars', component: 'Pane', requestId: 'usage', surface, viewport: { columns: 180, rows: 46, isFullscreen: true }, props: { title: 'Usage', isFocused: false, bodyColumns: 46, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {}, ...more } }) as never
/** An engine that seats panes, unless the window is too narrow, and counts how often it is asked for the parts. */
export function paned(on: On, { isWide = () => true, compact = async () => ({ messages: [{ role: 'user', text: 'summary' }] }), promo = () => '' }: { isWide?: () => boolean; compact?: () => Promise<object>; promo?: () => string } = {}) {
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
export type Panel = { find: (q: object) => Promise<{ text: string } | null>; findAll: (q: object) => Promise<{ text: string }[]>; press: (q: object) => Promise<void>; unmount: () => Promise<void> }
export const wordsIn = async (ui: Panel): Promise<string> => (await ui.findAll({ type: 'Text' })).map(one => one.text).join('|')

/** One session at 93% of the 5 hours, unless told otherwise, and what it told. */
export async function warned($: Engine, on: On, { kept = {}, five: used = 93, isFirst = () => true, focus = () => undefined, surface = 'terminal', promo, usage, env, conf, files, view }: { files?: Files; kept?: Record<string, unknown>; five?: number; isFirst?: () => boolean; focus?: () => string | undefined; surface?: 'terminal' | 'vscode' | 'desktop'; promo?: () => string; usage?: () => string; env?: Record<string, string>; conf?: string; view?: Record<string, unknown> } = {}) {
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
  const clock = engine(on, { kept: null, five: used, ...(promo && { promo }), ...(usage && { usage }), ...(env && { env }), ...(conf && { conf }), ...(files && { files }) })
  await $.session.start({ ...start, surface })
  await clock.settle()
  const ui = (await $.ui.mount(band(surface, view))) as never as Ui & Point & { unmount: () => Promise<void> }
  if (surface !== 'vscode') await ui.advance(120)
  await clock.settle()
  return { said, clock, ui, kept }
}


export const E = '\x1b'
/** As the status bar writes them, styles and all. */
export const CTX = `${E}[33m▲${E}[0m ${E}[31m${E}[38;2;46;204;64m█${E}[38;2;255;220;0m█${E}[35m│${E}[31m${E}[2m░${E}[31m${E}[0m ${E}[31m82% of 400k${E}[0m`
export const FIVE = `5hr (2h1m) ${E}[32m█${E}[2m░${E}[32m${E}[0m ${E}[32m42%${E}[0m`
export const WEEK = `wk (▲3d2h) ${E}[33m█${E}[35m│${E}[33m${E}[0m ${E}[33m71%${E}[0m~`
export const OPUS = `wk:Opus (3d2h) ${E}[33m█${E}[2m░${E}[33m${E}[0m ${E}[33m81%${E}[0m`
export const MODEL = `${E}[38;5;208m◆ Opus${E}[0m`
export const ALL_THREE = ['context', 'five_hour', 'seven_day'] as const

export type Mounted = { unmount: () => Promise<void> }
/** So low that only the bars fit above, and the status bar keeps all its other words. */
export const LOW = { maxRows: 1 }
/** A terminal with the status bar below, one session of `warned`, and what is left of the status bar's text. */
export async function below($: Engine, on: On, text: string, more: { surface?: 'terminal' | 'desktop'; maxRows?: number; isBroken?: () => boolean; promo?: () => string; usage?: () => string; env?: Record<string, string>; conf?: string; files?: Files; view?: Record<string, unknown> } = {}) {
  const drawn: (string | null)[] = []
  const word: { now?: string } = {}
  on('ui.render', { component: 'StatusLine' }, (_, e, next) => (drawn.push(e.props.text), next(e)))
  on('session.id', () => ({ value: 'me-1' }) as never)
  on('state.set', { plugin: 'usage-bars', key: 'above' }, (_, e, next) => (more.isBroken?.() ? ({ deny: 'not now' } as never) : next(e)))
  on('env.set', (_, e) => {
    const { name, value } = e as unknown as { name: string; value?: string }
    if (name === 'STATUSLINE_ABOVE') word.now = value
    return { value: {} } as never
  })
  const session = await warned($, on, { five: 42, surface: more.surface ?? 'terminal', ...(more.promo && { promo: more.promo }), ...(more.usage && { usage: more.usage }), ...(more.env && { env: more.env }), ...(more.conf && { conf: more.conf }), ...(more.files && { files: more.files }), ...(more.view && { view: more.view }) })
  const props = { isManaged: false, isWorking: false, maxRows: more.maxRows ?? 5, columns: 110 }
  const draw = async (said = text): Promise<Mounted> => (await $.ui.mount({ plugin: 'usage-bars', component: 'StatusLine', requestId: 'line', surface: 'terminal', viewport: { columns: 110, rows: 40, isFullscreen: true }, props: { ...props, text: said } } as never)) as never as Mounted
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

/** The cell the card hangs from, in a window with room for it. */
export const roomy = beside('terminal', { floatColumns: 40, floatRows: 8 })

export const PROMO: Promo = { label: '2x', from: T - HOUR, to: T + 156 * HOUR }
export const three: Gauge[] = [room(60_000), five(42), { kind: 'seven_day', used: 31, resetAt: T + 90 * HOUR, at: T }]


export const fable = (used = 11, model = 'Fable'): ModelLimit => ({ kind: 'model_week', model, used, resetAt: T + 90 * HOUR, at: T })
/** As the status bar's script writes it down. */
export const usageFile = (at: number, limits: unknown): string => `${Math.floor(at / 1000)} ${JSON.stringify({ five_hour: null, limits })}`
export const weekly = (percent: unknown, name: unknown = 'Fable', resetAt = T + 90 * HOUR): object => ({ kind: 'weekly_scoped', group: 'weekly', percent, resets_at: new Date(resetAt).toISOString(), scope: { model: { id: null, display_name: name }, surface: null } })


export const EFFORT = `${E}[0;36meff:xhigh${E}[0m`
export const PLACE = `${E}[0;36mC:\\my\\project${E}[0m${E}[0;35m on ↱ main${E}[0m`
export const LINES = `${E}[0;32m+99${E}[0m ${E}[0;31m-2${E}[0m`
export const STASH = `${E}[0;33m≡ stash:1${E}[0m`
export const [TOKENS, TIME, COST, RATE] = ['263k in 555 out', '82h25m', '$98.74', '$1.20/hr'].map(one => `${E}[0;36m${one}${E}[0m`) as [string, string, string, string]
export const DOING = `${E}[2m⠸ ${E}[0;33mBash${E}[0m${E}[2m git log 3s  │  [Bash 2]${E}[0m`
export const ALL_SAID = `${MODEL}  ${EFFORT}  ${CTX}  ${FIVE}  ${WEEK}  ${TOKENS}  ${TIME}  ${COST}  ${RATE}\n${PLACE}  ${LINES}  ${STASH}\n${DOING}`
export const plain = (runs: readonly { text: string }[]): string => runs.map(one => one.text).join('')

/** The rows of the band that hold the status bar's words. */
export async function wordsAbove(ui: unknown): Promise<string[]> {
  const all = (await (ui as Ui).findAll({ type: 'Text' })) as unknown as { text: string; props: { wrap?: string } }[]
  return all.filter(({ props }) => props.wrap === 'truncate-end').map(one => one.text.replace(/ {2,}/g, '|'))
}


export const S = 1000
export const call = (id: string, name: string, input: object = {}): object => ({ type: 'tool_use', id, name, input })
export const answer = (id: string, isError = false): object => ({ type: 'tool_result', tool_use_id: id, content: 'x', ...(isError && { is_error: true }) })
/** A row of what Claude is doing, `at` so many seconds after T. */
export const row = (busy: Busy, at: number, columns = 120, more: { helpers?: Helper[]; todo?: string; warmth?: Warmth | null; hasCounts?: boolean; hasEmoji?: boolean; isPlain?: boolean; isStill?: boolean } = {}): string => plain(busyRow({ busy, helpers: [], todo: '', warmth: null, columns, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: false, ...more }, T + at * S)).replace(/ {2,}/g, '|')
/** The same without the marks and what came of them, and without what Claude thinks about between two steps. */
export const newsIn = (row: string): string => row.replace(/\|[▁-█✗]+(\|[^|]*)?$/, '').replace(/^. Thinking(, last: [^|]*)?(\|│\|)?/, '')
export const news = (...of: Parameters<typeof row>): string => newsIn(row(of[0], of[1], of[2], { hasCounts: false, ...of[3] }))

export const append = ($: Engine, door: 'response' | 'tool-result', content: object[], agentId?: string): Promise<unknown> => $.session.append({ door, message: { role: door === 'response' ? 'assistant' : 'user', content }, ...(agentId !== undefined && { agentId }) } as never)


export const MINE = `# mine
layout=three-line   # classic | three-line | stacked
line1="model effort context usage_5h usage_7d duration cost cost_rate"
line2='dir branch dirty'
line3="activity"
show_cost_rate=true
colour_theme=nord
`
export const CONFS = ['', '# show_cost=false\n', 'layout=stacked\nshow_stash=false', 'line2=""\nshow_activity=false\n', 'show_usage_weekly=true\n', MINE, MINE.replaceAll('\n', '\r\n')]
export const ON = (text: string): Record<string, boolean> => Object.fromEntries(SETTINGS.map(one => [one.key, isOn(text, one)]))

/** The panel's settings, with files that can be looked at. */
export async function tabbed($: Engine, on: On, conf: string | null, { surface = 'terminal', env, fails, version = '2.31.1\n', usage, hasLimits, isMore = true }: { surface?: string; env?: Record<string, string>; fails?: RegExp; version?: string; usage?: string; hasLimits?: () => boolean; isMore?: boolean } = {}) {
  const at = env?.CLAUDE_CONFIG_DIR ?? '/home/me/.claude'
  const files: Files = { all: new Map([...(conf === null ? [] : [[`${at}/statusline.conf`, conf] as const]), ...(version === '' ? [] : [[`${at}/.statusline-version`, version] as const]), ...(usage === undefined ? [] : [[`${at}/.statusline-usage-cache`, usage] as const])]), said: [], ...(fails && { fails }) }
  const was = { open: false }
  on('session.id', () => ({ value: 'me-1' }) as never)
  on('ui.panes', () => ({ value: was.open ? [{ id: 'usage', title: 'Usage', isPlaced: true }] : [] }) as never)
  on('ui.open', () => ((was.open = true), { value: { isPlaced: true } }) as never)
  on('ui.close', () => ((was.open = false), { value: undefined }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  const clock = engine(on, { files, room: () => ({ window: 200_000, tokens: 90_000 }), ...(env && { env }), ...(hasLimits && { hasLimits }) })
  await $.session.start({ ...start, surface: surface as 'terminal' })
  await clock.settle()
  await $.command.run({ command: 'bars', args: 'settings' } as never)
  await clock.settle()
  const ui = (await $.ui.mount(pane(surface))) as never as Panel & { select: (q: object) => Promise<void> }
  const press = async (key: string): Promise<void> => {
    await ui.press({ key })
    await clock.settle()
  }
  // All of them, unless a test is about the first page.
  if (isMore) await press('more')
  const words = async (): Promise<string> => (await ui.findAll({ type: 'Button' })).map(one => one.text).join('|')
  return { ui, clock, files, was, press, words, now: () => files.all.get(`${at}/statusline.conf`), at }
}

export const answered = async ($: Engine): Promise<void> => void (await $.turn.complete({ turnId: 't', reason: 'answer', text: '' } as never))


export const BLOCKS = /[█░│▏▎▍▌▋▊▉]/g
/** The rows as they are at rest: every fill where its number is. */
export function atRest(text: string, isPlain = false, isGone?: (part: string) => boolean): Styled[][] {
  const rows = rowsIn(text, isGone)
  const { bars } = advance({ kept: new Map(), last: T, wasWorking: false }, spotsIn(rows).map(spot => ({ kind: spot.kind, reading: toldBy(spot) })), false, true, true, T)
  const view = (spot: Spot) => viewOf(bars.find(one => one.kind === spot.kind)!, spot.width, false, { bars, columns: 0, t: T, isStill: true, look: DEFAULT_LOOK })
  return rows.map(row => drawnRow(row, spot => cellsOf(spot, view(spot), DEFAULT_LOOK.theme.pace, isPlain), () => null))
}

export type Line = Ui & Mounted & { drawn: () => Promise<unknown> }
export const lineWith = ($: Engine, text: string | null, props: Record<string, unknown> = {}, isFullscreen = true): Promise<Line> =>
  $.ui.mount({ plugin: 'usage-bars', component: 'StatusLine', requestId: 'line', surface: 'terminal', viewport: { columns: 110, rows: 40, isFullscreen }, props: { isManaged: false, isWorking: false, maxRows: 5, columns: 110, text, ...props } } as never) as never as Promise<Line>
/** The rows that are drawn there. None where the status bar's own text stands. */
export const rowsUnder = async (ui: unknown): Promise<string[]> => ((await (ui as Ui).findAll({ type: 'Text' })) as unknown as { text: string; props: { wrap?: string } }[]).filter(({ props }) => props.wrap === 'truncate-end').map(one => one.text)
export const SAID_UNDER = `${MODEL}  ${CTX}  ${FIVE}  ${WEEK}\n${PLACE}`
export const RESTS = ['◆ Opus  ▲ ██│▎ 82% of 400k  5hr (2h1m) ▉░ 42%  wk (▲3d2h) █│ 71%~', 'C:\\my\\project on ↱ main']
/** A terminal with the status bar's settings and files, the band above, and the status bar's text below. `steps` counts the drawings that were asked for. */
export async function under($: Engine, on: On, text: string | null, more: { conf?: string; version?: string; focus?: () => string | undefined; props?: Record<string, unknown>; isFullscreen?: boolean } = {}) {
  const steps = { n: 0 }
  const word: { now?: string } = {}
  const passed: (string | null)[] = []
  on('ui.render', { component: 'StatusLine' }, (_, e, next) => (passed.push(e.props.text), next(e)))
  on('session.id', () => ({ value: 'me-1' }) as never)
  on('state.set', { plugin: 'usage-bars', key: 'frame' }, (_, e, next) => ((steps.n += 1), next(e)))
  on('env.set', (_, e) => {
    const { name, value } = e as unknown as { name: string; value?: string }
    if (name === 'STATUSLINE_ABOVE') word.now = value
    return { value: {} } as never
  })
  const at = '/home/me/.claude'
  const files: Files = { all: new Map([[`${at}/statusline.conf`, more.conf ?? 'bars_under=true\n'], ...(more.version === '' ? [] : [[`${at}/.statusline-version`, '2.31.1\n'] as const])]), said: [] }
  const session = await warned($, on, { five: 42, files, ...(more.focus && { focus: more.focus }) })
  const draw = (said = text, props: Record<string, unknown> = {}): Promise<Line> => lineWith($, said, { ...more.props, ...props }, more.isFullscreen)
  const line = await draw()
  const tick = async (times = 1): Promise<void> => {
    for (let i = 0; i < times; i += 1) {
      await session.clock.advance(120)
      await session.clock.settle()
    }
  }
  /** How many drawings so many steps of the clock ask for. */
  const stepsIn = async (times: number): Promise<number> => {
    const from = steps.n
    await tick(times)
    return steps.n - from
  }
  return { ...session, files, line, draw, tick, stepsIn, word, passed, now: () => files.all.get(`${at}/statusline.conf`) }
}


export const worker = (more: Partial<Agent> = {}): Agent => ({ status: 'running', label: 'Count files slowly', description: 'Count files slowly', type: 'general-purpose', startTime: T - 25 * S, tokenCount: 75_300, contextWindowSize: 200_000, model: 'claude-haiku-5-5', cost: { usd: 0.034 }, ...more })
export const DRESS = { theme: DEFAULT_LOOK.theme, isPlain: false, hasCost: true }
export const agentText = (agent: Agent, columns = 100, wide = namesWide([agent]), dress = DRESS): string => plain(agentRow(agent, wide, columns, dress, T))

export const listed = (id: string, more: Record<string, unknown> = {}): Record<string, unknown> => ({ id, description: 'Count files slowly', label: 'Count files slowly', type: 'general-purpose', status: 'running', kind: 'local_agent', taskStatus: 'running', startTime: T - 25 * S, cwd: '/', model: 'claude-haiku-5-5', contextWindowSize: 200_000, tokenCount: 75_300, tokenSamples: [0, 75_300], cost: { usd: 0.034 }, hasRow: true, ...more })
export async function agentList($: Engine, on: On, given: Parameters<typeof engine>[1] = {}, more: Record<string, unknown>[] = []) {
  const clock = mock.clock(on, { now: T })
  engine(on, { ...given, clock })
  // The third is over: it keeps a row that nobody sees, and its long name moves no numbers.
  const all = [listed('a1'), listed('a2', { label: 'Read the changelog top', description: 'Read the changelog top', tokenCount: 170_000 }), listed('a3', { label: 'A long name of one that ended a while ago', status: 'completed' }), ...more]
  on('agent.list', () => ({ value: all }) as never)
  on('ui.render', { component: 'AgentRow' }, ((_: unknown, e: { props: { body?: string } }) => ({ type: 'Text', props: {}, children: [e.props.body ?? "Claude Code's own"] })) as never)
  await $.session.start(start)
  await clock.settle()
  const rowOf = async (at: number, more: Record<string, unknown> = {}): Promise<string> => {
    const ui = await $.ui.mount({ plugin: 'usage-bars', component: 'AgentRow', requestId: String(all[at]!.id), surface: 'terminal', viewport: { columns: 110, rows: 40, isFullscreen: true }, props: { ...all[at], rowIds: all.map(({ id }) => id), columns: 100, isHidden: false, ...more } } as never)
    const drawn = JSON.stringify(await ui.drawn())
    const words = ((await ui.findAll({ type: 'Text' })) as { text: string }[]).map(one => one.text)
    await ui.unmount()
    return `${words.at(0) ?? ''}${drawn.includes(DEFAULT_LOOK.theme.high) ? ' (red)' : ''}`
  }
  return { rowOf, clock }
}
