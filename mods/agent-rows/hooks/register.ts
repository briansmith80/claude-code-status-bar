// register.ts - the agent panel rows as a Claude Code mod.
//
// Claude Code deprecated the `subagentStatusLine` setting in favour of mods.
// This hook draws the same rows statusline-subagent.js drew, through
// `ui.render` on `AgentRow`: it sets the row's `body` text (ANSI colours
// allowed) and leaves everything else to Claude Code. `subagent_rows=false`
// in statusline.conf, or any error, keeps Claude Code's own row.

import type { EngineInterface, Register } from 'claude-code'

import { descWidthFor, palette, parseConf, renderRow } from './agent-row'

// statusline.conf is re-read at most this often, so edits show without a restart.
const CONF_TTL_MS = 5000

let conf: Record<string, string> = {}
let confReadAt = -Infinity

// The conf lives next to statusline-command.sh, in the folder the script itself
// picks: $CLAUDE_CONFIG_DIR only when the status bar is installed or set up
// there, or when ~/.claude has no install, else ~/.claude. A second profile can
// still run the status bar from ~/.claude, and the moving bars use the same rule,
// so their switch for the agent rows lands in the file that is read here.
async function confDir($: EngineInterface): Promise<string> {
  const home = (await $.env.get('HOME')) || (await $.env.get('USERPROFILE'))
  const usual = `${home}/.claude`
  const profile = await $.env.get('CLAUDE_CONFIG_DIR')
  if (!profile) return usual
  // A file that cannot be looked at counts as not there.
  const has = (path: string): Promise<boolean> => $.fs.exists(path).catch(() => false)
  const [hasScript, hasConf, hasUsual] = await Promise.all([
    has(`${profile}/statusline-command.sh`),
    has(`${profile}/statusline.conf`),
    has(`${usual}/statusline-command.sh`),
  ])
  return hasScript || hasConf || !hasUsual ? profile : usual
}

async function loadConf($: EngineInterface, now: number): Promise<Record<string, string>> {
  if (now - confReadAt < CONF_TTL_MS) return conf
  confReadAt = now
  try {
    conf = parseConf(await $.fs.read(`${await confDir($)}/statusline.conf`))
  } catch {
    conf = {} // no conf file: defaults
  }
  return conf
}

export const register: Register = on => {
  on('ui.render', { component: 'AgentRow' }, async ($, e, next) => {
    try {
      const now = await $.clock.now()
      const settings = await loadConf($, now)
      if (settings.subagent_rows === 'false') return next(e)

      const clr = palette(settings.colour_theme, Boolean(await $.env.get('NO_COLOR')))
      const rowIds = new Set(e.props.rowIds)
      // Every visible row, so their numbers line up; this row alone if the list fails.
      const rows = await $.agent.list().then(all => all.filter(a => rowIds.has(a.id)), () => [])
      const descWidth = descWidthFor(rows.length ? rows : [e.props])
      const columns = e.props.columns && e.props.columns > 10 ? e.props.columns : 80

      const body = renderRow(e.props, descWidth, columns, clr, now)
      return next({ ...e, props: { ...e.props, body } })
    } catch {
      return next(e)
    }
  })
}
