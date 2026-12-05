import type { RenderPropsOf } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'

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
