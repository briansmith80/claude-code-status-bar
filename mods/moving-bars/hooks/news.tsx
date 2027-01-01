// A new version: the word at the right, on top of the bars, and what the panel
// tells of it. The status bar looks for one every six hours and writes down what
// it found, so nothing is asked for here. It and this mod carry the same number.

import type { ElementTable, RenderElement } from 'claude-code'

import type { Updating } from '../types'

/** `to` is the newest version. `bar` and `mod` are what is here, each null where it is that one already, or not to be brought there from here. */
export type News = { to: string; bar: string | null; mod: string | null }

const numbersIn = (version: string): number[] | null => (/^\d{1,9}(\.\d{1,9}){1,3}$/.test(version) ? version.split('.').map(Number) : null)
export function isNewer(one: string, other: string): boolean {
  const [a, b] = [numbersIn(one), numbersIn(other)]
  if (a === null || b === null) return false
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0)
  return false
}

/** Whether `is` is a version, and `to` or a later one. */
export const isThere = (is: string, to: string): boolean => numbersIn(is) !== null && !isNewer(to, is)

/** The status bar looks every six hours. Where it could not for a day, it is not told any more. */
const OLD_S = 86_400
/** `found` is the status bar's file, `<when> <version>`, and `missed` the version that an update did not reach. */
export function newsFrom(found: string, bar: string, mod: string | null, now: number, missed: string | null = null): News | null {
  const [, when, version] = /^(\d+) (\S+)\s*$/.exec(found) ?? []
  const fresh = version !== undefined && now / 1000 - Number(when) < OLD_S ? version : ''
  const to = missed !== null && !isThere(fresh, missed) ? missed : fresh
  const older = (is: string | null): string | null => (is !== null && isNewer(to, is.trim()) ? is.trim() : null)
  // Without the status bar nobody looks any more, and what the file says is from back then.
  if (numbersIn(bar.trim()) === null) return null
  const news = { to, bar: older(bar), mod: older(mod) }
  return news.bar === null && news.mod === null ? null : news
}

/** The store that a mod in this folder came from. Null for a copy that somebody put there by hand, which no store can bring up to date. */
export const storeOf = (root: string): string | null => /\/plugins\/cache\/([\w.-]+)\/usage-bars\/[^/]+\/?$/.exec(root.replaceAll('\\', '/'))?.[1] ?? null

/**
 * A later version of this mod that is installed already and only waits for the next start of Claude Code, brought by another chat or from a
 * shell. Claude Code keeps each version in a folder beside this one (`root`), and puts a file `.orphaned_at` into one that is not installed
 * any more. Where the one that runs here has none, it is still installed, as for another project: then no start would change anything.
 */
export async function laterHere(root: string, own: string, namesIn: (path: string) => Promise<string[]>, has: (path: string) => Promise<boolean>): Promise<string | null> {
  const at = root.replace(/[\\/]$/, '')
  if (!(await has(`${at}/.orphaned_at`))) return null
  const beside = at.replace(/[\\/][^\\/]+$/, '')
  let later: string | null = null
  for (const name of await namesIn(beside)) {
    if (isNewer(name, later ?? own) && (await has(`${beside}/${name}/.claude-plugin/plugin.json`)) && !(await has(`${beside}/${name}/.orphaned_at`))) later = name
  }
  return later
}

/** Git's own bash, by where Git says its programs are. Windows has another `bash` that belongs to its Linux, and finds none of the files. */
export const bashBeside = (path: string): string | null => /^(.+)\/[^/]+\/libexec\/git-core\/?$/.exec(path.trim().replaceAll('\\', '/'))?.[1]?.concat('/bin/bash.exe') ?? null

/** The version that is there after `claude plugin update --json`. */
export const nowIn = (out: string): string | null => /"newVersion":"([\w.-]+)"/.exec(out)?.[1] ?? null

/** What a command that failed said of it. */
export function whyOf(out: string): string {
  const lines = out.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '')
  const last = lines.at(-1) ?? ''
  try {
    const { message } = JSON.parse(last) as { message?: unknown }
    if (typeof message === 'string') return message
  } catch {}
  return (lines.find(line => /^✗|^Could not/.test(line)) ?? last).replace(/^✗ /, '') || 'it did not say why.'
}

const PAGE = 'https://github.com/briansmith80/claude-code-status-bar'
/** The room that the longer words need. */
const ROOMY = 40
const ROOMY_READY = 50

/** In the row that is empty anyway. It ends where the bars end, and Claude Code's own `[-]` stands behind it. `isReady` says that this version is on the computer and only waits for the next start. */
export function wordOf({ Box, Button, Text }: Pick<ElementTable, 'Box' | 'Button' | 'Text'>, { to, isReady }: { to: string; isReady: boolean }, { columns, hasIcons, isPlain, isBusy, open }: { columns: number; hasIcons: boolean; isPlain: boolean; isBusy: boolean; open: () => void }): RenderElement {
  const ready = `${hasIcons ? '↑ ' : ''}${to} ready${columns < ROOMY_READY ? '' : ', restart Claude Code'}`
  const word = isBusy ? 'updating…' : isReady ? ready : hasIcons ? `↑ ${to}${columns < ROOMY ? '' : ' update'}` : `update ${to}`
  return (
    <Box width={columns} height={1} justifyContent="flex-end">
      <Button key="news" plain onPress={open}>
        <Text {...(!isPlain && { color: 'success' })}>{word}</Text>
      </Button>
    </Box>
  )
}

/** On top of the panel's first side. Null where there is nothing to tell. `ready` is the version that waits for the next start, and `own` the one that runs here. */
export function newsOf({ Box, Button, Link, Text }: Pick<ElementTable, 'Box' | 'Button' | 'Link' | 'Text'>, { news, ready, own }: { news: News | null; ready: string | null; own: string | null }, state: Updating, go: () => void): RenderElement | null {
  const { is } = state
  // What went wrong before is over once it is there.
  if (news === null && ready !== null && (is === null || (is !== 'runs' && is.isAlarm)))
    return (
      <Box flexDirection="column">
        <Text bold>{`Version ${ready} is ready`}</Text>
        <Text>{`This chat still runs ${own ?? 'the old one'}.`}</Text>
        <Text>Start Claude Code again to get it.</Text>
        <Link href={`${PAGE}/releases/tag/v${ready}`}>What is new</Link>
      </Box>
    )
  if (news === null && is === null) return null
  const isBusy = is === 'runs'
  return (
    <Box flexDirection="column">
      {news !== null && <Text bold>{`Version ${news.to} is here`}</Text>}
      {news !== null && news.bar !== null && <Text>{`Your status bar is ${news.bar}`}</Text>}
      {news !== null && news.mod !== null && <Text>{`Your moving bars are ${news.mod}`}</Text>}
      {news !== null && <Link href={`${PAGE}/releases/tag/v${news.to}`}>What is new</Link>}
      {isBusy && <Text>Updating. This can take a minute.</Text>}
      {is !== null && is !== 'runs' && <Text {...(is.isAlarm && { color: 'error' })}>{is.text}</Text>}
      {is !== null && is !== 'runs' && is.isAlarm && <Link href={`${PAGE}#updating`}>How to update by hand</Link>}
      {news !== null && !isBusy && (
        <Box marginTop={1}>
          <Button key="update" variant="primary" onPress={go}>
            Update now
          </Button>
        </Box>
      )}
    </Box>
  )
}
