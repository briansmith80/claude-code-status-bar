import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionRateLimit } from 'claude-code'

import type { Limit, Mode } from '../types'
import { DEMO_MS } from './demo'
import { gaugeSvg } from './gauge'
import { duration, forecast, pacingTarget, WINDOW_SECS } from './pacing'
import { DEFAULT_LOOK, parseConf, THEMES } from './theme'
import type { Look } from './theme'

// A moving usage bar above the message box. This module knows the numbers and
// where they go; `pulse.tsx` runs where it is drawn and moves it.

const limits = atom({ plugin: 'usage-pulse', key: 'limits' } as const, [])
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

const limitsFrom = (all: readonly SessionRateLimit[]): Limit[] =>
  (['five_hour', 'seven_day'] as const).flatMap(kind => {
    const found = all.find(one => one.kind === kind)
    const resetAt = Date.parse(found?.resetsAt ?? '')
    return found && Number.isFinite(found.percentUsed) && Number.isFinite(resetAt) ? [{ kind, used: Math.max(0, Math.min(100, found.percentUsed)), resetAt }] : []
  })

// ---- The status bar's look ----

/** statusline.conf is read again at most this often, so an edit shows without a restart. */
const CONF_MS = 5000
let look: Look = DEFAULT_LOOK
let isPlain = false
let readAt = -Infinity
async function lookAt($: EngineInterface, now: number): Promise<void> {
  if (now - readAt < CONF_MS) return
  readAt = now
  const [home, profile, config, noColor] = await Promise.all([$.env.get('HOME'), $.env.get('USERPROFILE'), $.env.get('CLAUDE_CONFIG_DIR'), $.env.get('NO_COLOR')])
  isPlain = Boolean(noColor)
  const text = await $.fs.read(`${config || `${home || profile}/.claude`}/statusline.conf`).catch(() => '')
  look = isPlain ? { theme: THEMES.mono!, gradient: 'false' } : parseConf(text)
}

// ---- The numbers ----

type Timer = ReturnType<EngineInterface['clock']['after']>
let atReset: Timer | undefined
/** Keeps what is known, and drops each limit once its window is over: the old number is wrong then. */
async function keep($: EngineInterface, known: readonly Limit[]): Promise<void> {
  const now = await $.clock.now()
  const all = known.filter(({ resetAt }) => resetAt > now)
  await update($, limits, () => all)
  atReset?.cancel()
  atReset = all.length === 0 ? undefined : $.clock.after(Math.min(...all.map(({ resetAt }) => resetAt)) - now + 1000, () => void keep($, all).catch(() => undefined))
}

async function modeNow($: EngineInterface): Promise<Mode> {
  const known = await read($, mode)
  if (known !== null) return known
  const kept = await $.store.get('mode').catch(() => undefined)
  return kept === 'still' || kept === 'off' ? kept : 'moving'
}

let everyMinute: ReturnType<EngineInterface['clock']['every']> | undefined

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'pulse', description: 'Moving usage bar: on, still, off or demo', immediate: true }).catch(() => undefined)
    void $.session
      .usage()
      .then(({ rateLimits }) => keep($, limitsFrom(rateLimits)))
      .catch(() => undefined)

    return next(e)
  })

  // Pushed after each turn, and when a window moves a whole point.
  on('session.measure', async ($, e, next) => {
    const now = limitsFrom(e.rateLimits)
    if (now.length > 0) await keep($, now)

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
    const now = await $.clock.now()
    await update($, demoFrom, () => now)
    // Without real numbers there is nothing left to show after it.
    $.clock.after(DEMO_MS + 500, () => void update($, demoFrom, from => (from === now ? 0 : from)).catch(() => undefined))
    return { text: `Playing the demo for ${DEMO_MS / 1000} seconds, with made-up numbers.`, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'mobile' || e.props.hasSurvey) return next(e)
    const now = await $.clock.now()
    const [all, from, picked] = await Promise.all([read($, limits), read($, demoFrom), modeNow($)])
    const isDemo = e.surface !== 'vscode' && now - from < DEMO_MS
    if (!isDemo && (picked === 'off' || all.length === 0)) return next(e)
    await lookAt($, now)

    if (e.surface === 'vscode') {
      await read($, minute)
      everyMinute ??= $.clock.every(60_000, () => void update($, minute, n => n + 1).catch(() => undefined))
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
    const isStill = !isDemo && (picked === 'still' || (e.surface === 'terminal' && e.viewport?.isFullscreen === false))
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
