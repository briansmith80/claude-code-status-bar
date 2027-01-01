import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'
import { toldIn } from '../hooks/below'
import { bashBeside, isNewer, isThere, laterHere, newsFrom, newsOf, nowIn, storeOf, whyOf, wordOf } from '../hooks/news'
import { E, SAID_UNDER, band, engine, lineWith, pane, paned, rowsUnder, start, wordsIn } from './lab'
import type { Files, Mounted, Panel } from './lab'

const NOW = 1000
const AT = '/home/me/.claude'
/** As the status bar writes it: a link in a colour. */
const LINK = `${E}[0;32m${E}]8;;https://github.com/briansmith80/claude-code-status-bar/releases/tag/v2.33.0${E}\\↑ 2.33.0${E}]8;;${E}\\${E}[0m`
// Short, so that no part has to go for want of room.
const NEWS = `${SAID_UNDER}  ${LINK}`
type Ran = { exitCode: number; stdout: string; stderr: string }

/** A chat with the status bar's files, and the commands that were run. `by` answers them. */
async function chat($: Engine, on: On, { found = '2.33.0', bar = '2.32.0\n', conf = '', text = NEWS, platform = 'linux', env = {}, isWide = true, by = () => ({}) }: { found?: string; bar?: string; conf?: string; text?: string; platform?: string; env?: Record<string, string>; isWide?: boolean; by?: (argv: string[], files: Files) => Partial<Ran> | Promise<Partial<Ran>> } = {}) {
  const files: Files = { all: new Map([[`${AT}/statusline.conf`, conf], [`${AT}/.statusline-version`, bar], [`${AT}/.statusline-update-cache`, found && `${Math.floor(Date.now() / 1000)} ${found}\n`]]), said: [] }
  const was = { open: false, toasts: [] as string[], ran: [] as string[][] }
  on('session.info', () => ({ value: { platform, state: { status: 'idle' } } }) as never)
  on('process.run' as never, (async (_: unknown, e: { argv: string[] }) => (was.ran.push([...e.argv]), { value: { exitCode: 0, stdout: '', stderr: '', ...(await by([...e.argv], files)) } })) as never)
  on('ui.panes', () => ({ value: was.open ? [{ id: 'usage', title: 'Usage', isPlaced: true }] : [] }) as never)
  on('ui.open', () => ((was.open = isWide), { value: isWide ? { isPlaced: true } : { isPlaced: false, reason: 'narrow' } }) as never)
  on('ui.close', () => ((was.open = false), { value: undefined }) as never)
  on('ui.toast', (_, e) => (was.toasts.push(JSON.stringify(e)), { value: undefined }) as never)
  on('ui.render', { component: 'AbovePrompt' }, (() => ({ type: 'Box', props: {}, children: [] })) as never)
  on('ui.render', { component: 'StatusLine' }, (_, e, next) => next(e))
  const clock = engine(on, { files, env })
  await $.session.start(start)
  await clock.settle()
  const line = await lineWith($, text)
  const settle = async (): Promise<void> => {
    await clock.advance(100)
    await clock.settle()
  }
  await settle()
  const ui = async (props: Record<string, unknown> = {}): Promise<Panel & Mounted> => {
    const is = (await $.ui.mount(band('terminal', props))) as never as Panel & Mounted
    await settle()
    return is
  }
  const button = async (is: Panel): Promise<string | undefined> => (await is.findAll({ type: 'Button' })).map(one => one.text).join() || undefined
  return { files, was, clock, line, settle, ui, button }
}
const succeed = (argv: string[], files: Files): Partial<Ran> => {
  if (argv.includes('--update')) {
    files.all.set(`${AT}/.statusline-version`, '2.33.0\n')
    files.all.delete(`${AT}/.statusline-update-cache`)
  }
  return {}
}

test('a version is newer by its numbers, and what is no version never is', () => {
  for (const [one, other] of [['2.33.0', '2.32.9'], ['2.10.0', '2.9.9'], ['3.0', '2.99.99'], ['2.33.0.1', '2.33.0']] as const) expect([isNewer(one, other), isNewer(other, one)]).toEqual([true, false])
  for (const [one, other] of [['2.33.0', '2.33.0'], ['2.33', '2.33.0'], ['', '2.0.0'], ['v3.0.0', '2.0.0'], ['<html>', '2.0.0'], ['3.0.0', ''], ['3.0.0-beta', '2.0.0']] as const) expect(isNewer(one, other)).toBe(false)
})

test('only a version that can be read is there', () => {
  expect([isThere('2.33.0', '2.33.0'), isThere('2.34.0', '2.33.0'), isThere('2.32.0', '2.33.0'), isThere('', '2.33.0'), isThere('main', '2.33.0')]).toEqual([true, true, false, false, false])
})

test('the news name what is behind, the status bar or this mod', () => {
  expect(newsFrom('1 2.33.0\n', '2.32.0\n', '2.32.0', NOW)).toEqual({ to: '2.33.0', bar: '2.32.0', mod: '2.32.0' })
  expect(newsFrom('1 2.33.0', '2.33.0\n', '2.32.0', NOW)).toEqual({ to: '2.33.0', bar: null, mod: '2.32.0' })
  expect(newsFrom('1 2.33.0', '2.32.0', null, NOW)).toEqual({ to: '2.33.0', bar: '2.32.0', mod: null })
  // Nothing newer, no status bar that looks for one, or a file that says something else.
  for (const [found, bar, mod] of [['1 2.32.0', '2.32.0', '2.32.0'], ['1 2.31.0', '2.32.0', '2.32.0'], ['1 2.33.0', '', '2.32.0'], ['', '2.32.0', '2.32.0'], ['1 <!DOCTYPE', '2.32.0', '2.32.0'], [`1 2.33.0${E}[31m`, '2.32.0', '2.32.0'], ['2.33.0', '2.32.0', null]] as const) expect(newsFrom(found, bar, mod, NOW)).toBe(null)
  // Nobody could look for a day.
  expect([newsFrom('1 2.33.0', '2.32.0', null, NOW + 86_300_000)?.to, newsFrom('1 2.33.0', '2.32.0', null, NOW + 86_400_000)]).toEqual(['2.33.0', null])
  // One that an update did not reach stays, until a later one is out or it is there.
  expect(newsFrom('', '2.33.0', '2.32.0', NOW, '2.33.0')).toEqual({ to: '2.33.0', bar: null, mod: '2.32.0' })
  expect(newsFrom('1 2.34.0', '2.33.0', '2.32.0', NOW, '2.33.0')!.to).toBe('2.34.0')
  expect(newsFrom('', '2.33.0', '2.33.0', NOW, '2.33.0')).toBe(null)
})

test('it knows the store it came from, and Git\'s own bash', () => {
  expect(storeOf('C:\\Users\\me\\.claude\\plugins\\cache\\claude-code-status-bar\\usage-bars\\2.32.0')).toBe('claude-code-status-bar')
  expect(storeOf('/home/me/.claude/plugins/cache/my-fork/usage-bars/2.32.0/')).toBe('my-fork')
  for (const by of ['/home/me/.claude/dev-mods/1/usage-bars', '/src/mods/moving-bars', '/x/plugins/cache/a b/usage-bars/1', '/x/plugins/cache/$(id)/usage-bars/1']) expect(storeOf(by)).toBe(null)
  expect(bashBeside('C:/Program Files/Git/mingw64/libexec/git-core\n')).toBe('C:/Program Files/Git/bin/bash.exe')
  expect(bashBeside('D:\\Git\\clangarm64\\libexec\\git-core')).toBe('D:/Git/bin/bash.exe')
  expect(bashBeside('')).toBe(null)
})

test('a later version that is installed already only waits for a start', async () => {
  const beside = 'C:\\Users\\me\\.claude\\plugins\\cache\\store\\usage-bars'
  /** Each version's folder, with the files in it. */
  const look = (folders: Record<string, string[]>, root = `${beside}\\2.32.0`) =>
    laterHere(root, '2.32.0', async path => (path === beside ? Object.keys(folders) : []), async path => {
      const [name, ...file] = path.slice(beside.length + 1).split(/[\\/]/)
      return folders[name!]?.includes(file.join('/')) ?? false
    })
  const [IS, LEFT] = ['.claude-plugin/plugin.json', '.orphaned_at']
  expect(await look({ '2.32.0': [IS, LEFT], '2.33.0': [IS] })).toBe('2.33.0')
  expect(await look({ '2.32.0': [IS, LEFT], '2.33.0': [IS] }, `${beside}\\2.32.0\\`)).toBe('2.33.0')
  // The newest counts, in any order, and by its numbers.
  expect(await look({ '2.100.0': [IS], '2.32.0': [IS, LEFT], '2.99.0': [IS] })).toBe('2.100.0')
  // This one is installed too, for another project: no start would change that.
  expect(await look({ '2.32.0': [IS], '2.33.0': [IS] })).toBe(null)
  // One that is half there, taken away again, older, or no version.
  const others: Record<string, string[]>[] = [{ '2.33.0': [] }, { '2.33.0': [IS, LEFT] }, { '2.31.0': [IS] }, { main: [IS] }, {}]
  for (const other of others) expect(await look({ '2.32.0': [IS, LEFT], ...other })).toBe(null)
})

/** What a drawing says, and the keys of its buttons. */
function toldOf(drawn: unknown): string {
  const all: string[] = []
  const walk = (is: unknown): void => {
    if (Array.isArray(is)) is.forEach(walk)
    else if (typeof is === 'string') all.push(is)
    else if (is !== null && typeof is === 'object') {
      const { type, key, props, children } = is as { type?: string; key?: string; props?: { children?: unknown }; children?: unknown }
      if (type === 'Button') all.push(`[${key ?? (props as { key?: string }).key}]`)
      walk(children ?? props?.children)
    }
  }
  walk(drawn)
  return all.join('|')
}
const ELEMENTS = { Box: 'Box', Button: 'Button', Link: 'Link', Text: 'Text' } as never

test('the word for it says to start again, shorter where there is less room, and an update that runs goes first', () => {
  const word = (columns: number, more: object = {}, isReady = true): string => toldOf(wordOf(ELEMENTS, { to: '2.33.0', isReady }, { columns, hasIcons: true, isPlain: false, isBusy: false, open: () => undefined, ...more }))
  expect([word(100), word(50), word(49), word(100, { hasIcons: false }), word(30, { hasIcons: false })]).toEqual(['[news]|↑ 2.33.0 ready, restart Claude Code', '[news]|↑ 2.33.0 ready, restart Claude Code', '[news]|↑ 2.33.0 ready', '[news]|2.33.0 ready, restart Claude Code', '[news]|2.33.0 ready'])
  expect([word(100, { isBusy: true }), word(100, {}, false)]).toEqual(['[news]|updating…', '[news]|↑ 2.33.0 update'])
})

test('the panel says what to do for it and has no button, and what has still to be brought goes first', () => {
  const panel = (news: object | null, ready: string | null, is: object | null = null): string => toldOf(newsOf(ELEMENTS, { news, ready, own: '2.32.0' } as never, { is, mod: null, to: null } as never, () => undefined))
  expect(panel(null, '2.33.0')).toBe('Version 2.33.0 is ready|This chat still runs 2.32.0.|Start Claude Code again to get it.|What is new')
  expect(panel({ to: '2.34.0', bar: '2.33.0', mod: '2.33.0' }, '2.33.0')).toMatch(/^Version 2\.34\.0 is here.*\[update\]/)
  // Right after an update its own words say it, and once is enough.
  expect(panel(null, '2.33.0', { text: 'Done, you have 2.33.0 now.', isAlarm: false })).toBe('Done, you have 2.33.0 now.')
  // What went wrong before it came from elsewhere is over.
  expect(panel(null, '2.33.0', { text: 'Moving bars not updated: no', isAlarm: true })).toMatch(/^Version 2\.33\.0 is ready/)
  expect(newsOf(ELEMENTS, { news: null, ready: null, own: '2.32.0' }, { is: null, mod: null, to: null }, () => undefined)).toBe(null)
})

test('it reads which version Claude Code has now', () => {
  expect(nowIn('{"command":"update","outcome":"ok","message":"usage-bars is already at the latest version (2.33.0).","oldVersion":"2.32.0","newVersion":"2.33.0"}\n')).toBe('2.33.0')
  expect(nowIn('something else')).toBe(null)
})

test('what a failed command said is told in one line', () => {
  expect(whyOf('Checking latest...\n  2.33.0 available (you have 2.32.0)\n  ✗ failed to download statusline-command.sh\n  Update aborted; nothing was changed. Update manually:\n    curl x | bash')).toBe('failed to download statusline-command.sh')
  expect(whyOf('Checking latest...\n  Could not reach the update source. Try again, or update manually:\n    curl x | bash')).toBe('Could not reach the update source. Try again, or update manually:')
  expect(whyOf('{"command":"update","outcome":"failed","message":"Plugin \\"usage-bars\\" is not installed"}')).toBe('Plugin "usage-bars" is not installed')
  expect([whyOf('one\ntwo\n'), whyOf('')]).toEqual(['two', 'it did not say why.'])
})

test('a new version stands at the right in the empty row, and then not under the message box too', async ($, on) => {
  const { ui, button, line, settle } = await chat($, on)
  const is = await ui()
  expect(await button(is)).toBe('↑ 2.33.0 update')
  expect((await rowsUnder(line)).join()).not.toMatch(/2\.33\.0/)
  expect((await rowsUnder(line)).join()).toMatch(/my\\project/)
  await is.unmount()
  // No gap for it, or put away: the status bar tells it as before.
  for (const props of [{ maxRows: 4 }, { isCollapsed: true }]) {
    const other = await ui(props)
    await settle()
    expect([await button(other), /↑ 2\.33\.0/.test((await rowsUnder(line)).join())]).toEqual([undefined, true])
    await other.unmount()
  }
  const thin = await ui({ bodyColumns: 36 })
  expect(await button(thin)).toBe('↑ 2.33.0')
  await thin.unmount()
})

for (const [why, given] of [['nothing is newer', { found: '2.32.0' }], ['nobody looked yet', { found: '' }], ['the status bar is gone', { bar: '' }]] as const)
  test(`there is no such word where ${why}`, async ($, on) => {
    const { ui, button } = await chat($, on, given)
    const is = await ui()
    expect(await button(is)).toBe(undefined)
    await is.unmount()
  })

test('without icons it is written out', async ($, on) => {
  const { ui, button } = await chat($, on, { conf: 'use_icons=false\n' })
  const is = await ui()
  expect(await button(is)).toBe('update 2.33.0')
  await is.unmount()
})

test('a press opens the panel and never closes it, and nothing is updated by that', async ($, on) => {
  const { ui, was, settle } = await chat($, on)
  const is = await ui()
  for (let times = 0; times < 2; times += 1) {
    await is.press({ key: 'news' })
    await settle()
    expect(was.open).toBe(true)
  }
  const side = (await $.ui.mount(pane('terminal'))) as never as Panel
  expect(await wordsIn(side)).toMatch(/Version 2\.33\.0 is here\|Your status bar is 2\.32\.0/)
  expect(was.ran).toEqual([])
  await side.unmount()
  await is.unmount()
})

test('in a window without room for the panel it says how to get there', async ($, on) => {
  const { ui, was, settle } = await chat($, on, { isWide: false })
  const is = await ui()
  await is.press({ key: 'news' })
  await settle()
  expect(was.toasts.join()).toMatch(/\/bars panel/)
  await is.unmount()
})

test('Update now runs the status bar\'s own update once, says so, and the word is gone', async ($, on) => {
  let end: () => void = () => undefined
  const { ui, button, was, settle, line } = await chat($, on, { by: async (argv, files) => (await new Promise<void>(resolve => (end = resolve)), succeed(argv, files)) })
  const is = await ui()
  const side = (await $.ui.mount(pane('terminal'))) as never as Panel
  await side.press({ key: 'update' })
  await settle()
  expect([await button(is), /can take a minute/.test(await wordsIn(side)), (await side.find({ key: 'update' })) === undefined]).toEqual(['updating…', true, true])
  end()
  await settle()
  expect(was.ran).toEqual([['bash', `${AT}/statusline-command.sh`, '--update']])
  expect(await wordsIn(side)).toMatch(/Done, you have 2\.33\.0 now\./)
  expect(await button(is)).toBe(undefined)
  // Its last text still tells of it.
  expect((await rowsUnder(line)).join()).not.toMatch(/2\.33\.0/)
  await side.unmount()
  await is.unmount()
})

test('on Windows it takes Git\'s bash, and never the one of Windows\' own Linux', async ($, on) => {
  const { was, settle } = await chat($, on, { platform: 'windows', by: (argv, files) => (argv[0] === 'git' ? { stdout: 'C:/Program Files/Git/mingw64/libexec/git-core\n' } : succeed(argv, files)) })
  const side = (await $.ui.mount(pane('terminal'))) as never as Panel
  await side.press({ key: 'update' })
  await settle()
  expect(was.ran.map(([one]) => one)).toEqual(['git', 'C:/Program Files/Git/bin/bash.exe'])
  await side.unmount()
})

for (const [why, by, says] of [
  ['the download fails', () => ({ exitCode: 1, stdout: `  ✗ failed ${E}[31mto download x` }), /Status bar not updated: failed to download x/],
  ['GitHub still has the old one', () => ({}), /not hand it out yet/],
  ['Git Bash is not there', (argv: string[]) => (argv[0] === 'git' ? { exitCode: 1 } : {}), /Git Bash was not found/],
] as const)
  test(`where ${why} it says so, and can be tried again`, async ($, on) => {
    const { settle } = await chat($, on, { by, ...(/Bash/.test(why) && { platform: 'windows' }) })
    const side = (await $.ui.mount(pane('terminal'))) as never as Panel
    await side.press({ key: 'update' })
    await settle()
    expect(await wordsIn(side)).toMatch(says)
    expect((await side.find({ key: 'update' }))?.text).toMatch(/Update now/)
    await side.unmount()
  })

test('a status line without bars does not tell it a second time', async ($, on) => {
  const seen: (string | null)[] = []
  on('ui.render', { component: 'StatusLine' }, (_, e, next) => (seen.push(e.props.text), next(e)))
  const { ui, button, settle } = await chat($, on, { text: `C:\\my\\project  ${LINK}  ↑3` })
  expect(seen.at(-1)).toMatch(/2\.33\.0/)
  const is = await ui()
  await settle()
  expect([await button(is), seen.at(-1)]).toEqual(['↑ 2.33.0 update', 'C:\\my\\project  ↑3'])
  await is.unmount()
})

test('what an update did not reach stays to be tried, though the status bar forgot it', async ($, on) => {
  const { files, settle } = await chat($, on, { by: (_, all) => (all.all.delete(`${AT}/.statusline-update-cache`), { exitCode: 1, stdout: '✗ no' }) })
  const side = (await $.ui.mount(pane('terminal'))) as never as Panel
  await side.press({ key: 'update' })
  await settle()
  expect(files.all.has(`${AT}/.statusline-update-cache`)).toBe(false)
  expect(await wordsIn(side)).toMatch(/Version 2\.33\.0 is here.*not updated: no/)
  await side.unmount()
})

test('a version file that is gone afterwards is no success', async ($, on) => {
  const { settle } = await chat($, on, { by: (_, all) => (all.all.set(`${AT}/.statusline-version`, 'x'), {}) })
  const side = (await $.ui.mount(pane('terminal'))) as never as Panel
  await side.press({ key: 'update' })
  await settle()
  expect(await wordsIn(side)).not.toMatch(/Done/)
  await side.unmount()
})

test('a reload in the middle of an update gives the button back', async ($, on) => {
  const { settle } = await chat($, on, { by: () => new Promise(() => undefined) })
  const side = (await $.ui.mount(pane('terminal'))) as never as Panel
  await side.press({ key: 'update' })
  await settle()
  expect((await side.find({ key: 'update' })) === undefined).toBe(true)
  await $.session.start(start)
  await settle()
  expect((await side.find({ key: 'update' }))?.text).toMatch(/Update now/)
  await side.unmount()
})

test('a reload in the middle of a compact gives its button back', async ($, on) => {
  const { clock } = paned(on, { compact: () => new Promise(() => undefined) })
  await $.session.start(start)
  await clock.settle()
  await $.command.run({ command: 'bars', args: 'panel' } as never)
  await clock.settle()
  const side = (await $.ui.mount(pane('terminal'))) as never as Panel
  await side.press({ key: 'compact' })
  await side.press({ key: 'compact-yes' })
  await clock.settle()
  expect(await wordsIn(side)).toMatch(/Compacting\./)
  await $.session.start(start)
  await clock.settle()
  expect((await side.find({ key: 'compact' }))?.text).toMatch(/Compact now/)
  await side.unmount()
})

test('the version the status bar tells of is a part of its own, not a word in a folder name', () => {
  expect(toldIn('~/my update 1.0  \u2191 3.0')).toBe('3.0')
  expect(toldIn('~/my update 1.0  $0.45')).toBe(null)
  expect(toldIn('$0.45  \x1b]8;;https://example.com\x07\x1b[33mupdate 2.33.0\x1b[0m\x1b]8;;\x07\n~/x')).toBe('2.33.0')
})
