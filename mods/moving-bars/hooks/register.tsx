import { atom, read, update } from 'claude-code'
import type { ContextCategory, ElementTable, EngineInterface, Register, RenderElement, SessionPromptCache, SessionRateLimit } from 'claude-code'

import type { Above, Busy, Card, Compacting, Context, Filling, Gauge, Helper, Keeping, Limit, Lower, Mode, ModelLimit, Part, Promo, Raised, Saved, Side, Updating, Warmth } from '../types'
import { agentRow, familyOf, isOver, levelOf, namesWide, parentsIn } from './agents'
import { leftBelow, saidBy, todoOf, toldIn, withoutBars } from './below'
import { begun, clean, ended, halted, hushed, IDLE, isAtWork, paused, ran, refused, resumed, started, stopped, uncounted, wentOn } from './busy'
import { WORDS_WIDE } from './card'
import { crewOf } from './crew'
import { FRAME_ROWS, rowsOf } from './float'
import type { Floating } from './float'
import { blockIn, changed, countingIn, goneIn, hiddenIn, isListHidden, isSet, isSplit, isUnder, SETTINGS, valueIn, withBlock } from './conf'
import type { Picks } from './conf'
import { DEMO_CLOSE_MS, demoAt, DEMO_MS } from './demo'
import { gaugeSvg } from './gauge'
import { advance } from './motion'
import type { Pace } from './motion'
import { answered, isSame, joined, leftOut, limitsFrom, shared } from './known'
import { bashBeside, isThere, laterHere, newsFrom, newsOf, nowIn, storeOf, whyOf, wordOf } from './news'
import type { News } from './news'
import { ASKS, isDue, keepMsIn, keptTill, nudged } from './keep'
import type { Known } from './keep'
import { PANEL_ROWS, PANEL_WIDE, panelOf, tabsOf } from './panel'
import { isRunning, promoFrom } from './promo'
import { HIGH, readingOf } from './reading'
import { modelLimitFrom } from './scoped'
import { settingsOf } from './settings'
import { styled, wideOf } from './styled'
import type { Styled } from './styled'
import { cellsOf, drawnRow, rowsIn, spotsIn, toldBy } from './under'
import type { Row, Spot } from './under'
import { DEFAULT_LOOK, parseConf, THEMES } from './theme'
import type { Look } from './theme'
import { fitting, GAP, GOOD, readAll, viewOf } from './view'
import type { Fit, Scene } from './view'
import { isClose, isTold, toldFrom, warningOf, without } from './warning'
import type { Told } from './warning'
import { chatIn, isOfChat, sideBySide, sorted, wordsRow } from './words'
import type { Part as Word } from './words'

// Moving bars above the message box: the context and the two usage limits. This
// module knows the numbers and where they go; `bars.tsx` runs where they are
// drawn and moves them.

const limits = atom({ plugin: 'usage-bars', key: 'limits' } as const, [], { shape: 'limits-1' })
/** The limits this account has, by what Claude Code said last. Null until it said something. */
const limitKinds = atom({ plugin: 'usage-bars', key: 'kinds' } as const, null, { shape: 'kinds-1' })
const modelLimit = atom({ plugin: 'usage-bars', key: 'modelLimit' } as const, null, { shape: 'model-limit-1' })
const context = atom({ plugin: 'usage-bars', key: 'context' } as const, null, { shape: 'context-1' })
const demoFrom = atom({ plugin: 'usage-bars', key: 'demoFrom' } as const, 0)
const mode = atom({ plugin: 'usage-bars', key: 'mode' } as const, null)
/** Goes up once a minute while a panel shows a still bar, so that its countdown is right, and when a promotion started or ended. */
const minute = atom({ plugin: 'usage-bars', key: 'minute' } as const, 0)

/** The bar under the pointer, as `bars.tsx` tells it. */
const pointed = atom({ plugin: 'usage-bars', key: 'pointed' } as const, null, { shape: 'card-3' })
/** For the panel, and kept up only while it is open. */
const filling = atom({ plugin: 'usage-bars', key: 'filling' } as const, null, { shape: 'filling-1' })
const compacting = atom({ plugin: 'usage-bars', key: 'compacting' } as const, null, { shape: 'compacting-1' })
const updating = atom({ plugin: 'usage-bars', key: 'updating' } as const, { is: null, mod: null, to: null }, { shape: 'updating-1' })

/** Which side of the panel shows, and what became of the last change in its settings. */
const tab = atom({ plugin: 'usage-bars', key: 'tab' } as const, 'usage')
/** Whether the settings tab shows them all. */
const more = atom({ plugin: 'usage-bars', key: 'more' } as const, false)
const saved = atom({ plugin: 'usage-bars', key: 'saved' } as const, null, { shape: 'saved-2' })

/** What stands above the terminal's message box, so the status bar below it need not have it too. */
const above = atom({ plugin: 'usage-bars', key: 'above' } as const, [], { shape: 'above-4' })
/** How many of the status bar's words stand beside the bars while the others are drawn under the message box, in the status bar's own row. Null where they all stand above. */
const lower = atom({ plugin: 'usage-bars', key: 'lower' } as const, null, { shape: 'lower-1' })
/** What the status bar wrote beside its bars, to stand beside these. */
const raised = atom({ plugin: 'usage-bars', key: 'raised' } as const, null, { shape: 'raised-2' })
/** Null until a tool was heard: then the status bar's own line tells what it knows. */
const busy = atom({ plugin: 'usage-bars', key: 'busy' } as const, null, { shape: 'busy-5' })
/** Null where Claude Code doesn't say. */
const warmth = atom({ plugin: 'usage-bars', key: 'warmth' } as const, null, { shape: 'warmth-1' })
/** Null until the chat was nudged. */
const keeping = atom({ plugin: 'usage-bars', key: 'keeping' } as const, null, { shape: 'keeping-1' })
/** The model of the last turn. Another one picked since has nothing to keep warm. */
const usedModel = atom({ plugin: 'usage-bars', key: 'usedModel' } as const, null)
const helpers = atom({ plugin: 'usage-bars', key: 'helpers' } as const, [], { shape: 'helpers-3' })
/** When the agents were last looked at. Their times in the panel go on with it. */
const looked = atom({ plugin: 'usage-bars', key: 'looked' } as const, 0)
/** Goes up while the bars under the message box move: each step is one drawing of them. */
const frame = atom({ plugin: 'usage-bars', key: 'frame' } as const, 0)

/** What `/bars` takes, and what it says then. */
const SAYS: Record<string, readonly [Mode, string]> = {
  on: ['moving', 'Moving bars on.'],
  still: ['still', 'Moving bars on, without the shine and the pulse.'],
  off: ['off', 'Moving bars off, in your other open chats within a minute too. /bars on brings them back.'],
}
/** What it says once the bars have a new place. Split is the place people start with, so the other two name the way back to it. */
const PLACED = {
  under: 'The bars now move in the legacy status bar, under the message box. /bars split or /bars above brings the new mod back.',
  split: 'The bars are above the message box, the folder and the numbers under it. /bars above puts them all above.',
  above: 'The new mod now shows everything above the message box: the bars, the folder and the numbers. /bars split puts the folder and the numbers back under it.',
} as const

// ---- What the settings say ----

/** statusline.conf is read again at most this often, so an edit shows without a restart. */
const CONF_MS = 5000
/** `conf` is the text of statusline.conf, `hasBar` says that the status bar is installed, `news` that there is a newer version, and `ready` the version of this mod that is on the computer and waits for the next start of Claude Code. */
type Dress = { look: Look; isPlain: boolean; promo: Promo | null; hasMouse: boolean; conf: string; hasBar: boolean; bar: string; news: News | null; ready: string | null; own: string | null }
let dress: { at: number; is: Promise<Dress> } | undefined
/** Two drawings at once wait for the same read. */
function dressNow($: EngineInterface, now: number): Promise<Dress> {
  if (dress === undefined || Math.abs(now - dress.at) >= CONF_MS) dress = { at: now, is: readDress($).catch(() => ({ look: DEFAULT_LOOK, isPlain: false, promo: null, hasMouse: true, conf: '', hasBar: false, bar: '', news: null, ready: null, own: null })) }
  return dress.is
}
/** Where the status bar has its files, by its own rule: another folder for Claude Code counts only if the bar is there, or is not in the usual one. */
async function folder($: EngineInterface): Promise<string> {
  const [home, profile, config] = await Promise.all([$.env.get('HOME'), $.env.get('USERPROFILE'), $.env.get('CLAUDE_CONFIG_DIR')])
  const usual = `${home || profile}/.claude`
  if (!config) return usual
  const is = (path: string): Promise<boolean> => $.fs.exists(path).catch(() => false)
  const [hasScript, hasConf, isUsual] = await Promise.all([is(`${config}/statusline-command.sh`), is(`${config}/statusline.conf`), is(`${usual}/statusline-command.sh`)])
  return hasScript || hasConf || !isUsual ? config : usual
}
/** Files of the status bar's. One that isn't there is empty. */
async function readKept($: EngineInterface, ...names: string[]): Promise<string[]> {
  const at = await folder($)
  return Promise.all(names.map(name => $.fs.read(`${at}/${name}`).catch(() => '')))
}
/** This mod's own version, or null where no store can bring it up to date. */
let own: Promise<string | null> | undefined
const ownVersion = ($: EngineInterface): Promise<string | null> =>
  (own ??= storeOf($.plugin.root) === null ? Promise.resolve(null) : $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`).then(text => (JSON.parse(text) as { version?: string }).version ?? null).catch(() => null))
async function readDress($: EngineInterface): Promise<Dress> {
  const [noColor, ...off] = await Promise.all([$.env.get('NO_COLOR'), $.env.get('CLAUDE_CODE_DISABLE_MOUSE'), $.env.get('CLAUDE_CODE_DISABLE_MOUSE_CLICKS')])
  const [[text, kept, version, found], own, { mod, to }, now] = await Promise.all([readKept($, 'statusline.conf', '.statusline-promo-cache', '.statusline-version', '.statusline-update-cache'), ownVersion($), read($, updating), $.clock.now()])
  const { later, isLeft } = own === null ? { later: null, isLeft: false } : await laterHere($.plugin.root, own, path => $.fs.list(path).then(all => all.map(({ name }) => name)).catch(() => []), path => $.fs.exists(path).catch(() => false))
  const news = newsFrom(found!, version!, own && (later ?? mod ?? own), now, to)
  const look: Look = noColor ? { ...parseConf(text!), theme: THEMES.mono!, gradient: 'false' } : parseConf(text!)
  return { look, isPlain: Boolean(noColor), promo: promoFrom(kept!, text!), hasMouse: !off.some(one => /^(1|true|yes|on)$/i.test(one ?? '')), conf: text!, hasBar: version !== '', bar: version!.trim(), news, ready: isLeft ? later : null, own }
}

/** One change after the other, each on the file as it is by then. */
let saving: Promise<void> = Promise.resolve()
const COPY = '.before-settings'
/** The words have to be written by the status bar first, and most of them can go before that. */
const savedOf = (conf: string, picks: Picks): string => (SETTINGS.some(({ key, where, token, like }) => token !== undefined && where !== 'work' && picks[key] !== undefined && picks[key] !== isSet(conf, key) && (picks[key] || like === undefined)) ? 'Saved. It can take a minute to show.' : 'Saved.')
function save($: EngineInterface, by: (conf: string) => string, text: string): void {
  saving = saving.then(async () => {
    const done = await saveNow($, by, text).catch((error: unknown): Saved => ({ text: cut(`Not saved: ${error instanceof Error ? error.message : String(error)}`), isAlarm: true, undo: null, made: '' }))
    dress = undefined
    await lookAtModel($, await $.clock.now()).catch(() => undefined)
    await update($, saved, () => done)
  }).catch(() => undefined)
}
async function saveNow($: EngineInterface, by: (conf: string) => string, text: string): Promise<Saved> {
  const [at, id] = await Promise.all([folder($), $.session.id()])
  const path = `${at}/statusline.conf`
  const next = `${path}.${id.slice(0, 8)}.new`
  // One that can't be read is not one that isn't there.
  const look = async (): Promise<string | null> => ((await $.fs.exists(path)) ? await $.fs.read(path) : null)
  try {
    for (let times = 1; ; times += 1) {
      const is = await look()
      const was = is ?? ''
      if (was.includes('\ufffd')) throw new Error('statusline.conf has signs in it that would get lost.')
      const to = by(was)
      const done = { text, isAlarm: false, undo: countingIn(was), made: blockIn(to) }
      if (to === was) return done
      await $.fs.write(next, to)
      if (was !== '' && blockIn(was) === '') await $.fs.write(`${path}${COPY}`, was)
      // Another chat may have changed it meanwhile. Then once more, with what it says now.
      if (times < 3 && (await look()) !== is) continue
      // The status bar may read it at any moment, so it changes in one step, or at least it changes: a link can't be replaced.
      await $.fs.rename(next, path).catch(async () => {
        await $.fs.write(path, to)
        await $.fs.remove(next).catch(() => undefined)
      })
      return done
    }
  } catch (error) {
    await $.fs.remove(next).catch(() => undefined)
    throw error
  }
}
/** Only its own change: what another chat picked after it stays. */
function undone(conf: string, last: Saved): string {
  if (last === null || last.undo === null || blockIn(conf) !== last.made) throw new Error('another chat has changed the settings since.')
  return withBlock(conf, last.undo)
}

// ---- The context ----

/** Claude Code says so after each turn only, and a turn can be long: so it is asked this often while one runs. */
const WATCH_MS = 3000
let watching: ReturnType<EngineInterface['clock']['every']> | undefined
/**
 * Where Claude Code compacts by itself, and the window it counts against. It knows best, with every setting and variable that
 * counts, but adds up the whole context to tell. So it is asked for another model or setting, or now and then when the context
 * grew.
 */
const COMPACT_MS = 5 * 60_000
/** When it couldn't say. */
const RETRY_MS = 30_000
/** With the panel open it is asked more often, as the panel tells what the context is filled with. */
const OPEN_MS = 15_000
let compacts: { model: string; tokens: number | null; window: number; at: number | null; parts: Part[] } | undefined
let askedAt = 0
let askFrom = 0
/** A setting changed, and it may be this one. */
let isUnsure = false

async function weighOnce($: EngineInterface): Promise<void> {
  const isOpen = await isPanelOpen($)
  if (!isOpen && (await modeNow($)) === 'off') return
  const now = await $.clock.now()
  const { context: { tokens = null, window: full }, cost } = await $.session.usage()
  // Two models with the same window can compact at different points.
  const model = `${await $.session.model().catch(() => '')} ${full}`
  if (isUnsure || (compacts !== undefined && compacts.model !== model) || ((now >= askFrom || (isOpen && now >= askedAt + OPEN_MS)) && compacts?.tokens !== tokens)) {
    isUnsure = false
    askedAt = now
    askFrom = now + RETRY_MS
    const all = (await $.session.usage({ breakdown: 'summary' }).catch(() => undefined))?.context.breakdown
    if (all !== undefined) {
      compacts = { model, tokens, window: all.rawMaxTokens, at: all.autoCompactThreshold ?? null, parts: partsOf(all.categories) }
      askFrom = now + COMPACT_MS
    } else if (compacts?.model !== model) compacts = undefined
  }
  if (isOpen) {
    const heard: Filling = { parts: compacts?.parts ?? [], usd: cost?.usd ?? null }
    if (JSON.stringify(heard) !== JSON.stringify(await read($, filling))) await update($, filling, () => heard)
  }
  const { window, at } = compacts ?? { window: full, at: null }
  if (!(window > 0)) return
  const heard: Context = { kind: 'context', tokens, window, compactAt: at }
  if (JSON.stringify(heard) !== JSON.stringify(await read($, context))) await update($, context, () => heard)
}

/** What takes room now, the biggest first. */
function partsOf(categories: readonly ContextCategory[] | undefined): Part[] {
  return (categories ?? [])
    .filter(({ kind, tokens }) => kind === 'used' && tokens > 0)
    .map(({ name, tokens, color }) => ({ name, tokens, color }))
    .sort((a, b) => b.tokens - a.tokens)
}

let weighing: Promise<void> | undefined
let isAskedAgain = false
/** One at a time. Asked again meanwhile, it looks once more, as the number may be older than that. */
function weigh($: EngineInterface): void {
  isAskedAgain = weighing !== undefined
  weighing ??= (async () => {
    do {
      isAskedAgain = false
      await weighOnce($).catch(() => undefined)
    } while (isAskedAgain)
    weighing = undefined
  })()
}

// ---- The limits ----

type Timer = ReturnType<EngineInterface['clock']['after']>
let atReset: Timer | undefined
/** What is measured before the first turn may be what the last session knew, so nobody knows how old it is. */
let hasWorked = false
/** The limits that Claude's last answer did not name. */
let missed: readonly string[] = []
/** Adds what was heard to what is known, and drops each limit once its window is over: the old number is wrong then. */
async function hear($: EngineInterface, heard: readonly Limit[], add = joined): Promise<void> {
  const now = await $.clock.now()
  const known = await read($, limits)
  // Joined again as it is written: another reading may have come in between.
  if (!isSame(add(known, heard, now), known)) await update($, limits, before => add(before, heard, now))
  const all = await read($, limits)
  void warn($).catch(() => undefined)
  atReset?.cancel()
  atReset = all.length === 0 ? undefined : $.clock.after(Math.min(...all.map(({ resetAt }) => resetAt)) - now + 1000, () => void hear($, []).catch(() => undefined))
}

/** None at all only counts right after an answer of Claude's: so it is with an API key. */
async function learn($: EngineInterface, heard: readonly Limit[], isAnswered = false): Promise<void> {
  if (heard.length === 0 && !isAnswered) return
  const all = heard.map(({ kind }) => kind)
  if ((await read($, limitKinds))?.join() !== all.join()) await update($, limitKinds, () => all)
}

/** Until when the chat is warm. Where Claude Code says nothing of its size, as right after a compact, neither does the row. */
const warmthOf = (is: SessionPromptCache | undefined): Warmth | null =>
  is?.expiresAt === undefined || is.recacheTokens === undefined ? null : { until: is.expiresAt, keeps: is.ttl === '1h' ? 3600e3 : 300e3, tokens: is.recacheTokens }
async function feel($: EngineInterface, is: SessionPromptCache | undefined): Promise<void> {
  const heard = warmthOf(is)
  if (JSON.stringify(heard) !== JSON.stringify(await read($, warmth))) await update($, warmth, () => heard)
}

/** Claude Code tells it once a turn is over. While Claude waits for the person in the middle of one, it has to be asked. */
const feelNow = async ($: EngineInterface): Promise<void> => feel($, (await $.session.usage()).promptCache)

/** Whether a person has this chat open. One that a program runs is not kept warm. */
let isAttended = false
let isNudging = false
/** Goes up with each turn and each other chat in this window: what was found out before that no longer counts. */
let uses = 0
/** Whether any limit is nearly used up, also one that has no bar here. One whose window is over says nothing any more. */
const isFull = (all: readonly SessionRateLimit[], now: number): boolean => all.some(({ percentUsed, resetsAt }) => percentUsed >= HIGH && !(resetsAt !== undefined && Date.parse(resetsAt) <= now))
let rates: readonly SessionRateLimit[] = []
/** What the row tells of it, as far as it is known here. */
async function keepNow($: EngineInterface, now: number): Promise<Known> {
  const [{ conf }, warm, was, some, ofModel, picked, used] = await Promise.all([dressNow($, now), read($, warmth), read($, keeping), read($, limits), read($, modelLimit), modeNow($), read($, usedModel)])
  const ms = isAttended && picked !== 'off' && !isFull(rates, now) ? keepMsIn(conf) : 0
  const isOther = ms > 0 && used !== null && (await $.session.model()) !== used
  return { warm, keeping: was, ms: isOther ? 0 : ms, limits: ofModel === null ? some : [...some, ofModel] }
}
/** Once a minute, between two turns. In the middle of one the question reads most of the chat at the full price (measured with a question open: 81k tokens in full, in a chat of 64k), so a chat that waits for an answer goes cold. */
async function keepWarm($: EngineInterface): Promise<void> {
  // Switched off, as it mostly is, it must cost nothing. The minute's look has just read the settings.
  if (isNudging || !isAttended || keepMsIn((await dressNow($, await $.clock.now())).conf) === 0) return
  isNudging = true
  try {
    if (!isDue(await keepNow($, await $.clock.now()), await $.clock.now())) return
    // It spends, so all is asked anew: another chat may have switched it off, or used up a limit. What changes fastest comes last.
    const before = uses
    dress = undefined
    const [[, cached], kept, shares] = await Promise.all([readKept($, 'statusline.conf', '.statusline-usage-cache'), $.store.get('mode'), $.store.get('limits')])
    if (modeOf(kept) === 'off') return
    const known = await keepNow($, await $.clock.now())
    const now = await $.clock.now()
    const ofModel = modelLimitFrom(cached!, '', now)
    const status = (await $.session.info()).state?.status
    const { promptCache, rateLimits } = await $.session.usage()
    const warm = warmthOf(promptCache)
    rates = rateLimits
    if (uses !== before || watching !== undefined || status !== 'idle' || isFull(rates, now) || warm === null || promptCache?.isWarm !== true) return
    if (!isDue({ ...known, warm, limits: [...known.limits, ...shared(shares), ...(ofModel === null ? [] : [ofModel])] }, now)) return
    const reply = await $.model.fork({ prompt: ASKS })
    const after = (await $.session.usage().catch(() => undefined))?.promptCache
    const then = await $.clock.now()
    // Used meanwhile, by the person or with another chat: then the hours start anew from there.
    await update($, keeping, (was): Keeping | null => (uses !== before ? null : nudged(warm, was, reply, warmthOf(after), then)))
    if (after !== undefined) await feel($, after)
  } finally {
    isNudging = false
  }
}

async function learnFromAnswer($: EngineInterface): Promise<void> {
  await learn($, limitsFrom((await $.session.usage()).rateLimits, 0), true)
}

/** Long enough to read it on coming back to the window. */
const WARNING_MS = 15_000
/** Whether somebody looks at the bars, as far as they can tell: null where that is unknown, undefined until they said so. */
let isWatched: boolean | null | undefined
const focus = { plugin: 'engine', key: 'focus' } as const
/** Whether somebody looks at this window. Claude Code knows it of a terminal that tells, once the focus has changed. */
async function lookedAt($: EngineInterface): Promise<boolean | null | undefined> {
  const known = await $.state.get(focus).catch(() => undefined)
  return known?.value === 'focused' ? true : known?.value === 'blurred' ? false : isWatched
}
let toldHere: Told = {}
/** The part of it that isn't written down for the other sessions: nobody may have seen it, or the writing failed. */
let unseen: Told = {}
/** Tells of a limit that is nearly used up: once for each window of it, in the one session somebody looks at. */
async function warn($: EngineInterface): Promise<void> {
  const isSeen = await lookedAt($)
  if (isSeen === false || isSeen === undefined || (await modeNow($)) === 'off') return
  const now = await $.clock.now()
  const [some, ofModel] = await Promise.all([read($, limits), read($, modelLimit)])
  for (const limit of some.length === 0 || ofModel === null ? some : [...some, ofModel]) {
    const { kind, resetAt } = limit
    const isHere = isTold(toldHere, limit)
    if (!isClose(limit, now) || (isHere && !(isSeen && isTold(unseen, limit)))) continue
    // At once, as this may be running twice.
    toldHere = { ...toldHere, [kind]: resetAt }
    const kept = await $.store.get('told', { isVersioned: true }).catch(() => undefined)
    const told = toldFrom(kept?.value)
    if (isTold(told, limit)) {
      unseen = without(unseen, kind)
      continue
    }
    // Where nobody may be looking it is told too, but another session may tell it again until somebody looks here.
    const done = isSeen && kept !== undefined ? await $.store.set('told', { ...told, [kind]: resetAt }, { ifVersion: kept.version }).catch(() => undefined) : undefined
    if (done?.isSet === false) {
      // Another session was first, with this limit or the other one. The next look tells.
      if (!isHere) toldHere = without(toldHere, kind)
      continue
    }
    unseen = done === undefined ? { ...unseen, [kind]: resetAt } : without(unseen, kind)
    if (!isHere) $.ui.toast(warningOf(limit, now), { timeoutMs: WARNING_MS })
  }
}

/** The status bar's script asks for it every ten minutes, so once a minute is often enough to look. */
async function lookAtModel($: EngineInterface, now: number): Promise<void> {
  const [text, kept] = await readKept($, 'statusline.conf', '.statusline-usage-cache')
  const heard = modelLimitFrom(kept!, text!, now)
  if (JSON.stringify(heard) !== JSON.stringify(await read($, modelLimit))) await update($, modelLimit, (): ModelLimit | null => heard)
}

const EVERY_MS = 60_000
let everyMinute: ReturnType<EngineInterface['clock']['every']> | undefined
let hasStill = false
/** Whether a promotion ran when the terminal's row was drawn last. */
let wasRunning: boolean | undefined
let newsSeen = '[null,null]'
/** Once a minute: what other sessions heard since, a still bar's countdown, a promotion that started or ended, and a context that was cleared or compacted. */
async function lookRound($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  await lookAtModel($, now).catch(() => undefined)
  const isOther = wasRunning !== undefined && isRunning((await dressNow($, now)).promo, now) !== wasRunning
  // What the status bar found since is told at the next drawing, so there has to be one.
  const { news, ready } = await dressNow($, now)
  const newest = JSON.stringify([news, ready])
  const isNews = newest !== newsSeen
  newsSeen = newest
  if (hasStill || isOther || isNews || (await isPanelOpen($))) await update($, minute, n => n + 1)
  // Not known where it could not be read: then it stays as it is.
  await followMode($).catch(() => undefined)
  weigh($)
  // With an API key there are no limits, and another session's are not this one's.
  if ((await read($, limits)).length > 0) await hear($, shared(await $.store.get('limits')))
}

/** All there is to know, when nothing is known yet. */
async function takeStock($: EngineInterface): Promise<void> {
  const kept = await modeNow($)
  await update($, mode, picked => picked ?? kept)
  // The status bar's script looks for this store's file to see that the add-on is in use. Written only while nothing stands there: what somebody picked stays.
  void $.store.set('mode', kept, { ifVersion: 0 }).catch(() => undefined)
  // The end of a turn is not heard during a reload.
  if ((await $.session.info().catch(() => undefined))?.state?.status === 'idle') change($, (is, now) => stopped(resumed(is, now), now), false)
  const { rateLimits, promptCache } = await $.session.usage()
  rates = rateLimits
  await feel($, promptCache)
  // How old these are is not said: they may be from before a reload.
  await learn($, limitsFrom(rateLimits, 0))
  await hear($, limitsFrom(rateLimits, 0))
  await lookAtHelpers($)
  await lookRound($)
}

const modeOf = (kept: unknown): Mode => (kept === 'still' || kept === 'off' ? kept : 'moving')
async function modeNow($: EngineInterface): Promise<Mode> {
  const known = await read($, mode)
  if (known !== null) return known
  return modeOf(await $.store.get('mode').catch(() => undefined))
}
/** What was kept for every chat when this one last looked, or wrote it down itself. */
let modeKept: Mode | undefined
/** Goes up when a `/bars` word picks the mode here, and again when that word is written down for every chat or could not be. Counted, since the same word can be typed twice. */
let modeWords = 0
/** How many of those words are not written down yet. */
let modeWrites = 0
/** `/bars off` in another chat is meant for this one too: what was picked there since the last look is picked here. */
async function followMode($: EngineInterface): Promise<void> {
  const before = modeWords
  const was = modeKept
  const kept = modeOf(await $.store.get('mode'))
  // A `/bars` word typed here while the answer was on its way is newer than that answer, and so is one that is not written down yet. So is what another look took over meanwhile (two can run at once: the minute's look, and the one after a /clear). The next look settles it.
  if (modeWords !== before || modeWrites > 0 || modeKept !== was) return
  const isNews = modeKept !== undefined && kept !== modeKept
  // Where it could not be taken over, it is still news at the next look.
  if (isNews) await update($, mode, () => kept)
  modeKept = kept
  if (isNews) void warn($).catch(() => undefined)
}

// ---- What shows ----

/** Whether the person has put the bars away with Claude Code's own `[-]`. */
let isHidden = false
/** The rows the terminal's band had when it was last on screen: put away, it may be given none. */
let rowsShown: number | undefined

/** What the status bar calls them. It drops the promotion early where room is short, and the words above may be all that tells it. */
const PARTS: Partial<Record<Above, string>> = { context: 'context', five_hour: 'usage_5h', seven_day: 'usage_7d', model_week: 'usage_model', promo: 'usage_promo', words: 'usage_promo' }
/** Undefined until the terminal drew its row. */
let barsAbove: Gauge['kind'][] | undefined
/** Whether the terminal has room for a limit's card with the promotion in it, and a mouse to point with. */
let hasCard = false
/** The promotion that such a card tells: the row keeps the one it was drawn with. */
let inCard: Promo | null = null
/** Which of the status bar's own words stand above, and how many columns those left of the bars take. */
let raisedAbove: Above[] = []
let leadWide = 0
/** Whether the row that tells of the agents is on the screen. Until it is, and where it has no room, Claude Code's list of them is never hidden. */
let isTelling = false
/** What `lower` is to be, and as it was written down last, or undefined when that is unsure. And whether the status bar's place has a row for it. */
let lowering: Lower | null = null
let loweredAs: string | undefined
let hasRowBelow = true
/** Whether this mod hears the tools itself. */
let hasHeard = false
/** The words to stand above, and as they were written down last, or undefined when that is unsure. */
let raising: Raised | null = null
let raisedAs: string | undefined
let standing: Above[] = []
/** What was written of it, or undefined when that is unsure. */
let written: string | undefined
const AGAIN_MS = 50
/** A drawing may not write, so it is done right after. The drawing may still be at it then and the write refused, so it is tried again, for two seconds. */
function soon($: EngineInterface, write: () => Promise<unknown>, giveUp: () => void, wait = 0, left = 40): void {
  $.clock.after(wait, () => void write().catch(() => (left > 0 ? soon($, write, giveUp, AGAIN_MS, left - 1) : giveUp())))
}
/** Called at each drawing, also to try again what could not be written. */
function standAbove($: EngineInterface, now: number): void {
  if (barsAbove === undefined) return
  const isTold = hasCard && isRunning(inCard, now) && barsAbove.some(kind => kind !== 'context')
  standing = [...barsAbove, ...(isTold ? (['promo'] as const) : []), ...raisedAbove]
  if (standing.join() === written) return
  written = standing.join()
  soon($, () => update($, above, () => standing), () => (written = undefined))
  soon($, () => tellBelow($), () => undefined)
}
/** The status bar's script still writes all its parts, so that they are there at once when these bars go. But it needn't make room for them. */
async function tellBelow($: EngineInterface): Promise<void> {
  // A Claude Code started from this one gets the word too, so it says whose it is.
  const id = await $.session.id()
  const parts = [...new Set(standing.flatMap(kind => PARTS[kind] ?? []))]
  await $.env.set('STATUSLINE_ABOVE', parts.length === 0 ? undefined : [id, ...parts].join(' '))
}

/** As many of the words as leave the bars their room, the first ones first. They never cost a bar or its note, as they can stand in the next row too. */
function leadFor(words: readonly Word[], gauges: readonly Fit[], columns: number): Word[] {
  const has = (room: number): string | null => {
    const { bars, width } = fitting(gauges, room)
    return width < GOOD ? null : `${bars.length} ${bars.filter(({ hasNote }) => hasNote).length}`
  }
  const bare = has(columns)
  for (let n = bare === null ? 0 : words.length; n > 0; n -= 1) if (has(columns - wideOf(sideBySide(words.slice(0, n))) - GAP) === bare) return words.slice(0, n)
  return []
}

// ---- What Claude is doing ----

/** One change after the other, in the order they were heard. */
let changes: Promise<void> = Promise.resolve()
function change($: EngineInterface, by: (is: Busy, now: number) => Busy, isStart = true): void {
  changes = changes.then(() => changeNow($, by, isStart)).catch(() => undefined)
}
/** From a drawing, which may not write: right after it, and again while the drawing is still at it. `by` has to give the same when it is done twice. */
function changeSoon($: EngineInterface, by: (is: Busy, now: number) => Busy): void {
  soon($, () => {
    const done = changes.then(() => changeNow($, by, false))
    changes = done.catch(() => undefined)
    return done
  }, () => undefined)
}
async function changeNow($: EngineInterface, by: (is: Busy, now: number) => Busy, isStart: boolean): Promise<void> {
  const known = await read($, busy)
  if (known === null && !isStart) return
  const now = await $.clock.now()
  // Changed as it is written: what was read can be from before the last change.
  const to = (was: Busy | null): Busy => by(was ?? IDLE, now)
  if (to(known) !== known) await update($, busy, to)
  hasHeard = true
}

/** What Claude is told in place of an answer when the person said no. Under other words it would count as failed. */
const isNo = (content: unknown): boolean => /^The user doesn't want to /.test(typeof content === 'string' ? content : String((content as { text?: unknown }[] | undefined)?.[0]?.text))
/** Heard as each row of the chat is kept: a call when Claude makes it, and its end when the answer is there. */
function hearRow($: EngineInterface, content: readonly { type: string; [field: string]: unknown }[]): void {
  const calls = content.filter(({ type }) => type === 'tool_use')
  const ends = content.filter(({ type }) => type === 'tool_result')
  if (calls.length === 0 && ends.length === 0) return change($, wentOn, false)
  change($, (was, now) => {
    let is = was
    for (const { id, name, input } of calls) is = started(is, { id: String(id), tool: String(name), input }, now)
    for (const { tool_use_id: id, is_error: isError, content: said } of ends) is = isError === true && isNo(said) ? refused(is, String(id), now) : ended(is, String(id), isError === true, now)
    return is
    // Of an end alone nothing can be told.
  }, calls.length > 0)
}

/** An agent mostly works on in the background, after its call was answered. While there is one it is looked again this often, should its end not be heard. */
const HELPERS_MS = 5000
let looking: Timer | undefined
/** Puts an agent's own chat on the screen, or the main one again. */
async function showChat($: EngineInterface, view: { agentId?: string }): Promise<void> {
  const { deny } = (await $.ui.view(view).catch(() => ({ deny: 'failed' }))) as { deny?: string }
  if (deny !== undefined) $.ui.toast(view.agentId === undefined ? 'Claude Code could not go back to the main chat.' : "Claude Code could not open this agent's chat. It may be gone by now.", { place: 'bar', key: 'agent-chat' })
}
/** Whose messages are the person's own. */
const BY_HAND: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk', 'unclassified'])
/** So many are kept when some of them are over. The ones at work all count. */
const HELPERS = 20
/** And so many of those whose end is news, where nobody writes a message for hours. */
const ENDED = 300
let looks = 0
let reported: Timer | undefined
/** After so many times without an answer in a row it is no longer asked for nobody. */
const MISSES = 3
let misses = 0
async function lookAtHelpers($: EngineInterface): Promise<void> {
  const mine = (looks += 1)
  const all = await $.agent.list().catch(() => null)
  // Somebody looked after this one did, and knows better.
  if (mine !== looks) return
  const before = await read($, helpers)
  const now = await $.clock.now()
  /** One whose end is news. One that was over when it was first seen is none. */
  const endOf = (id: string, status: string): { ended?: number } => {
    const was = before.find(one => one.id === id)
    return was === undefined || isAtWork({ status }) ? {} : isAtWork(was) ? { ended: now } : was.ended === undefined ? {} : { ended: was.ended }
  }
  // No answer is no news: what stood there stays, and it is asked again.
  const own = all?.filter(({ parentId, kind }) => kind === 'local_agent' && parentId === undefined)
    .map(({ id, description, label, type, status, startTime, hasRow, model, tokenCount, contextWindowSize, cost }): Helper => ({ id, about: clean(hushed(description || type)), at: startTime, isListed: hasRow, status, doing: clean(hushed(label ?? '')), type: clean(type), model: familyOf(model), tokens: tokenCount, window: contextWindowSize ?? 0, usd: cost?.usd ?? null, ...endOf(id, status) }))
  const busyOnes = own?.filter(isAtWork) ?? []
  // Claude Code forgets one that is over after a while. Told it is until the person's next message all the same, without a chat to open.
  const lost = before.filter(({ id, ended }) => ended !== undefined && own?.some(one => one.id === id) !== true).map(({ id: _, ...one }): Helper => one)
  const over = [...(own?.filter(one => !isAtWork(one)) ?? []), ...lost].sort((a, b) => b.at - a.at)
  const news = over.filter(({ ended }) => ended !== undefined).slice(0, ENDED)
  // Only those that are no news have to go when there are many.
  const at = own === undefined ? before : [...busyOnes, ...news, ...over.filter(one => !news.includes(one)).slice(0, Math.max(0, HELPERS - busyOnes.length - news.length))]
  misses = own === undefined ? misses + 1 : 0
  // Where nobody can say whether the panel is open, it may be.
  const isTabOpen = async (): Promise<boolean> => (await read($, tab)) === 'agents' && (await $.ui.panes().catch(() => null))?.some(({ id, isPlaced }) => id === PANEL && isPlaced) !== false
  const isWatched = at.some(isAtWork) || (misses > 0 && misses <= MISSES) || (await isTabOpen())
  if (mine !== looks) return
  looking?.cancel()
  looking = isWatched ? $.clock.after(HELPERS_MS, () => void lookAtHelpers($).catch(() => undefined)) : undefined
  if (JSON.stringify(at) !== JSON.stringify(before)) await update($, helpers, () => at)
  if (isWatched) await update($, looked, () => now)
}

/** For the row and its card. What is handed to a drawing may only be so long, and of many that are over they count the ends and name a few. */
const counted = (all: readonly Helper[]): Helper[] => {
  let n = 0
  return all.map(one => (isAtWork(one) || (n += 1) <= HELPERS ? one : { about: '', at: one.at, isListed: one.isListed, ...(one.status !== undefined && { status: one.status }), ...(one.ended !== undefined && { ended: one.ended }) }))
}

/** The person goes on, so agents that are over are no news any more. */
async function forgetEnds($: EngineInterface): Promise<void> {
  if (!(await read($, helpers)).some(({ ended }) => ended !== undefined)) return
  // One that looks right now would bring them back.
  looks += 1
  await update($, helpers, all => all.filter(({ id }) => id !== undefined).map(({ ended: _, ...one }): Helper => one))
  await lookAtHelpers($)
}

/** The numbers to show at this moment. `isOn` is false where there is nothing to say yet, or nobody wants to see it. */
async function showing($: EngineInterface, now: number, canMove: boolean): Promise<{ gauges: Gauge[]; from: number; isDemo: boolean; picked: Mode; isOn: boolean }> {
  const [known, ofModel, room, from, picked] = await Promise.all([read($, limits), read($, modelLimit), read($, context), read($, demoFrom), modeNow($)])
  // A timer stands still while the computer sleeps, so one may be over by now.
  const all = known.filter(({ resetAt }) => resetAt > now)
  // Nothing to say before the first answer.
  const gauges: Gauge[] = all.length > 0 || (room !== null && room.tokens !== null) ? [...(room === null ? [] : [room]), ...all, ...(all.length > 0 && ofModel !== null && ofModel.resetAt > now ? [ofModel] : [])] : []
  const isDemo = canMove && now - from < DEMO_MS
  return { gauges, from, isDemo, picked, isOn: isDemo || (picked !== 'off' && gauges.length > 0) }
}

// ---- Under the message box ----

/** About eight a second. Each is a drawing that goes through Claude Code, not one in the terminal's own hands as above. */
const UNDER_MS = 120
/** So many steps that nobody drew, and it stops by itself: a dialog is open, or the status bar is gone. */
const UNSEEN = 16
let pace: Pace | undefined
let stepping: ReturnType<EngineInterface['clock']['every']> | undefined
let unseenSteps = 0
/** The window lost the focus, by what was heard last. */
let isAway = false
/** The text as it was read last: it is the same for as long as nothing happens. */
let inText: { text: string; hasChat: boolean; rows: Row[] } | undefined

/** A drawing may not write, but it has long drawn when a step is due. */
function keepStepping($: EngineInterface, isMoving: boolean): void {
  unseenSteps = 0
  if (!isMoving) {
    stepping?.cancel()
    stepping = undefined
    return
  }
  stepping ??= $.clock.every(UNDER_MS, () => {
    unseenSteps += 1
    if (unseenSteps > UNSEEN) return keepStepping($, false)
    void update($, frame, n => (n + 1) % 1_000_000).catch(() => undefined)
  })
}
/** Nothing of it is drawn any more. */
function leaveUnder($: EngineInterface): void {
  if (pace === undefined && stepping === undefined) return
  pace = undefined
  keepStepping($, false)
}

type UnderScene = { demoFrom: number; isWorking: boolean; isHeld: boolean; hasChat: boolean; look: Look; isPlain: boolean; maxRows: number }
/**
 * The status bar's rows with its bars as they are at this moment, or null where there is nothing to move: no bar of its own in
 * the text, or more rows than fit, which Claude Code would cut.
 */
function underRows(text: string, { demoFrom: from, isWorking, isHeld, hasChat, look, isPlain, maxRows }: UnderScene, now: number): { rows: Styled[][]; isMoving: boolean } | null {
  // What the chat has used is told in the panel alone where somebody picked that, as above the message box.
  if (inText?.text !== text || inText.hasChat !== hasChat) inText = { text, hasChat, rows: rowsIn(text, hasChat ? undefined : isOfChat) }
  const { rows } = inText
  const spots = spotsIn(rows)
  if (spots.length === 0 || rows.length > maxRows) return null
  // The demo's numbers stand in for the real ones, each in its own bar.
  const demo = demoAt(now - from, now)
  const made = new Map((demo?.gauges ?? []).map(gauge => [gauge.kind, readingOf(gauge, now, look.says)]))
  const isStill = isHeld && demo === null
  const works = demo?.isWorking ?? isWorking
  pace ??= { kept: new Map(), last: now, wasWorking: false }
  const { bars, isMoving } = advance(pace, spots.map(spot => ({ kind: spot.kind, reading: made.get(spot.kind) ?? toldBy(spot) })), works, look.hasShine, isStill, now)
  const scene: Scene = { bars, columns: 0, t: now, isStill, look }
  const cells = (spot: Spot): Styled[] => cellsOf(spot, viewOf(bars.find(({ kind }) => kind === spot.kind)!, spot.width, false, scene), look.theme.pace, isPlain)
  return { rows: rows.map(row => drawnRow(row, cells, spot => made.get(spot.kind)?.percent.replace(/%$/, '') ?? null)), isMoving: (isMoving || demo !== null) && !isStill }
}

// ---- The panel ----

const PANEL = 'usage'
/** Whether it can be seen. The engine's word for it, which a reload of this module doesn't forget. */
const isPanelOpen = async ($: EngineInterface): Promise<boolean> => (await $.ui.panes().catch(() => [])).some(({ id, isPlaced }) => id === PANEL && isPlaced)

async function turnTo($: EngineInterface, side: Side): Promise<void> {
  await update($, tab, () => side)
  if (side === 'agents') await lookAtHelpers($)
}
/** Opens it, or closes it when it is open. Says what became of it. */
async function togglePanel($: EngineInterface, side: Side = 'usage'): Promise<'open' | 'closed' | 'narrow'> {
  const was = await read($, tab)
  await update($, tab, () => side)
  if (await isPanelOpen($)) {
    if (side !== 'usage' && was !== side) {
      await turnTo($, side)
      return 'open'
    }
    await $.ui.close({ id: PANEL })
    return 'closed'
  }
  // A question from last time is not asked again.
  await update($, compacting, (is): Compacting => (is === 'runs' ? is : null))
  // What was said of the last update is read by now.
  await update($, updating, was => (was.is === null || was.is === 'runs' ? was : { ...was, is: null }))
  await update($, saved, () => null)
  const { isPlaced } = await $.ui.open({ id: PANEL, title: 'Usage', columns: PANEL_WIDE, rows: PANEL_ROWS })
  if (!isPlaced) {
    await $.ui.close({ id: PANEL })
    return 'narrow'
  }
  // The panel says all that a card says.
  await update($, pointed, () => null)
  isUnsure = true
  weigh($)
  if (side === 'agents') void lookAtHelpers($).catch(() => undefined)
  return 'open'
}

/** Somebody else's words, as a hook's that said no: a colour or another control sign in them is no text, and a drawing with one in it is refused whole. */
function cut(text: string): string {
  const plain = text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim()
  return plain.length > 160 ? `${plain.slice(0, 159)}…` : plain
}
async function compactNow($: EngineInterface): Promise<void> {
  if ((await read($, compacting)) === 'runs') return
  await update($, compacting, (): Compacting => 'runs')
  const said = await $.session.compact().then(
    // It says how many tokens there are afterwards, but leaves out the tools and the memory files, so that is not the context's size.
    ({ skip }): Compacting => (skip === undefined ? { text: "Done. The new size shows after Claude's next answer.", isAlarm: false } : { text: cut(`Not compacted: ${skip}`), isAlarm: true }),
    (error: unknown): Compacting => ({ text: cut(`Not compacted: ${error instanceof Error ? error.message : String(error)}`), isAlarm: true }),
  )
  await update($, compacting, () => said)
  isUnsure = true
  weigh($)
}

// ---- A new version ----

const UPDATE_MS = 3 * 60_000
const NOT_YET = 'GitHub does not hand it out yet. Try again in a few minutes.'
async function bashHere($: EngineInterface): Promise<string> {
  if ((await $.session.info()).platform !== 'windows') return 'bash'
  const [picked, git] = await Promise.all([$.env.get('CLAUDE_CODE_GIT_BASH_PATH'), folder($).then(cwd => $.process.run(['git', '--exec-path'], { cwd })).then(({ stdout }) => bashBeside(stdout)).catch(() => null)])
  const found = picked || git
  if (!found) throw new Error('Git Bash was not found.')
  return found
}
/** Runs it, gives what it wrote, and throws what it says went wrong. */
async function must($: EngineInterface, argv: readonly string[]): Promise<string> {
  const { exitCode, stdout, stderr } = await $.process.run(argv, { timeoutMs: UPDATE_MS })
  if (exitCode !== 0) throw new Error(whyOf(stdout.trim() || stderr))
  return stdout
}
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))
/** The status bar first: its files are checked and changed in one step. Then this mod, which is there from the next start of Claude Code. Each may fail without the other. */
async function bringUp($: EngineInterface, { to, bar, mod }: News, ready: string | null): Promise<Updating> {
  const wrong: string[] = []
  // One that an earlier try brought is still there.
  let { mod: has } = await read($, updating)
  const bash = await bashHere($)
  if (bar !== null) {
    try {
      await must($, [bash, `${await folder($)}/statusline-command.sh`, '--update'])
      const [is] = await readKept($, '.statusline-version')
      // GitHub can hand out the old number for some minutes after a new one is out.
      if (!isThere(is!.trim(), to)) throw new Error(NOT_YET)
    } catch (error) {
      wrong.push(`Status bar not updated: ${reasonOf(error)}`)
    }
  }
  if (mod !== null) {
    try {
      const store = storeOf($.plugin.root)!
      // By the shell, as `claude` is a script in some installs.
      const claude = (...words: string[]): Promise<string> => must($, [bash, '-c', 'claude "$@"', 'claude', 'plugin', ...words])
      await claude('marketplace', 'update', store)
      const is = nowIn(await claude('update', `usage-bars@${store}`, '--json'))
      if (is === null || !isThere(is, to)) throw new Error(NOT_YET)
      has = is
    } catch (error) {
      wrong.push(`Moving bars not updated: ${reasonOf(error)}`)
    }
  }
  const good = [has, ready].some(one => one !== null && isThere(one, to)) ? 'Start Claude Code again to get the new moving bars.' : ''
  if (wrong.length === 0) return { is: { text: `Done, you have ${to} now. ${good}`.trim(), isAlarm: false }, mod: has, to: null }
  return { is: { text: [...wrong.map(cut), good && `The moving bars are updated. ${good}`].filter(one => one !== '').join(' '), isAlarm: true }, mod: has, to }
}
async function updateNow($: EngineInterface): Promise<void> {
  const { news, ready } = await dressNow($, await $.clock.now())
  if (news === null) return
  // Two presses in a row are one.
  let isMine = false
  await update($, updating, (was): Updating => ((isMine = was.is !== 'runs'), { ...was, is: 'runs' }))
  if (!isMine) return
  const done = await bringUp($, news, ready).catch((error: unknown): Partial<Updating> => ({ is: { text: cut(`Not updated: ${reasonOf(error)}`), isAlarm: true }, to: news.to }))
  await update($, updating, was => ({ ...was, ...done }))
  dress = undefined
  await update($, minute, n => n + 1)
}
/** The panel's first side, open or not. A press says to show it, never to close it. */
async function showNews($: EngineInterface): Promise<void> {
  if (await isPanelOpen($)) return turnTo($, 'usage')
  if ((await togglePanel($)) === 'narrow') $.ui.toast('This window is too narrow for the panel. Type /bars panel instead.', { place: 'bar', key: 'panel' })
}

/** The card with its border and a blank on each side. */
const CARD_WIDE = WORDS_WIDE + 4
/** So far up the card may go to get clear of Claude Code's own lines. */
const LIFT_ROWS = 12
/** A limit's three lines, and the promotion's or the note of one model's: no limit has both. In less the promotion stays in the status bar. */
const CARD_ROWS = FRAME_ROWS + 4

/** So many rows for the band leave one for a gap. */
const ROOMY = 5

/** Where the session runs: nothing moves in VS Code's panel. */
let isInPanel = false

/** Runs as one row that is cut at the edge. */
const rowOf = ({ Text, Link }: Pick<ElementTable, 'Text' | 'Link'>, runs: readonly Styled[], isPlain: boolean): RenderElement => (
  <Text wrap="truncate-end">
    {runs.map(({ text, color, dim, bold, href }) => {
      const one = (
        <Text {...(color !== undefined && !isPlain && { color })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
          {text}
        </Text>
      )
      return href === undefined ? one : <Link href={href}>{one}</Link>
    })}
  </Text>
)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'bars', description: 'Moving context and usage bars: on, still, off, under, above, split, panel, agents, settings or demo', immediate: true }).catch(() => undefined)
    isInPanel = e.surface === 'vscode'
    isAttended = e.isInteractive
    void takeStock($).catch(() => undefined)
    // An update or a compact that a reload cut off tells nobody how it went, and must not keep the button away.
    void update($, updating, was => (was.is === 'runs' ? { ...was, is: null } : was)).catch(() => undefined)
    void update($, compacting, was => (was === 'runs' ? null : was)).catch(() => undefined)
    // After a reload nobody would take the old one away.
    void update($, pointed, () => null).catch(() => undefined)
    everyMinute?.cancel()
    everyMinute = $.clock.every(EVERY_MS, () => {
      // Nothing is drawn that could tell.
      isWatched ??= null
      // One after the other: what other chats heard counts here too.
      void lookRound($)
        .catch(() => undefined)
        .then(() => keepWarm($))
        .catch(() => undefined)
    })

    return next(e)
  })

  // Switched off in the list of plugins, or taken out: nothing draws above from here on, and nobody else would give the status bar its room back.
  on('session.end', async ($, e, next) => {
    written = undefined
    leaveUnder($)
    await $.env.set('STATUSLINE_ABOVE', undefined).catch(() => undefined)
    return next(e)
  })

  // A `/clear` or a resume forgets every number here, and starts no session.
  on('session.load', async ($, e, next) => {
    uses += 1
    const done = await next(e)
    uses += 1
    written = undefined
    raisedAs = undefined
    loweredAs = undefined
    void takeStock($).catch(() => undefined)
    return done
  })

  // Raised again after a reload in the middle of a turn.
  on('session.state', ($, e, next) => {
    watching?.cancel()
    watching = e.status === 'busy' ? $.clock.every(WATCH_MS, () => weigh($)) : undefined
    if (e.status === 'busy') hasWorked = true
    if (e.status === 'waiting') void feelNow($).catch(() => undefined)
    // The turn says itself when it starts and ends. Where nobody heard that, this does.
    const why = e.waitingFor ?? ''
    // A dialog that the person opened is no question of Claude's.
    if (e.status === 'waiting' && why !== 'dialog open') change($, (is, now) => paused(is, why, now), false)
    else change($, (is, now) => (e.status === 'idle' ? stopped(resumed(is, now), now) : resumed(is, now)), false)
    weigh($)

    return next(e)
  })

  on('session.append', { door: ['response', 'tool-result'] }, ($, e, next) => {
    // An agent's own tools are its own.
    if (e.agentId === undefined) hearRow($, e.message.content)
    return next(e)
  })
  // Several calls are made at once, may wait for a yes, and mostly run one after the other. So a command's time is only known from here.
  on('tool.run', { tool: ['Bash', 'PowerShell'] }, async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    const [id, { tool, command, run_in_background: isBehind }] = [String(e.tool_use_id), e as unknown as { tool: string; command: string; run_in_background?: boolean }]
    change($, (is, now) => ran(is, id, tool, command, now))
    let done: unknown
    try {
      const is = await next(e)
      done = is
      return is
    } finally {
      const { backgroundTaskId } = ((done as { result?: unknown } | undefined)?.result ?? {}) as { backgroundTaskId?: string }
      change($, (is, now) => halted(is, id, isBehind === true || backgroundTaskId !== undefined, now), false)
    }
  })
  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) uses += 1
    if (e.agentId === undefined) change($, begun)
    return next(e)
  })
  on('turn.complete', ($, e, next) => {
    // By Esc, or by an error.
    const isCut = e.reason !== 'answer'
    if (e.agentId === undefined) change($, (is, now) => stopped(is, now, isCut), false)
    if (e.agentId === undefined) void $.session.model().then(is => update($, usedModel, () => is)).catch(() => undefined)
    if (e.agentId === undefined && !isCut) void learnFromAnswer($).catch(() => undefined)
    return next(e)
  })
  // An agent that is over starts a turn as well, with a message of its own.
  on('prompt.submit', ($, e, next) => {
    if (BY_HAND.has(e.origin.kind)) void forgetEnds($).catch(() => undefined)
    return next(e)
  })
  on('agent.spawn', async ($, e, next) => {
    const done = await next(e)
    void lookAtHelpers($).catch(() => undefined)
    return done
  })
  // It still counts as running while its report is handed over.
  on('agent.report', ($, e, next) => {
    // Many can report at once, and one look sees them all.
    reported ??= $.clock.after(300, () => {
      reported = undefined
      void lookAtHelpers($).catch(() => undefined)
    })
    return next(e)
  })

  // Pushed after each turn, and when a window moves a whole point.
  on('session.measure', async ($, e, next) => {
    rates = e.rateLimits
    if (e.changed.includes('context')) weigh($)
    if (e.changed.includes('promptCache')) await feel($, e.promptCache)
    await learn($, limitsFrom(e.rateLimits, 0))
    if (e.changed.includes('rateLimits')) {
      if (e.rateLimits.length === 0) await update($, limits, () => [])
      else if (!hasWorked) await hear($, limitsFrom(e.rateLimits, 0))
      else {
        const now = await $.clock.now()
        const fresh = limitsFrom(e.rateLimits, now)
        // After a login to an account that has one limit less, the old one would stand until its window is over.
        const out = leftOut(e.rateLimits.map(({ kind }) => kind))
        const stays = ['five_hour', 'seven_day'].filter(kind => !out.includes(kind) || !missed.includes(kind))
        missed = out
        await hear($, fresh, (known, heard, at) => answered(known, heard, stays, at))
        await $.store
          .get('limits')
          .then(kept => $.store.set('limits', answered(shared(kept), fresh, stays, now)))
          .catch(() => undefined)
      }
    }

    return next(e)
  })

  // `/autocompact` and the rows of `/config` can move the point where Claude Code compacts.
  on('command.run', { command: 'autocompact' }, async ($, e, next) => {
    const done = await next(e)
    isUnsure = true
    weigh($)
    return done
  })
  on('state.set', { plugin: 'engine', key: 'focus' }, async ($, e, next) => {
    const done = await next(e)
    isAway = (e as { value?: unknown }).value === 'blurred'
    // The bars under the message box only move for someone who looks, and nothing else tells their drawing.
    if (pace !== undefined) void update($, frame, n => n + 1).catch(() => undefined)
    void warn($).catch(() => undefined)
    return done
  })
  on('config.set', async ($, e, next) => {
    const done = await next(e)
    isUnsure = true
    weigh($)
    return done
  })

  on('command.run', { command: 'bars' }, async ($, e) => {
    // Claude Code's own `[-]` hides them without a word to the mod, and only a person can take that back.
    const hint = isHidden ? ' But they are hidden by the [-]. Press ctrl+x ctrl+a to show them.' : ''
    const word = e.args.trim().toLowerCase()
    // Only its own words: `constructor` is a name every object has.
    const said = Object.prototype.hasOwnProperty.call(SAYS, word) ? SAYS[word] : undefined
    if (said !== undefined) {
      const [picked, text] = said
      // Counted before anything is waited for: what the store answers a look from before this word must not undo it.
      modeWords += 1
      modeWrites += 1
      try {
        await update($, mode, () => picked)
        // Kept for the chats that start later, and the open ones follow within a minute. What another chat picks after this is news here too.
        await $.store.set('mode', picked).then(() => (modeKept = picked), () => undefined)
      } finally {
        modeWords += 1
        modeWrites -= 1
      }
      weigh($)
      void warn($).catch(() => undefined)
      return { text: picked === 'off' ? text : text + hint, isTextDisplayOnly: true }
    }
    if (word === 'panel' || word === 'agents' || word === 'settings') {
      const became = await togglePanel($, word === 'panel' ? 'usage' : word)
      return { text: became === 'open' ? `Panel opened. /bars ${word} closes it.` : became === 'closed' ? 'Panel closed.' : 'There is no room for the panel here.', isTextDisplayOnly: true }
    }
    if (word === 'under' || word === 'above' || word === 'split') {
      if (!(await dressNow($, await $.clock.now())).hasBar) return { text: word === 'under' ? 'Under the message box the bars are the status bar\'s own, and that is not installed here.' : 'The status bar is not installed here, so the bars are always above the message box.', isTextDisplayOnly: true }
      save($, is => changed(is, word === 'under' ? { bars_under: true } : { bars_under: false, words_under: word === 'split' }), 'Saved.')
      await saving
      const done = await read($, saved)
      if (done?.isAlarm) return { text: done.text, isTextDisplayOnly: true }
      return { text: `${PLACED[word]}${(await modeNow($)) === 'off' ? ' They are off now: /bars on shows them.' : ''}`, isTextDisplayOnly: true }
    }
    if (word !== 'demo') {
      const now = await modeNow($)
      // The word a person types for it is `on`.
      return { text: `Moving bars: ${now === 'moving' ? 'on' : now}.${(now !== 'off' && hint) || ' Type /bars on, still, off, under, above, split, panel, agents, settings or demo.'}`, isTextDisplayOnly: true }
    }
    if (isInPanel) return { text: 'The bars only move in the terminal and the desktop app, so there is no demo here.', isTextDisplayOnly: true }
    const now = await $.clock.now()
    await update($, demoFrom, () => now)
    // Without real numbers there is nothing left to show after it.
    $.clock.after(DEMO_MS + 500, () => void update($, demoFrom, from => (from === now ? 0 : from)).catch(() => undefined))
    $.clock.after(DEMO_CLOSE_MS, () => {
      const five = demoAt(DEMO_CLOSE_MS, now + DEMO_CLOSE_MS)?.gauges.find(one => one.kind === 'five_hour')
      if (five?.kind === 'five_hour') $.ui.toast(`Demo: ${warningOf(five, now + DEMO_CLOSE_MS)}`, { timeoutMs: WARNING_MS })
    })
    return { text: `Playing the demo for ${DEMO_MS / 1000} seconds, with made-up numbers.${hint}`, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    isHidden = e.props.isCollapsed
    const now = await $.clock.now()
    if (e.surface === 'mobile' || e.props.hasSurvey) {
      isWatched = undefined
      if (e.surface === 'terminal') {
        barsAbove = []
        isTelling = false
        raisedAbove = []
        standAbove($, now)
      }
      return next(e)
    }
    // Drawn again when a setting was changed, and read then too.
    await read($, saved)
    const [{ gauges: all, from, isDemo, picked, isOn: isWanted }, { look, isPlain, promo, conf, hasBar, news, ready }, stands] = await Promise.all([showing($, now, e.surface !== 'vscode'), dressNow($, now), read($, updating)])
    // Only a terminal has a status bar under the message box: there they move then, and nothing stands here.
    if (e.surface === 'terminal' && hasBar && isUnder(conf)) {
      barsAbove = []
      isTelling = false
      raisedAbove = []
      inCard = promo
      wasRunning = isRunning(promo, now)
      standAbove($, now)
      // Nothing is drawn that could tell.
      isWatched = null
      return next(e)
    }
    const hidden = hiddenIn(conf)
    const gauges = all.filter(({ kind }) => !hidden.includes(kind))
    const isOn = isWanted && (isDemo || gauges.length > 0)
    // The terminal puts it right under the last line of the chat. Where rows are short, that line is worth more than a gap.
    // Put away with the [-], it is only out of sight: the status bar stays as short as it was, and does not get its own bars back.
    if (e.surface === 'terminal' && !e.props.isCollapsed) rowsShown = e.props.maxRows
    const rows = e.surface === 'terminal' && e.props.isCollapsed ? Math.max(e.props.maxRows, rowsShown ?? ROOMY) : e.props.maxRows
    const isApart = e.surface === 'terminal' && rows >= ROOMY
    // In the gap, which is there anyway. Without one the status bar tells of its own new version as ever.
    const isNews = isApart && news !== null && !e.props.isCollapsed
    // It is here already, and only Claude Code has to start again. What still has to be brought goes first.
    const isReady = isApart && news === null && ready !== null && !e.props.isCollapsed
    const word = isNews ? { to: news!.to, isReady: false } : isReady ? { to: ready!, isReady } : null
    // The demo's numbers stand for nothing, so it changes nothing below.
    const isThere = e.surface === 'terminal' && picked !== 'off' && rows > 0
    const told = readAll(gauges, now, look.says)
    const wide = e.props.bodyColumns
    const known = fitting(told, wide).bars.map(({ bar }) => bar.kind)
    const [words, doing, agents, warm] = isThere && known.length > 0 ? await Promise.all([read($, raised), read($, busy), read($, helpers), read($, warmth)]) : [null, null, [], null]
    const kept = warm === null || (doing !== null && doing.waits !== null) ? null : keptTill({ ...(await keepNow($, now)), warm }, now)
    hasHeard = doing !== null
    // A row each while there are any: the bars, the words, what Claude is doing, and the gap last.
    // Claude Code keeps the status bar's row under the message box, empty or not: so the folder and the numbers can stand there, and the bars need a row less.
    const isLowered = e.surface === 'terminal' && isSplit(conf) && hasRowBelow
    const hasWords = words !== null && (isLowered || rows >= 2)
    const hasActivity = isSet(conf, 'show_activity')
    const isLive = doing !== null && hasActivity
    const hasCounts = isSet(conf, 'show_tool_counts')
    const written = words === null || !hasActivity ? '' : isLive || hasCounts ? words.busy : uncounted(words.busy)
    const hasBusy = (isLive || written !== '') && rows >= (hasWords && !isLowered ? 3 : 2)
    if (e.surface === 'terminal') {
      barsAbove = isThere ? known : []
      raisedAbove = [...(hasWords ? (['words'] as const) : []), ...(hasBusy || (written === '' && words !== null && words.busy !== '') ? (['busy'] as const) : []), ...(isNews && isOn ? (['news'] as const) : [])]
      inCard = promo
      wasRunning = isRunning(promo, now)
      // Drawn again too when there is a card for the promotion now, or none any more.
      await Promise.all([read($, minute), read($, above)])
      standAbove($, now)
    }
    if (!isOn) {
      isWatched = undefined
      if (e.surface === 'terminal') isTelling = false
      return next(e)
    }
    if (e.surface === 'terminal') isTelling = hasBusy && isLive && !e.props.isCollapsed

    if (e.surface === 'vscode') {
      await read($, minute)
      hasStill = true
      const { Box, Svg, Text } = $.ui.resolve(e)

      return (
        <Box alignItems="center" gap="md">
          {gauges.map(gauge => {
            const { name, used, percent, marker, note, isOver } = readingOf(gauge, now, look.says)
            const line = marker === null ? '' : `, ${gauge.kind === 'context' ? 'compacts at' : 'even pace'} ${Math.round(marker)}%`
            return (
              <Box alignItems="center" gap="xs">
                <Text dimColor>{name}</Text>
                <Svg source={gaugeSvg(look, used ?? 0, marker)} alt={`${name} ${percent} used${line}`} />
                <Text tabular>{percent}</Text>
                <Text tabular {...(isOver ? { color: 'warning' } : { dimColor: true })}>
                  {note}
                </Text>
              </Box>
            )
          })}
        </Box>
      )
    }

    // The classic layout writes over its last lines, so there they hold still.
    const isStill = e.props.isCollapsed || (!isDemo && (picked === 'still' || (e.surface === 'terminal' && e.viewport?.isFullscreen === false)))
    const { Box, Button, Client, Link, Text } = $.ui.resolve(e)
    // Told by the card of a limit.
    const isTold = hasCard && isRunning(promo, now) && known.some(kind => kind !== 'context')
    const { lead, left, right } = hasWords ? sorted(withoutBars(words.words, [...known, ...hidden, ...(isTold ? (['promo'] as const) : []), ...(isNews ? (['news'] as const) : [])], promo?.label), goneIn(conf), isSet(conf, 'show_chat_above')) : { lead: [], left: [], right: [] }
    const beside = leadFor(lead, told, wide)
    const taken = beside.length === 0 ? 0 : wideOf(sideBySide(beside)) + GAP
    if (e.surface === 'terminal') {
      leadWide = taken
      const down = hasWords && isLowered ? { lead: beside.length, wide } : null
      if (JSON.stringify(down) !== loweredAs) {
        loweredAs = JSON.stringify(down)
        // Written as it stands by then: an older one that had to wait must not land on a newer one.
        lowering = down
        soon($, () => update($, lower, () => lowering), () => (loweredAs = undefined))
      }
    }
    const under = wordsRow(beside.length === 0 ? [...lead, ...left] : [...left, ...lead.slice(beside.length)], right, wide)
    const columns = wide - taken
    const drawn = (runs: readonly Styled[]): RenderElement => rowOf({ Text, Link }, runs, isPlain)

    return (
      <Box mono flexDirection="column" width="100%" {...(isApart && word === null && { marginTop: 1 })}>
        {word !== null && wordOf({ Box, Button, Text }, word, { columns: wide, hasIcons: valueIn(conf, 'use_icons') !== 'false', isPlain, isBusy: stands.is === 'runs', open: () => void showNews($).catch(() => undefined) })}
        <Box width="100%" height={1}>
          {taken > 0 && (
            <Box width={taken} flexShrink={0}>
              {drawn(sideBySide(beside))}
            </Box>
          )}
          <Client
            key="bars"
            module="./bars.tsx"
            width={taken > 0 ? columns : '100%'}
            height={1}
            props={{ gauges, promo, demoFrom: from, isWorking: e.props.isWorking, columns, look, isSmooth: e.surface === 'desktop', isPlain, isStill }}
          />
        </Box>
        {!isLowered && under.length > 0 && <Box height={1}>{drawn(under)}</Box>}
        {hasBusy &&
          (isLive ? (
            <Client key="activity" module="./activity.tsx" width="100%" height={1} props={{ busy: doing, helpers: counted(agents.filter(one => isAtWork(one) || one.ended !== undefined)).map(one => ({ ...one, isListed: one.isListed === true && !(e.surface === 'terminal' && isListHidden(conf, hasBar)), ...(!isSet(conf, 'show_cost') && { usd: null }) })), todo: words === null ? '' : todoOf(words.busy), warmth: isSet(conf, 'bars_warm') && warm !== null ? { ...warm, ...(kept !== null && { kept }) } : null, columns: wide, look, hasCounts, hasEmoji: isSet(conf, 'bars_emoji'), isPlain, isStill }} />
          ) : (
            <Box height={1}>{drawn(styled(written))}</Box>
          ))}
      </Box>
    )
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const kinds = await read($, above)
    const now = await $.clock.now()
    const { promo, conf, look, isPlain, hasBar, bar } = await dressNow($, now)
    // Drawn again at each step, and when a setting, the mode or the demo changed. Asked first: what is written further down must not wait behind a drawing.
    const [picked, from, lowered] = await Promise.all([modeNow($), read($, demoFrom), read($, lower), read($, saved), read($, frame)])
    const isBelow = hasBar && isUnder(conf) && e.props.text !== null && (picked !== 'off' || now - from < DEMO_MS)
    if (isBelow && pace === undefined) isAway = (await $.state.get(focus).catch(() => undefined))?.value === 'blurred'
    // Where the card's is over or another one by now, only the status bar tells it.
    const isTheSame = isRunning(inCard, now) && inCard.label === promo?.label && inCard.to === promo.to
    // Right after an update it still tells of the version that is there by now.
    const is = e.props.text ?? ''
    const newest = toldIn(is)
    const all = newest !== null && isThere(bar, newest) ? withoutBars(is, ['news']) : is
    const said = saidBy(all)
    // Where the tools are heard here, its own line about them would only be written down for nothing.
    const up = said && hasHeard ? { ...said, busy: todoOf(said.busy) } : said
    if (JSON.stringify(up) !== raisedAs) {
      raisedAs = JSON.stringify(up)
      raising = up
      soon($, () => update($, raised, () => raising), () => (raisedAs = undefined))
    }
    if (isBelow) {
      // As above: still where somebody asked for that, where nobody looks, and in the classic layout.
      const isHeld = picked === 'still' || isAway || e.viewport?.isFullscreen === false
      const under = underRows(all, { demoFrom: from, isWorking: e.props.isWorking, isHeld, hasChat: isSet(conf, 'show_chat_above'), look, isPlain, maxRows: e.props.maxRows }, now)
      keepStepping($, under?.isMoving ?? false)
      if (under !== null) {
        const { Box, Link, Text } = $.ui.resolve(e)
        return (
          <Box flexDirection="column" width="100%">
            {under.rows.map(runs => (
              <Box height={1}>{rowOf({ Text, Link }, runs, isPlain)}</Box>
            ))}
          </Box>
        )
      }
    } else leaveUnder($)
    // Whoever draws above the message box has to know whether there is a row here.
    if (e.props.maxRows >= 1 !== hasRowBelow) {
      hasRowBelow = e.props.maxRows >= 1
      soon($, () => update($, minute, n => n + 1), () => undefined)
    }
    if (lowered !== null && said !== null && kinds.includes('words') && e.props.maxRows >= 1) {
      // The same words as above the box, less the ones that stand beside the bars there.
      const { lead, left, right } = sorted(withoutBars(said.words, [...kinds, ...hiddenIn(conf)], promo?.label), goneIn(conf), isSet(conf, 'show_chat_above'))
      // Its row starts further in than the bars, and ends where they end.
      const inset = Math.max(0, Math.floor(((e.viewport?.columns ?? e.props.columns) - e.props.columns) / 2))
      const row = wordsRow(lowered.lead === 0 ? [...lead, ...left] : [...left, ...lead.slice(lowered.lead)], right, Math.max(1, Math.min(e.props.columns, lowered.wide - inset)))
      const rest = kinds.includes('busy') || e.props.maxRows < 2 ? '' : said.busy
      if (row.length > 0) {
        const { Box, Link, Text } = $.ui.resolve(e)
        return (
          <Box flexDirection="column" width="100%">
            <Box height={1}>{rowOf({ Text, Link }, row, isPlain)}</Box>
            {rest !== '' && <Box height={1}>{rowOf({ Text, Link }, styled(rest), isPlain)}</Box>}
          </Box>
        )
      }
    }
    const text = leftBelow(all, kinds, isTheSame ? promo?.label : undefined)
    if (e.props.text === null || text === e.props.text) return next(e)
    if (text !== '' && text.split('\n').length > e.props.maxRows) {
      // Claude Code cuts a changed text where rows are short, and an unchanged one never. With its words above, the rest is not worth telling them twice.
      return kinds.includes('words') ? next({ ...e, props: { ...e.props, text: '' } }) : next(e)
    }
    return next({ ...e, props: { ...e.props, text } })
  })

  on('ui.message', async ($, e, next) => {
    if (e.element === 'bars') {
      const { card, isClick, isWatched: is } = e.data as { card: Card | null; isClick: boolean; isWatched: boolean | null }
      if (is !== isWatched) {
        isWatched = is
        void warn($).catch(() => undefined)
      }
      const became = isClick ? await togglePanel($) : (await isPanelOpen($)) ? 'open' : 'closed'
      await update($, pointed, () => (card === null || became === 'open' ? null : { ...card, left: card.left + (e.surface === 'terminal' ? leadWide : 0), surface: e.surface }))
      // Claude Code opens nothing by itself in a narrow window, and a click on a drawing doesn't count as asking.
      if (became === 'narrow') $.ui.toast('This window is too narrow for a click to open the panel. Type /bars panel instead.', { place: 'bar', key: 'panel' })
    }
    if (e.element === 'activity') {
      const { card, isClick } = e.data as { card: Card | null; isClick: boolean }
      const became = isClick ? await togglePanel($, 'agents') : null
      if (became === 'narrow') $.ui.toast('This window is too narrow for a click to open the panel. Type /bars agents instead.', { place: 'bar', key: 'panel' })
      const isOpen = became === null ? await isPanelOpen($) : became === 'open'
      await update($, pointed, () => (card === null || isOpen ? null : { ...card, surface: e.surface }))
    }
    return next(e)
  })

  // The row above is cut at its own edges, so the card hangs from a cell of no width at the prompt's right end, which moves nothing.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const { floatColumns, floatRows } = e.props
    if (e.surface === 'terminal') {
      const now = await $.clock.now()
      hasCard = floatColumns >= CARD_WIDE && floatRows >= CARD_ROWS && (await dressNow($, now)).hasMouse
      standAbove($, now)
    }
    const card = await read($, pointed)
    if (card === null || card.surface !== e.surface || (e.surface !== 'terminal' && e.surface !== 'desktop')) return next(e)
    if (floatColumns < CARD_WIDE || floatRows < card.lines.length + FRAME_ROWS || !(await showing($, await $.clock.now(), true)).isOn) return next(e)
    // It starts where its bar starts, or as near to that as it may. The terminal keeps it to the 40 columns on the right.
    const row = e.surface === 'terminal' ? (e.viewport?.columns ?? card.columns) : card.columns
    const right = Math.max(0, Math.min(floatColumns, Math.round(row - card.left)) - CARD_WIDE)
    const { Box, Client } = $.ui.resolve(e)
    const hasRow = floatRows > card.lines.length + FRAME_ROWS
    const { title, percent, isHigh, lines } = card
    const floating: Floating = { title, percent, isHigh, lines, note: hasRow ? card.note : null, bonus: hasRow ? card.bonus : null }

    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={right} width={CARD_WIDE}>
          <Client key="card" module="./float.tsx" width={CARD_WIDE} height={Math.min(floatRows, rowsOf(floating) + LIFT_ROWS)} props={floating} />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANEL }, async ($, e) => {
    const now = await $.clock.now()
    const [{ gauges }, known, words, stands, side, said, ofModel, has] = await Promise.all([showing($, now, false), read($, filling), read($, raised), read($, compacting), read($, tab), read($, saved), read($, modelLimit), read($, limitKinds), read($, minute)])
    const agents = await read($, helpers)
    if (side === 'agents') await read($, looked)
    const isMore = await read($, more)
    const [{ look, isPlain, promo, conf, hasBar, news, ready, own }, renewing] = await Promise.all([dressNow($, now), read($, updating)])
    const elements = $.ui.resolve(e)
    const { Box } = elements
    const put = (to: Compacting) => (): void => void update($, compacting, was => (was === 'runs' ? was : to)).catch(() => undefined)
    const isTerminal = e.surface === 'terminal'
    const told = chatIn(words?.words ?? '')

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        {tabsOf(elements, side, to => void turnTo($, to).catch(() => undefined))}
        {side === 'usage' && newsOf(elements, { news, ready, own }, renewing, () => void updateNow($).catch(() => undefined))}
        {side === 'settings'
          ? settingsOf(elements, {
              isMore,
              conf,
              hasBlock: blockIn(conf) !== '',
              hasWords: hasBar,
              isTerminal,
              isMoving: e.surface === 'terminal' || e.surface === 'desktop',
              isPlain,
              // One that has a bar has a switch, whatever the last answer named.
              kinds: has && [...has, ...gauges.flatMap(({ kind }) => (kind === 'context' ? [] : [kind]))],
              modelName: ofModel?.model ?? null,
              saved: said,
              columns: e.props.bodyColumns,
              turns: {
                more: is => void update($, more, () => is).catch(() => undefined),
                // The status bar writes the folder and the icons itself.
                choose: (key, value) => save($, is => changed(is, {}, undefined, { key, value }), key === 'folder' || key === 'icons' ? 'Saved. It can take a minute to show.' : 'Saved.'),
                pick: picks => save($, is => changed(is, picks), savedOf(conf, picks)),
                theme: name => save($, is => changed(is, {}, name), 'Saved.'),
                undo: () => save($, is => undone(is, said), 'Undone.'),
                back: () => save($, is => withBlock(is, ''), 'Your old settings are back.'),
              },
            })
          : side === 'agents'
          ? crewOf(elements, {
              agents: agents.map(one => (isSet(conf, 'show_cost') ? one : { ...one, usd: null })),
              viewed: e.props.view?.agentId ?? null,
              now,
              columns: e.props.bodyColumns,
              // Claude Code only moves the view for a press like this one.
              open: id => void showChat($, { agentId: id }),
              back: () => void showChat($, {}),
            })
          : panelOf(elements, {
              gauges,
              promo,
              filling: known && { ...known, usd: isSet(conf, 'show_cost') ? known.usd : null },
              chat: { time: isSet(conf, 'show_duration') ? told.time : null, cost: isSet(conf, 'show_cost') ? told.cost : null, rate: isSet(conf, 'show_cost_rate') ? told.rate : null, out: isSet(conf, 'show_tokens') ? told.out : null },
              compacting: stands,
              look,
              isPlain,
              now,
              columns: e.props.bodyColumns,
              isTerminal,
              presses: {
                // Claude Code refuses it while Claude works, so there is no use in asking.
                ask: () => put(watching === undefined ? 'sure' : { text: 'Claude is still working. Try again when it is done.', isAlarm: true })(),
                go: () => void compactNow($).catch(() => undefined),
                leave: put(null),
              },
            })}
      </Box>
    )
  })

  // A row of Claude Code's own list of agents, in the colours of the bars. Another mod's words for it are left out then.
  on('ui.render', { component: 'AgentRow' }, async ($, e, next) => {
    try {
      const now = await $.clock.now()
      const [{ look, isPlain, conf, hasBar }, picked] = await Promise.all([dressNow($, now), modeNow($)])
      if (picked !== 'off' && e.surface === 'terminal' && isTelling && isListHidden(conf, hasBar)) return await next({ ...e, props: { ...e.props, isHidden: true } })
      if (picked === 'off' || !isSet(conf, 'subagent_rows')) return await next(e)
      const listed = new Set(e.props.rowIds)
      const known = await $.agent.list().catch(() => [])
      // One that another agent started stands further in. That agent may be over by now, so it is looked for among them all.
      const parents = parentsIn(known)
      const deep = ({ parentId }: { parentId?: string }): number => levelOf(parentId, parents)
      // All the rows, so their numbers stand under each other. One that is over keeps a row that nobody sees, and counts for nothing.
      const all = known.filter(({ id, status }) => listed.has(id) && (id === e.props.id || !isOver(status))).map(one => ({ ...one, level: deep(one) }))
      const own = { ...e.props, level: deep(e.props) }
      const columns = e.props.columns !== undefined && e.props.columns > 10 ? e.props.columns : 80
      const { Text } = $.ui.resolve(e)
      return (
        <Text wrap="truncate-end">
          {agentRow(own, namesWide([own, ...all]), columns, { theme: look.theme, isPlain, hasCost: isSet(conf, 'show_cost') }, now).map(({ text, color, dim, bold }) => (
            <Text {...(color !== undefined && { color })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
              {text}
            </Text>
          ))}
        </Text>
      )
    } catch {
      return next(e)
    }
  })
}
