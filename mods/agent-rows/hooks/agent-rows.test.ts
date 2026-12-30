import type { On, RenderPropsOf } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { descWidthFor, palette, parseConf, renderRow, sanitize } from './agent-row'

const NOW = 1_800_000_000_000
const MONO = palette('mono', false)
const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '')

const AGENT = {
  id: 'a1',
  description: 'research',
  type: 'Explore',
  status: 'running',
  kind: 'local_agent',
  taskStatus: 'running',
  label: 'research the docs',
  startTime: NOW - 75_000,
  cwd: '/tmp',
  tokenCount: 12_345,
  tokenSamples: [10_000, 10_500, 11_000, 11_500, 12_345],
  hasRow: true,
  rowIds: ['a1'],
  columns: 100,
  isHidden: false,
} satisfies RenderPropsOf['AgentRow']

describe('renderRow', () => {
  test('shows icon, text, elapsed, tokens, rate and sparkline', () => {
    const row = strip(renderRow(AGENT, 17, 100, MONO, NOW))
    expect(row).toBe('⚒ research the docs  1m15s · 12.3k tok · 117 tok/s ▅▅▅█')
  })

  test('drops the sparkline, then the rate, then shortens the text to fit', () => {
    expect(strip(renderRow(AGENT, 17, 50, MONO, NOW))).toBe('⚒ research the docs  1m15s · 12.3k tok · 117 tok/s')
    expect(strip(renderRow(AGENT, 17, 40, MONO, NOW))).toBe('⚒ research the docs  1m15s · 12.3k tok')
    expect(strip(renderRow(AGENT, 17, 20, MONO, NOW))).toBe('⚒ research the docs')
    expect(strip(renderRow(AGENT, 17, 14, MONO, NOW))).toBe('⚒ research th…')
  })

  test('leaves out the readings from before the first request', () => {
    const row = strip(renderRow({ ...AGENT, tokenSamples: [0, 0, 10_000, 10_500, 11_000] }, 17, 100, MONO, NOW))
    expect(row).toBe('⚒ research the docs  1m15s · 12.3k tok · 100 tok/s ██')
  })

  test('marks each status', () => {
    const icon = (status: string) => strip(renderRow({ ...AGENT, status }, 17, 100, MONO, NOW))[0]
    expect(icon('completed')).toBe('✓')
    expect(icon('failed')).toBe('✗')
    expect(icon('killed')).toBe('✗')
    expect(icon('pending')).toBe('◌')
    expect(icon('idle')).toBe('⚒')
  })

  test('colours the icon with the theme and resets after it', () => {
    const row = renderRow(AGENT, 17, 100, palette('default', false), NOW)
    expect(row.startsWith('\x1b[0;33m⚒\x1b[0m ')).toBe(true)
  })

  test('NO_COLOR and an unknown theme', () => {
    expect(palette('nord', true)).toEqual(MONO)
    expect(palette('no-such-theme', false)).toEqual(palette('default', false))
  })
})

describe('helpers', () => {
  test('sanitize strips escape sequences and control characters', () => {
    expect(sanitize('a\x1b[31mb\x1b]8;;http://x\x07c\nd')).toBe('abcd')
  })

  test('descWidthFor aligns rows, between 8 and 44 columns', () => {
    expect(descWidthFor([{ status: 'running', label: 'ab' }])).toBe(8)
    expect(descWidthFor([{ status: 'running', label: 'x'.repeat(50) }])).toBe(44)
  })

  test('parseConf reads keys, quotes and comments', () => {
    expect(parseConf('colour_theme="nord" # c\n# x=y\nsubagent_rows=false\n')).toEqual({
      colour_theme: 'nord',
      subagent_rows: 'false',
    })
  })
})

describe('the AgentRow hook', () => {
  test('sets the row body', async ($, on) => {
    mock.clock(on, { now: NOW })
    mock.env(on, { HOME: '/nonexistent', NO_COLOR: '1' })
    let body: string | undefined
    on('ui.render', { component: 'AgentRow' }, (_, e, next) => {
      body = e.props.body
      return next(e)
    })
    const ui = await $.ui.mount({ plugin: 'status-bar-agent-rows', surface: 'terminal', component: 'AgentRow', props: AGENT })
    expect(body).toBe('⚒ research the docs  1m15s · 12.3k tok · 117 tok/s ▅▅▅█')
    await ui.unmount()
  })
})

test('lines up with the other rows and keeps Claude Code\'s row when turned off', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.env(on, { HOME: '/nonexistent', NO_COLOR: '1' })
  const { rowIds: _, columns: __, isHidden: ___, ...info } = AGENT
  on('agent.list', () => ({ value: [{ ...info }, { ...info, id: 'a2', label: 'a much longer description here' }] }))
  const bodies: (string | undefined)[] = []
  on('ui.render', { component: 'AgentRow' }, (_, e, next) => {
    bodies.push(e.props.body)
    return next(e)
  })
  const ui = await $.ui.mount({
    plugin: 'status-bar-agent-rows',
    surface: 'terminal',
    component: 'AgentRow',
    props: { ...AGENT, rowIds: ['a1', 'a2'] },
  })
  expect(bodies.at(-1)).toBe('⚒ research the docs' + ' '.repeat(13) + '  1m15s · 12.3k tok · 117 tok/s ▅▅▅█')
  await ui.unmount()
})

// The status bar's files, by path, for the hook's `$.fs`. `read` lists the files
// that were read. The engine spells a path the way of the system it runs on: on
// Windows `/home/me` comes as `C:\home\me`, and `isWindows` says so.
function disk(on: On, files: Record<string, string>, canLook: boolean) {
  const seen = { read: [] as string[], isWindows: false }
  const plain = (path: string) => path.replace(/^[A-Za-z]:/, '').replaceAll('\\', '/')
  const answer = (name: string, by: (path: string) => unknown) =>
    (on as unknown as (name: string, hook: (_: unknown, e: { path: string }) => unknown) => void)(name, (_, e) => {
      seen.isWindows ||= /^[A-Za-z]:\\/.test(e.path)
      return by(plain(e.path))
    })
  answer('fs.exists', path => (canLook ? { value: path in files } : { deny: 'not allowed' }))
  answer('fs.read', path => {
    seen.read.push(path)
    return path in files ? { value: files[path] } : { deny: 'ENOENT' }
  })
  return seen
}

// One row drawn with those files. `isDrawn` is false when the row is left to Claude Code.
async function rowWith($: Engine, on: On, files: Record<string, string>, env: Record<string, string> = {}, canLook = true) {
  mock.clock(on, { now: NOW })
  mock.env(on, { HOME: '/home/me', NO_COLOR: '1', ...env })
  const seen = disk(on, files, canLook)
  let body: string | undefined
  on('ui.render', { component: 'AgentRow' }, (_, e, next) => {
    body = e.props.body
    return next(e)
  })
  const ui = await $.ui.mount({ plugin: 'status-bar-agent-rows', surface: 'terminal', component: 'AgentRow', props: AGENT })
  await ui.unmount()
  return { ...seen, isDrawn: body !== undefined }
}

// The same rule as statusline-command.sh and the moving bars: another folder of
// Claude Code's counts only when the status bar is installed or set up there, or
// when the usual folder has no status bar.
describe('where statusline.conf is read', () => {
  const USUAL = '/home/me/.claude'
  const OFF = 'subagent_rows=false\n'
  const BAR = { [`${USUAL}/statusline-command.sh`]: '', [`${USUAL}/statusline.conf`]: OFF }

  test('in the usual folder when no other is named', async ($, on) => {
    const { read, isDrawn } = await rowWith($, on, BAR)
    expect([read, isDrawn]).toEqual([[`${USUAL}/statusline.conf`], false])
  })

  for (const [why, files] of [
    ['the status bar is installed there', { ...BAR, '/other/statusline-command.sh': '' }],
    ['the status bar has its settings there', { ...BAR, '/other/statusline.conf': 'colour_theme=nord\n' }],
    ['the usual folder has no status bar', { [`${USUAL}/statusline.conf`]: OFF }],
  ] as const) {
    test(`in another folder of Claude Code's when ${why}`, async ($, on) => {
      const { read, isDrawn } = await rowWith($, on, files, { CLAUDE_CONFIG_DIR: '/other' })
      expect([read, isDrawn]).toEqual([['/other/statusline.conf'], true])
    })
  }

  test('in the usual folder when the status bar is only there, so a second profile follows its switch', async ($, on) => {
    const { read, isDrawn } = await rowWith($, on, BAR, { CLAUDE_CONFIG_DIR: '/other' })
    expect([read, isDrawn]).toEqual([[`${USUAL}/statusline.conf`], false])
  })

  test('a folder that cannot be looked at counts as one without the status bar', async ($, on) => {
    const { read, isDrawn } = await rowWith($, on, BAR, { CLAUDE_CONFIG_DIR: '/other' }, false)
    expect([read, isDrawn]).toEqual([['/other/statusline.conf'], true])
  })

  test('on Windows a folder written with backslashes is read as it is', async ($, on) => {
    const files = { ...BAR, [`${USUAL}/statusline.conf`]: '', '/Users/me/second/statusline.conf': OFF }
    const { read, isDrawn, isWindows } = await rowWith($, on, files, { CLAUDE_CONFIG_DIR: 'C:\\Users\\me\\second\\' })
    // Elsewhere a backslash is a letter of a name, and there is no such folder.
    if (isWindows) expect([read, isDrawn]).toEqual([['/Users/me/second/statusline.conf'], false])
  })
})
