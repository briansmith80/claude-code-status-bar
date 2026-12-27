import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Card, Context, Gauge, Limit, Mode } from '../types'
import { WORDS_WIDE } from './card'
import { DEMO_MS } from './demo'
import { gaugeSvg } from './gauge'
import { isSame, joined, limitsFrom, renewed, shared } from './known'
import { NAMES, readingOf } from './reading'
import { DEFAULT_LOOK, parseConf, THEMES } from './theme'
import type { Look } from './theme'

// Moving bars above the message box: the context and the two usage limits. This
// module knows the numbers and where they go; `bars.tsx` runs where they are
// drawn and moves them.

const limits = atom({ plugin: 'status-bar-moving-bars', key: 'limits' } as const, [], { shape: 'limits-1' })
const context = atom({ plugin: 'status-bar-moving-bars', key: 'context' } as const, null, { shape: 'context-1' })
const demoFrom = atom({ plugin: 'status-bar-moving-bars', key: 'demoFrom' } as const, 0)
const mode = atom({ plugin: 'status-bar-moving-bars', key: 'mode' } as const, null)
/** Goes up once a minute while a panel shows a still bar, so that its countdown is right. */
const minute = atom({ plugin: 'status-bar-moving-bars', key: 'minute' } as const, 0)

/** The bar under the pointer, as `bars.tsx` tells it. */
const pointed = atom({ plugin: 'status-bar-moving-bars', key: 'pointed' } as const, null, { shape: 'card-1' })

/** What `/bars` takes, and what it says then. */
const SAYS: Record<string, readonly [Mode, string]> = {
  on: ['moving', 'Moving bars on.'],
  still: ['still', 'Moving bars on, without the shine and the pulse.'],
  off: ['off', 'Moving bars off. /bars on brings them back.'],
}

// ---- The status bar's look ----

/** statusline.conf is read again at most this often, so an edit shows without a restart. */
const CONF_MS = 5000
type Dress = { look: Look; isPlain: boolean }
let dress: { at: number; is: Promise<Dress> } | undefined
/** Two drawings at once wait for the same read. */
function dressNow($: EngineInterface, now: number): Promise<Dress> {
  if (dress === undefined || Math.abs(now - dress.at) >= CONF_MS) dress = { at: now, is: readDress($).catch(() => ({ look: DEFAULT_LOOK, isPlain: false })) }
  return dress.is
}
async function readDress($: EngineInterface): Promise<Dress> {
  const [home, profile, config, noColor] = await Promise.all([$.env.get('HOME'), $.env.get('USERPROFILE'), $.env.get('CLAUDE_CONFIG_DIR'), $.env.get('NO_COLOR')])
  if (noColor) return { look: { theme: THEMES.mono!, gradient: 'false' }, isPlain: true }
  const text = await $.fs.read(`${config || `${home || profile}/.claude`}/statusline.conf`).catch(() => '')
  return { look: parseConf(text), isPlain: false }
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
let compacts: { model: string; tokens: number | null; window: number; at: number | null } | undefined
let askFrom = 0
/** A setting changed, and it may be this one. */
let isUnsure = false

async function weighOnce($: EngineInterface): Promise<void> {
  if ((await modeNow($)) === 'off') return
  const now = await $.clock.now()
  const { tokens = null, window: full } = (await $.session.usage()).context
  // Two models with the same window can compact at different points.
  const model = `${await $.session.model().catch(() => '')} ${full}`
  if (isUnsure || (compacts !== undefined && compacts.model !== model) || (now >= askFrom && compacts?.tokens !== tokens)) {
    isUnsure = false
    askFrom = now + RETRY_MS
    const all = (await $.session.usage({ breakdown: 'summary' }).catch(() => undefined))?.context.breakdown
    if (all !== undefined) {
      compacts = { model, tokens, window: all.rawMaxTokens, at: all.autoCompactThreshold ?? null }
      askFrom = now + COMPACT_MS
    } else if (compacts?.model !== model) compacts = undefined
  }
  const { window, at } = compacts ?? { window: full, at: null }
  if (!(window > 0)) return
  const heard: Context = { kind: 'context', tokens, window, compactAt: at }
  if (JSON.stringify(heard) !== JSON.stringify(await read($, context))) await update($, context, () => heard)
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
  atReset?.cancel()
  atReset = all.length === 0 ? undefined : $.clock.after(Math.min(...all.map(({ resetAt }) => resetAt)) - now + 1000, () => void hear($, []).catch(() => undefined))
}

const EVERY_MS = 60_000
let everyMinute: ReturnType<EngineInterface['clock']['every']> | undefined
let hasStill = false
/** Once a minute: what other sessions heard since, a still bar's countdown, and a context that was cleared or compacted. */
async function lookRound($: EngineInterface): Promise<void> {
  if (hasStill) await update($, minute, n => n + 1)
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

/** The card with its border and a blank on each side. */
const CARD_WIDE = WORDS_WIDE + 4

/** So many rows for the band leave one for a gap. */
const ROOMY = 5

/** Where the session runs: nothing moves in VS Code's panel. */
let isInPanel = false

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'bars', description: 'Moving context and usage bars: on, still, off or demo', immediate: true }).catch(() => undefined)
    isInPanel = e.surface === 'vscode'
    void takeStock($).catch(() => undefined)
    // After a reload nobody would take the old one away.
    void update($, pointed, () => null).catch(() => undefined)
    everyMinute?.cancel()
    everyMinute = $.clock.every(EVERY_MS, () => void lookRound($).catch(() => undefined))

    return next(e)
  })

  // A `/clear` or a resume forgets every number here, and starts no session.
  on('session.load', async ($, e, next) => {
    const done = await next(e)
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
  on('config.set', async ($, e, next) => {
    const done = await next(e)
    isUnsure = true
    weigh($)
    return done
  })

  on('command.run', { command: 'bars' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    const said = SAYS[word]
    if (said !== undefined) {
      const [picked, text] = said
      await update($, mode, () => picked)
      await $.store.set('mode', picked).catch(() => undefined)
      weigh($)
      return { text, isTextDisplayOnly: true }
    }
    if (word !== 'demo') return { text: `Moving bars: ${await modeNow($)}. Type /bars on, still, off or demo.`, isTextDisplayOnly: true }
    if (isInPanel) return { text: 'The bars only move in the terminal and the desktop app, so there is no demo here.', isTextDisplayOnly: true }
    const now = await $.clock.now()
    await update($, demoFrom, () => now)
    // Without real numbers there is nothing left to show after it.
    $.clock.after(DEMO_MS + 500, () => void update($, demoFrom, from => (from === now ? 0 : from)).catch(() => undefined))
    return { text: `Playing the demo for ${DEMO_MS / 1000} seconds, with made-up numbers.`, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'mobile' || e.props.hasSurvey) return next(e)
    const now = await $.clock.now()
    const { gauges, from, isDemo, picked, isOn } = await showing($, now, e.surface !== 'vscode')
    if (!isOn) return next(e)
    const { look, isPlain } = await dressNow($, now)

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
    const { Box, Client } = $.ui.resolve(e)
    // The terminal puts it right under the last line of the chat. Where rows are short, that line is worth more than a gap.
    const isApart = e.surface === 'terminal' && e.props.maxRows >= ROOMY

    return (
      <Box mono width="100%" height={1} {...(isApart && { marginTop: 1 })}>
        <Client
          key="bars"
          module="./bars.tsx"
          width="100%"
          height={1}
          props={{ gauges, demoFrom: from, isWorking: e.props.isWorking, columns: e.props.bodyColumns, look, isSmooth: e.surface === 'desktop', isPlain, isStill }}
        />
      </Box>
    )
  })

  on('ui.message', async ($, e, next) => {
    if (e.element === 'bars') {
      const card = e.data as Card | null
      await update($, pointed, () => (card === null ? null : { ...card, surface: e.surface }))
    }
    return next(e)
  })

  // The row above is cut at its own edges, so the card hangs from a cell of no width at the prompt's right end, which moves nothing.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const card = await read($, pointed)
    if (card === null || card.surface !== e.surface) return next(e)
    const { floatColumns, floatRows } = e.props
    if (floatColumns < CARD_WIDE || floatRows < card.lines.length + 3 || !(await showing($, await $.clock.now(), true)).isOn) return next(e)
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
        </Box>
      </Box>
    )
  })
}
