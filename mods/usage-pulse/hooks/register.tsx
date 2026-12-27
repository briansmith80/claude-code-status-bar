import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Limit, Mode } from '../types'
import { DEMO_MS } from './demo'
import { gaugeSvg } from './gauge'
import { isSame, joined, limitsFrom, shared } from './known'
import { duration, forecast, pacingTarget, WINDOW_SECS } from './pacing'
import { DEFAULT_LOOK, parseConf, THEMES } from './theme'
import type { Look } from './theme'

// A moving usage bar above the message box. This module knows the numbers and
// where they go; `pulse.tsx` runs where it is drawn and moves it.

const limits = atom({ plugin: 'usage-pulse', key: 'limits' } as const, [], { shape: 'limits-2' })
const demoFrom = atom({ plugin: 'usage-pulse', key: 'demoFrom' } as const, 0)
const mode = atom({ plugin: 'usage-pulse', key: 'mode' } as const, null)
/** Goes up once a minute while a panel shows a still bar, so that its countdown is right. */
const minute = atom({ plugin: 'usage-pulse', key: 'minute' } as const, 0)

const NAMES: Record<Limit['kind'], string> = { five_hour: '5h', seven_day: 'wk' }
/** What `/pulse` takes, and what it says then. */
const SAYS: Record<string, readonly [Mode, string]> = {
  on: ['moving', 'Usage bar on.'],
  still: ['still', 'Usage bar on, without the shine and the pulse.'],
  off: ['off', 'Usage bar off. /pulse on brings it back.'],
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

// ---- The numbers ----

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
/** Once a minute: what other sessions heard since, and a still bar's countdown. */
async function lookRound($: EngineInterface): Promise<void> {
  if (hasStill) await update($, minute, n => n + 1)
  // With an API key there are no limits, and another session's are not this one's.
  if ((await read($, limits)).length > 0) await hear($, shared(await $.store.get('limits')))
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
    await $.command.register({ name: 'pulse', description: 'Moving usage bar: on, still, off or demo', immediate: true }).catch(() => undefined)
    isInPanel = e.surface === 'vscode'
    // How old these are is not said: they may be from before a reload.
    void $.session
      .usage()
      .then(({ rateLimits }) => hear($, limitsFrom(rateLimits, 0)))
      .then(() => lookRound($))
      .catch(() => undefined)
    everyMinute?.cancel()
    everyMinute = $.clock.every(EVERY_MS, () => void lookRound($).catch(() => undefined))

    return next(e)
  })

  // Pushed after each turn, and when a window moves a whole point.
  on('session.measure', async ($, e, next) => {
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

  on('command.run', { command: 'pulse' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    const said = SAYS[word]
    if (said !== undefined) {
      const [picked, text] = said
      await update($, mode, () => picked)
      await $.store.set('mode', picked).catch(() => undefined)
      return { text, isTextDisplayOnly: true }
    }
    if (word !== 'demo') return { text: `Usage bar: ${await modeNow($)}. Type /pulse on, still, off or demo.`, isTextDisplayOnly: true }
    if (isInPanel) return { text: 'The bar only moves in the terminal and the desktop app, so there is no demo here.', isTextDisplayOnly: true }
    const now = await $.clock.now()
    await update($, demoFrom, () => now)
    // Without real numbers there is nothing left to show after it.
    $.clock.after(DEMO_MS + 500, () => void update($, demoFrom, from => (from === now ? 0 : from)).catch(() => undefined))
    return { text: `Playing the demo for ${DEMO_MS / 1000} seconds, with made-up numbers.`, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'mobile' || e.props.hasSurvey) return next(e)
    const now = await $.clock.now()
    const [known, from, picked] = await Promise.all([read($, limits), read($, demoFrom), modeNow($)])
    // A timer stands still while the computer sleeps, so one may be over by now.
    const all = known.filter(({ resetAt }) => resetAt > now)
    const isDemo = e.surface !== 'vscode' && now - from < DEMO_MS
    if (!isDemo && (picked === 'off' || all.length === 0)) return next(e)
    const { look, isPlain } = await dressNow($, now)

    if (e.surface === 'vscode') {
      await read($, minute)
      hasStill = true
      const { Box, Svg, Text } = $.ui.resolve(e)
      const secs = Math.floor(now / 1000)

      return (
        <Box alignItems="center" gap="md">
          {all.map(({ kind, used, resetAt }) => {
            const reset = Math.floor(resetAt / 1000)
            const whole = Math.floor(used)
            const pace = pacingTarget(reset, WINDOW_SECS[kind], secs)
            const runsOut = forecast(reset, WINDOW_SECS[kind], whole, secs)
            return (
              <Box alignItems="center" gap="xs">
                <Text dimColor>{NAMES[kind]}</Text>
                <Svg source={gaugeSvg(look, used, pace)} alt={`${NAMES[kind]} ${whole}% used, even pace ${pace}%`} />
                <Text tabular>{`${whole}%`}</Text>
                {runsOut === null ? <Text tabular dimColor>{duration(reset - secs)}</Text> : <Text tabular color="warning">{`▲ ${runsOut}`}</Text>}
              </Box>
            )
          })}
        </Box>
      )
    }

    // The classic layout writes over its last lines, so there it holds still.
    const isStill = e.props.isCollapsed || (!isDemo && (picked === 'still' || (e.surface === 'terminal' && e.viewport?.isFullscreen === false)))
    const { Box, Client } = $.ui.resolve(e)

    return (
      <Box mono width="100%" height={1}>
        <Client
          key="pulse"
          module="./pulse.tsx"
          width="100%"
          height={1}
          props={{ limits: all, demoFrom: from, isWorking: e.props.isWorking, columns: e.props.bodyColumns, look, isSmooth: e.surface === 'desktop', isPlain, isStill }}
        />
      </Box>
    )
  })
}
