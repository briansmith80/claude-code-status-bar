import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Context, Gauge, Limit, Mode } from '../types'
import { DEMO_MS } from './demo'
import { gaugeSvg } from './gauge'
import { isSame, joined, limitsFrom, shared } from './known'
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
 * Where Claude Code compacts by itself. It knows best, with every setting and variable that counts, but adds up the whole
 * context to tell. So it is asked now and then, and when the window is another one.
 */
const COMPACT_MS = 5 * 60_000
let compacts: { model: number; until: number; window: number; at: number | null } | undefined

async function weigh($: EngineInterface): Promise<void> {
  if ((await modeNow($)) === 'off') return
  const now = await $.clock.now()
  let seen = compacts !== undefined && now < compacts.until ? (await $.session.usage()).context : undefined
  if (seen === undefined || seen.window !== compacts?.model) {
    seen = (await $.session.usage({ breakdown: 'summary' })).context
    compacts = { model: seen.window, until: now + COMPACT_MS, window: seen.breakdown?.rawMaxTokens || seen.window, at: seen.breakdown?.autoCompactThreshold ?? null }
  }
  const { window, at } = compacts!
  if (!(window > 0)) return
  const heard: Context = { kind: 'context', tokens: seen.tokens ?? null, window, compactAt: at }
  if (JSON.stringify(heard) !== JSON.stringify(await read($, context))) await update($, context, () => heard)
}

// ---- The limits ----

type Timer = ReturnType<EngineInterface['clock']['after']>
let atReset: Timer | undefined
/** Adds what was heard to what is known, and drops each limit once its window is over: the old number is wrong then. */
async function hear($: EngineInterface, heard: readonly Limit[]): Promise<Limit[]> {
  const now = await $.clock.now()
  const known = await read($, limits)
  const all = joined(known, heard, now)
  if (!isSame(all, known)) await update($, limits, () => all)
  atReset?.cancel()
  atReset = all.length === 0 ? undefined : $.clock.after(Math.min(...all.map(({ resetAt }) => resetAt)) - now + 1000, () => void hear($, []).catch(() => undefined))
  return all
}

const EVERY_MS = 60_000
let everyMinute: ReturnType<EngineInterface['clock']['every']> | undefined
let hasStill = false
/** Once a minute: what other sessions heard since, a still bar's countdown, and a context that was cleared or compacted. */
async function lookRound($: EngineInterface): Promise<void> {
  if (hasStill) await update($, minute, n => n + 1)
  await weigh($).catch(() => undefined)
  // With an API key there are no limits, and another session's are not this one's.
  if ((await read($, limits)).length > 0) await hear($, shared(await $.store.get('limits')))
}

/** All there is to know, when nothing is known yet. */
async function takeStock($: EngineInterface): Promise<void> {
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

/** Where the session runs: nothing moves in VS Code's panel. */
let isInPanel = false

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'bars', description: 'Moving context and usage bars: on, still, off or demo', immediate: true }).catch(() => undefined)
    isInPanel = e.surface === 'vscode'
    void takeStock($).catch(() => undefined)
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
    watching = e.status === 'idle' ? undefined : $.clock.every(WATCH_MS, () => void weigh($).catch(() => undefined))
    void weigh($).catch(() => undefined)

    return next(e)
  })

  // Pushed after each turn, and when a window moves a whole point.
  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('context')) void weigh($).catch(() => undefined)
    if (e.changed.includes('rateLimits')) {
      if (e.rateLimits.length === 0) await update($, limits, () => [])
      else {
        const now = await $.clock.now()
        const all = await hear($, limitsFrom(e.rateLimits, now))
        await $.store
          .get('limits')
          .then(kept => $.store.set('limits', joined(shared(kept), all, now)))
          .catch(() => undefined)
      }
    }

    return next(e)
  })

  on('command.run', { command: 'bars' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    const said = SAYS[word]
    if (said !== undefined) {
      const [picked, text] = said
      await update($, mode, () => picked)
      await $.store.set('mode', picked).catch(() => undefined)
      void weigh($).catch(() => undefined)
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
    const [known, room, from, picked] = await Promise.all([read($, limits), read($, context), read($, demoFrom), modeNow($)])
    // A timer stands still while the computer sleeps, so one may be over by now.
    const all = known.filter(({ resetAt }) => resetAt > now)
    // Nothing to say before the first answer.
    const gauges: Gauge[] = all.length > 0 || (room !== null && room.tokens !== null) ? [...(room === null ? [] : [room]), ...all] : []
    const isDemo = e.surface !== 'vscode' && now - from < DEMO_MS
    if (!isDemo && (picked === 'off' || gauges.length === 0)) return next(e)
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

    return (
      <Box mono width="100%" height={1}>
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
}
