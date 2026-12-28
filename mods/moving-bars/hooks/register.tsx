import { atom, read, update } from 'claude-code'
import type { ContextCategory, EngineInterface, Register } from 'claude-code'

import type { Above, Card, Compacting, Context, Filling, Gauge, Limit, Mode, Part, Promo, Raised } from '../types'
import { raisedFrom, withoutBars, withoutRaised } from './below'
import { WORDS_WIDE } from './card'
import { DEMO_CLOSE_MS, demoAt, DEMO_MS } from './demo'
import { FRAME_HIGH, placed } from './frame'
import { gaugeSvg } from './gauge'
import { isSame, joined, limitsFrom, renewed, shared } from './known'
import { PANEL_ROWS, PANEL_WIDE, panelOf } from './panel'
import { isRunning, promoFrom } from './promo'
import { NAMES, readingOf } from './reading'
import { styled, wideOf } from './styled'
import type { Styled } from './styled'
import { DEFAULT_LOOK, parseConf, THEMES } from './theme'
import type { Look } from './theme'
import { fitting, GAP } from './view'
import { isClose, isTold, toldFrom, warningOf, without } from './warning'
import type { Told } from './warning'

// Moving bars above the message box: the context and the two usage limits. This
// module knows the numbers and where they go; `bars.tsx` runs where they are
// drawn and moves them.

const limits = atom({ plugin: 'status-bar-moving-bars', key: 'limits' } as const, [], { shape: 'limits-1' })
const context = atom({ plugin: 'status-bar-moving-bars', key: 'context' } as const, null, { shape: 'context-1' })
const demoFrom = atom({ plugin: 'status-bar-moving-bars', key: 'demoFrom' } as const, 0)
const mode = atom({ plugin: 'status-bar-moving-bars', key: 'mode' } as const, null)
/** Goes up once a minute while a panel shows a still bar, so that its countdown is right, and when a promotion started or ended. */
const minute = atom({ plugin: 'status-bar-moving-bars', key: 'minute' } as const, 0)

/** The bar under the pointer, as `bars.tsx` tells it. */
const pointed = atom({ plugin: 'status-bar-moving-bars', key: 'pointed' } as const, null, { shape: 'card-2' })
/** For the panel, and kept up only while it is open. */
const filling = atom({ plugin: 'status-bar-moving-bars', key: 'filling' } as const, null, { shape: 'filling-1' })
const compacting = atom({ plugin: 'status-bar-moving-bars', key: 'compacting' } as const, null, { shape: 'compacting-1' })

/** What stands above the terminal's message box, so the status bar below it need not have it too. */
const above = atom({ plugin: 'status-bar-moving-bars', key: 'above' } as const, [], { shape: 'above-2' })
/** What the status bar wrote beside its bars, to stand beside these. */
const raised = atom({ plugin: 'status-bar-moving-bars', key: 'raised' } as const, null, { shape: 'raised-1' })

/** What `/bars` takes, and what it says then. */
const SAYS: Record<string, readonly [Mode, string]> = {
  on: ['moving', 'Moving bars on.'],
  still: ['still', 'Moving bars on, without the shine and the pulse.'],
  off: ['off', 'Moving bars off. /bars on brings them back.'],
}

// ---- What the settings say ----

/** statusline.conf is read again at most this often, so an edit shows without a restart. */
const CONF_MS = 5000
type Dress = { look: Look; isPlain: boolean; promo: Promo | null; hasMouse: boolean }
let dress: { at: number; is: Promise<Dress> } | undefined
/** Two drawings at once wait for the same read. */
function dressNow($: EngineInterface, now: number): Promise<Dress> {
  if (dress === undefined || Math.abs(now - dress.at) >= CONF_MS) dress = { at: now, is: readDress($).catch(() => ({ look: DEFAULT_LOOK, isPlain: false, promo: null, hasMouse: true })) }
  return dress.is
}
async function readDress($: EngineInterface): Promise<Dress> {
  const [home, profile, config, noColor, ...off] = await Promise.all([$.env.get('HOME'), $.env.get('USERPROFILE'), $.env.get('CLAUDE_CONFIG_DIR'), $.env.get('NO_COLOR'), $.env.get('CLAUDE_CODE_DISABLE_MOUSE'), $.env.get('CLAUDE_CODE_DISABLE_MOUSE_CLICKS')])
  const [text, kept] = await Promise.all(['statusline.conf', '.statusline-promo-cache'].map(name => $.fs.read(`${config || `${home || profile}/.claude`}/${name}`).catch(() => '')))
  const look: Look = noColor ? { theme: THEMES.mono!, gradient: 'false' } : parseConf(text!)
  return { look, isPlain: Boolean(noColor), promo: promoFrom(kept!, text!), hasMouse: !off.some(one => /^(1|true|yes|on)$/i.test(one ?? '')) }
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
  for (const limit of await read($, limits)) {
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

const EVERY_MS = 60_000
let everyMinute: ReturnType<EngineInterface['clock']['every']> | undefined
let hasStill = false
/** Whether a promotion ran when the terminal's row was drawn last. */
let wasRunning: boolean | undefined
/** Once a minute: what other sessions heard since, a still bar's countdown, a promotion that started or ended, and a context that was cleared or compacted. */
async function lookRound($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  const isOther = wasRunning !== undefined && isRunning((await dressNow($, now)).promo, now) !== wasRunning
  if (hasStill || isOther || (await isPanelOpen($))) await update($, minute, n => n + 1)
  weigh($)
  // With an API key there are no limits, and another session's are not this one's.
  if ((await read($, limits)).length > 0) await hear($, shared(await $.store.get('limits')))
}

/** All there is to know, when nothing is known yet. */
async function takeStock($: EngineInterface): Promise<void> {
  const kept = await modeNow($)
  await update($, mode, picked => picked ?? kept)
  const { rateLimits } = await $.session.usage()
  // How old these are is not said: they may be from before a reload.
  await hear($, limitsFrom(rateLimits, 0))
  await lookRound($)
}

async function modeNow($: EngineInterface): Promise<Mode> {
  const known = await read($, mode)
  if (known !== null) return known
  const kept = await $.store.get('mode').catch(() => undefined)
  return kept === 'still' || kept === 'off' ? kept : 'moving'
}

// ---- What shows ----

/** Whether the person has put the bars away with Claude Code's own `[-]`. */
let isHidden = false

/** What the status bar calls them. */
const PARTS: Partial<Record<Above, string>> = { context: 'context', five_hour: 'usage_5h', seven_day: 'usage_7d', promo: 'usage_promo' }
/** Undefined until the terminal drew its row. */
let barsAbove: Gauge['kind'][] | undefined
/** Whether the terminal has room for a limit's card with the promotion in it, and a mouse to point with. */
let hasCard = false
/** The promotion that such a card tells: the row keeps the one it was drawn with. */
let inCard: Promo | null = null
/** Which of the status bar's own words stand beside the bars, and how many columns those on the left take. */
let beside: Above[] = []
let leadWide = 0
/** The words as they were written down last, or undefined when that is unsure. */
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
  standing = [...barsAbove, ...(isTold ? (['promo'] as const) : []), ...beside]
  if (standing.join() === written) return
  written = standing.join()
  soon($, () => update($, above, () => standing), () => (written = undefined))
  soon($, () => tellBelow($), () => undefined)
}
/** The status bar's script still writes all its parts, so that they are there at once when these bars go. But it needn't make room for them. */
async function tellBelow($: EngineInterface): Promise<void> {
  // A Claude Code started from this one gets the word too, so it says whose it is.
  const id = await $.session.id()
  const parts = standing.flatMap(kind => PARTS[kind] ?? [])
  await $.env.set('STATUSLINE_ABOVE', parts.length === 0 ? undefined : [id, ...parts].join(' '))
}

/** What of the status bar's words fits beside so many bars: the bars go first, then the lines under them, then the frame. */
function roomFor(words: Raised | null, gauges: readonly Gauge[], columns: number, maxRows: number, isApart: boolean): { lead: Styled[]; wide: number; under: Styled[][] } {
  const bars = fitting(gauges, columns).bars.length
  if (words === null || bars === 0) return { lead: [], wide: 0, under: [] }
  const lead = styled(words.lead)
  const wide = lead.length === 0 ? 0 : wideOf(lead) + GAP
  const isBeside = wide > 0 && fitting(gauges, columns - wide).bars.length === bars
  return { ...(isBeside ? { lead, wide } : { lead: [], wide: 0 }), under: maxRows >= (isApart ? 2 : 1) + words.under.length ? words.under.map(styled) : [] }
}

/** The numbers to show at this moment. `isOn` is false where there is nothing to say yet, or nobody wants to see it. */
async function showing($: EngineInterface, now: number, canMove: boolean): Promise<{ gauges: Gauge[]; from: number; isDemo: boolean; picked: Mode; isOn: boolean }> {
  const [known, room, from, picked] = await Promise.all([read($, limits), read($, context), read($, demoFrom), modeNow($)])
  // A timer stands still while the computer sleeps, so one may be over by now.
  const all = known.filter(({ resetAt }) => resetAt > now)
  // Nothing to say before the first answer.
  const gauges: Gauge[] = all.length > 0 || (room !== null && room.tokens !== null) ? [...(room === null ? [] : [room]), ...all] : []
  const isDemo = canMove && now - from < DEMO_MS
  return { gauges, from, isDemo, picked, isOn: isDemo || (picked !== 'off' && gauges.length > 0) }
}

// ---- The panel ----

const PANEL = 'usage'
/** Whether it can be seen. The engine's word for it, which a reload of this module doesn't forget. */
const isPanelOpen = async ($: EngineInterface): Promise<boolean> => (await $.ui.panes().catch(() => [])).some(({ id, isPlaced }) => id === PANEL && isPlaced)

/** Opens it, or closes it when it is open. Says what became of it. */
async function togglePanel($: EngineInterface): Promise<'open' | 'closed' | 'narrow'> {
  if (await isPanelOpen($)) {
    await $.ui.close({ id: PANEL })
    return 'closed'
  }
  // A question from last time is not asked again.
  await update($, compacting, (was): Compacting => (was === 'runs' ? was : null))
  const { isPlaced } = await $.ui.open({ id: PANEL, title: 'Usage', columns: PANEL_WIDE, rows: PANEL_ROWS })
  if (!isPlaced) {
    await $.ui.close({ id: PANEL })
    return 'narrow'
  }
  // The panel says all that a card says.
  await update($, pointed, () => null)
  isUnsure = true
  weigh($)
  return 'open'
}

const cut = (text: string): string => (text.length > 160 ? `${text.slice(0, 159)}…` : text)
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

/** The card with its border and a blank on each side. */
const CARD_WIDE = WORDS_WIDE + 4
/** The border and the title. */
const FRAME_ROWS = 3
/** A limit's three lines, and the promotion's. In less the promotion stays in the status bar. */
const CARD_ROWS = FRAME_ROWS + 4

/** So many rows for the band leave one for a gap. */
const ROOMY = 5

/** Where the session runs: nothing moves in VS Code's panel. */
let isInPanel = false

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'bars', description: 'Moving context and usage bars: on, still, off, panel or demo', immediate: true }).catch(() => undefined)
    isInPanel = e.surface === 'vscode'
    void takeStock($).catch(() => undefined)
    // After a reload nobody would take the old one away.
    void update($, pointed, () => null).catch(() => undefined)
    everyMinute?.cancel()
    everyMinute = $.clock.every(EVERY_MS, () => {
      // Nothing is drawn that could tell.
      isWatched ??= null
      void lookRound($).catch(() => undefined)
    })

    return next(e)
  })

  // A `/clear` or a resume forgets every number here, and starts no session.
  on('session.load', async ($, e, next) => {
    const done = await next(e)
    written = undefined
    raisedAs = undefined
    void takeStock($).catch(() => undefined)
    return done
  })

  // Raised again after a reload in the middle of a turn.
  on('session.state', ($, e, next) => {
    watching?.cancel()
    watching = e.status === 'busy' ? $.clock.every(WATCH_MS, () => weigh($)) : undefined
    if (e.status === 'busy') hasWorked = true
    weigh($)

    return next(e)
  })

  // Pushed after each turn, and when a window moves a whole point.
  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('context')) weigh($)
    if (e.changed.includes('rateLimits')) {
      if (e.rateLimits.length === 0) await update($, limits, () => [])
      else if (!hasWorked) await hear($, limitsFrom(e.rateLimits, 0))
      else {
        const now = await $.clock.now()
        const fresh = limitsFrom(e.rateLimits, now)
        await hear($, fresh, renewed)
        await $.store
          .get('limits')
          .then(kept => $.store.set('limits', renewed(shared(kept), fresh, now)))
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
    const said = SAYS[word]
    if (said !== undefined) {
      const [picked, text] = said
      await update($, mode, () => picked)
      await $.store.set('mode', picked).catch(() => undefined)
      weigh($)
      void warn($).catch(() => undefined)
      return { text: picked === 'off' ? text : text + hint, isTextDisplayOnly: true }
    }
    if (word === 'panel') {
      const became = await togglePanel($)
      return { text: became === 'open' ? 'Panel opened. /bars panel closes it.' : became === 'closed' ? 'Panel closed.' : 'There is no room for the panel here.', isTextDisplayOnly: true }
    }
    if (word !== 'demo') {
      const now = await modeNow($)
      return { text: `Moving bars: ${now}.${(now !== 'off' && hint) || ' Type /bars on, still, off, panel or demo.'}`, isTextDisplayOnly: true }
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
        beside = []
        standAbove($, now)
      }
      return next(e)
    }
    const [{ gauges, from, isDemo, picked, isOn }, { look, isPlain, promo }] = await Promise.all([showing($, now, e.surface !== 'vscode'), dressNow($, now)])
    // The terminal puts it right under the last line of the chat. Where rows are short, that line is worth more than a gap.
    const isApart = e.surface === 'terminal' && e.props.maxRows >= ROOMY
    // The demo's numbers stand for nothing, so it changes nothing below.
    const isThere = e.surface === 'terminal' && picked !== 'off' && !e.props.isCollapsed && e.props.maxRows > 0
    const { lead, wide, under } = roomFor(isThere ? await read($, raised) : null, gauges, e.props.bodyColumns, e.props.maxRows, isApart)
    if (e.surface === 'terminal') {
      barsAbove = isThere ? fitting(gauges, e.props.bodyColumns).bars.map(({ bar }) => bar.kind) : []
      beside = [...(wide > 0 ? (['lead'] as const) : []), ...(under.length > 0 ? (['under'] as const) : [])]
      leadWide = wide
      inCard = promo
      wasRunning = isRunning(promo, now)
      await read($, minute)
      standAbove($, now)
    }
    if (!isOn) {
      isWatched = undefined
      return next(e)
    }

    if (e.surface === 'vscode') {
      await read($, minute)
      hasStill = true
      const { Box, Svg, Text } = $.ui.resolve(e)

      return (
        <Box alignItems="center" gap="md">
          {gauges.map(gauge => {
            const { used, percent, marker, note, isOver } = readingOf(gauge, now)
            const line = marker === null ? '' : `, ${gauge.kind === 'context' ? 'compacts at' : 'even pace'} ${Math.round(marker)}%`
            return (
              <Box alignItems="center" gap="xs">
                <Text dimColor>{NAMES[gauge.kind]}</Text>
                <Svg source={gaugeSvg(look, used ?? 0, marker)} alt={`${NAMES[gauge.kind]} ${percent} used${line}`} />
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
    const { Box, Client, Link, Text } = $.ui.resolve(e)
    // The frame's own top row is gap enough.
    const canFrame = isApart && e.props.maxRows >= FRAME_HIGH + under.length && e.viewport?.isFullscreen !== false && !e.props.isCollapsed && isRunning(promo, now)
    const columns = e.props.bodyColumns - wide
    const { isFramed } = placed(gauges, columns, undefined, canFrame)
    const height = isFramed ? FRAME_HIGH : 1
    const written = (runs: readonly Styled[]) => (
      <Text wrap="truncate-end">
        {runs.map(({ text, color, dim, bold, href }) => {
          const words = (
            <Text {...(color !== undefined && !isPlain && { color })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
              {text}
            </Text>
          )
          return href === undefined ? words : <Link href={href}>{words}</Link>
        })}
      </Text>
    )

    return (
      <Box mono flexDirection="column" width="100%" {...(isApart && !isFramed && { marginTop: 1 })}>
        <Box width="100%" height={height}>
          {wide > 0 && (
            <Box width={wide} flexShrink={0} marginTop={(height - 1) / 2}>
              {written(lead)}
            </Box>
          )}
          <Client
            key="bars"
            module="./bars.tsx"
            width={wide > 0 ? columns : '100%'}
            height={height}
            props={{ gauges, promo, isFramed, demoFrom: from, isWorking: e.props.isWorking, columns, look, isSmooth: e.surface === 'desktop', isPlain, isStill }}
          />
        </Box>
        {under.map(line => (
          <Box height={1}>{written(line)}</Box>
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const kinds = await read($, above)
    const now = await $.clock.now()
    const { promo } = await dressNow($, now)
    // Where the card's is over or another one by now, only the status bar tells it.
    const isTheSame = isRunning(inCard, now) && inCard.label === promo?.label && inCard.to === promo.to
    const label = isTheSame ? promo?.label : undefined
    const all = e.props.text ?? ''
    const words = raisedFrom(all)
    const up = words && { ...words, under: withoutBars(words.under.join('\n'), kinds, label).split('\n').filter(line => line !== '') }
    if (JSON.stringify(up) !== raisedAs) {
      raisedAs = JSON.stringify(up)
      soon($, () => update($, raised, () => up), () => (raisedAs = undefined))
    }
    const text = withoutBars(withoutRaised(all, kinds), kinds, label)
    // Claude Code cuts a changed text where rows are short, and an unchanged one never.
    if (e.props.text === null || text === e.props.text || text.split('\n').length > e.props.maxRows) return next(e)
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
    if (card === null || card.surface !== e.surface) return next(e)
    if (floatColumns < CARD_WIDE || floatRows < card.lines.length + FRAME_ROWS || !(await showing($, await $.clock.now(), true)).isOn) return next(e)
    // It starts where its bar starts, or as near to that as it may. The terminal keeps it to the 40 columns on the right.
    const row = e.surface === 'terminal' ? (e.viewport?.columns ?? card.columns) : card.columns
    const right = Math.max(0, Math.min(floatColumns, Math.round(row - card.left)) - CARD_WIDE)
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={right} width={CARD_WIDE} flexDirection="column" borderStyle="round" borderColor="promptBorder" paddingX={1}>
          <Box justifyContent="space-between">
            <Text bold>{card.title}</Text>
            <Text bold {...(card.isHigh && { color: 'error' })}>
              {card.percent}
            </Text>
          </Box>
          {card.lines.map(({ text, isAlarm }) => (
            <Text {...(isAlarm && { color: 'error' })}>{text}</Text>
          ))}
          {card.bonus !== null && floatRows > card.lines.length + FRAME_ROWS && <Text color="success">{card.bonus}</Text>}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANEL }, async ($, e) => {
    const now = await $.clock.now()
    const [{ gauges }, known, stands, { look, isPlain, promo }] = await Promise.all([showing($, now, false), read($, filling), read($, compacting), dressNow($, now), read($, minute)])
    const put = (to: Compacting) => (): void => void update($, compacting, was => (was === 'runs' ? was : to)).catch(() => undefined)

    return panelOf($.ui.resolve(e), {
      gauges,
      promo,
      filling: known,
      compacting: stands,
      look,
      isPlain,
      now,
      columns: e.props.bodyColumns,
      isTerminal: e.surface === 'terminal',
      presses: {
        // Claude Code refuses it while Claude works, so there is no use in asking.
        ask: () => put(watching === undefined ? 'sure' : { text: 'Claude is still working. Try again when it is done.', isAlarm: true })(),
        go: () => void compactNow($).catch(() => undefined),
        leave: put(null),
      },
    })
  })
}
