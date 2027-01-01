import { expect, test } from 'claude-code/testing'
import { cellsIn, rowOf } from '../hooks/cells'
import { blockIn, changed, CHOICES, chosenIn, isSet, lookOf, picksOf, SETTINGS, themeOf, valueIn, withBlock } from '../hooks/conf'
import { DEMO_MS } from '../hooks/demo'
import { agentRow, familyOf, levelOf, namesWide, parentsIn } from '../hooks/agents'
import { begun, uncounted, IDLE, started, stopped } from '../hooks/busy'
import { advance } from '../hooks/motion'
import { size } from '../hooks/reading'
import { styled } from '../hooks/styled'
import type { Styled } from '../hooks/styled'
import { DEFAULT_LOOK, parseConf, THEMES, USUAL } from '../hooks/theme'
import { cellsOf, rowsIn, spotsIn, toldBy } from '../hooks/under'
import { viewOf } from '../hooks/view'
import { isOfChat } from '../hooks/words'
import type { Busy, Helper } from '../types'
import { ALL_SAID, BLOCKS, CONFS, COST, CTX, DOING, DRESS, E, EFFORT, FIVE, HOUR, LINES, MINE, MODEL, ON, OPUS, PLACE, RATE, RESTS, S, SAID_UNDER, STASH, T, TIME, TOKENS, WEEK, agentList, agentText, answer, answered, append, atRest, band, below, call, engine, five, listed, measure, pane, plain, props, row, rowsUnder, run, said, start, state, tabbed, text, under, usageFile, weekly, wordsAbove, wordsIn, worker } from './lab'
import type { Files, Mounted, Panel, Ui } from './lab'

// ---- The settings ----

test('one switch turns one part on or off, and no line of the person\'s own is touched', () => {
  for (const conf of CONFS) {
    for (const { key } of SETTINGS) {
      const was = ON(conf)
      const there = changed(conf, { [key]: !was[key] })
      expect([conf, key, ON(there)]).toEqual([conf, key, { ...was, [key]: !was[key] }])
      expect([key, there.startsWith(conf), there.endsWith('\n'), blockIn(there) !== '']).toEqual([key, true, true, true])
      // And back again: then there is nothing left to say.
      const back = changed(there, { [key]: was[key]! })
      expect([conf, key, ON(back), blockIn(back)]).toEqual([conf, key, was, ''])
      expect(back.replace(/\n$/, '')).toBe(conf.replace(/\n$/, ''))
      expect(withBlock(there, '').replace(/\n$/, '')).toBe(conf.replace(/\n$/, ''))
    }
  }
})

test('a look and a theme are picked at once, and more picks add up in the one block', () => {
  for (const conf of CONFS) {
    const simple = changed(conf, picksOf('simple'))
    // What only the panel tells stays as it was.
    expect([conf, lookOf(simple), ...(['show_cost', 'show_duration'] as const).map(key => isSet(simple, key))]).toEqual([conf, 'simple', isSet(conf, 'show_cost'), isSet(conf, 'show_duration')])
    const full = changed(simple, picksOf('full'))
    expect([conf, lookOf(full), Object.entries(ON(full)).every(([key, is]) => key === 'show_fast_mode' || is === !['bars_under', 'bars_emoji', 'show_claude_status', 'auto_update'].includes(key))]).toEqual([conf, 'full', true])
    const both = changed(changed(simple, {}, 'dracula'), { show_stash: true })
    expect([conf, lookOf(both), themeOf(both), isSet(both, 'show_stash'), both.split('# >>>').length]).toEqual([conf, 'own', 'dracula', true, 2])
    expect(parseConf(both)).toEqual({ theme: THEMES.dracula, gradient: 'true', hasShine: true, says: USUAL })
    // By hand after the block, and it has the last word.
    expect(themeOf(changed(`${both}colour_theme=matrix\n`, { show_stash: false }))).toBe('matrix')
  }
  // As it comes is a look of its own, and a way back to it.
  expect(lookOf('')).toBe('usual')
  for (const conf of ['show_tokens=true\nshow_model=false\n', 'show_cost=false\n', changed('', picksOf('simple')), changed('', picksOf('full'))]) expect([conf, lookOf(changed(conf, picksOf('usual')))]).toEqual([conf, 'usual'])
  expect(changed(changed('', picksOf('full')), picksOf('usual'))).toBe('')
  expect(themeOf(changed('', {}, 'nope'))).toBe('default')
  expect(valueIn("show_cost='false' # no\n", 'show_cost')).toBe('false')
})

test('a switch is saved in the status bar\'s settings, after a copy of them was made', async ($, on) => {
  const { ui, files, press, words, now, at } = await tabbed($, on, MINE)
  expect(await words()).toBe("Usage|Agents|Settings|● Context|● 5-hour limit|● Weekly limit|● Folder|● Git branch|● Claude's work|● Warm or cold|○ Emojis|● Agent list|● Time|● Cost|○ Claude status|Fewer settings|● Run-out warning|● Shine on change|● Model|● Effort|○ Fast mode|○ Lines changed|● Changed files|○ Push and pull|○ Stashes|○ Pull request|○ Worktree|○ Name from --agent|○ Vim mode|● What got done|● Agent list in my colours|○ Tokens|● Cost per hour|● Also next to the folder|● 2x usage|○ Update by itself")
  await press('show_cost')
  expect([/● Time\|○ Cost\|/.test(await words()), blockIn(now()!), files.all.get(`${at}/statusline.conf.before-settings`)]).toEqual([true, 'show_cost=false\n', MINE])
  // In one step, and nothing is left behind.
  expect(files.said).toEqual([`write ${at}/statusline.conf.me-1.new`, `write ${at}/statusline.conf.before-settings`, `rename ${at}/statusline.conf`])
  expect(files.all.size).toBe(3)
  await press('show_stash')
  expect([valueIn(now()!, 'line2'), files.all.get(`${at}/statusline.conf.before-settings`)]).toEqual(['dir branch dirty stash', MINE])
  expect(/Saved\./.test(await wordsIn(ui))).toBe(true)
  // One step back, and that one again.
  await press('undo')
  expect(blockIn(now()!)).toBe('show_cost=false\n')
  await press('undo')
  expect(isSet(now()!, 'show_stash')).toBe(true)
  await press('back')
  expect([now(), /back\./.test(await wordsIn(ui)), (await words()).endsWith('|Undo')]).toEqual([MINE, true, true])
  await press('undo')
  expect([isSet(now()!, 'show_stash'), isSet(now()!, 'show_cost')]).toEqual([true, false])
  await ui.unmount()
})

test('the bars and the panel follow at once', async ($, on) => {
  const { ui, clock, press, now } = await tabbed($, on, '')
  const row = (await $.ui.mount(band('terminal'))) as never as Ui & { unmount: () => Promise<void> }
  const names = async (): Promise<string> => {
    await row.advance(1200)
    return (await said(row)).replace(/[^a-z0-9%]+/g, ' ')
  }
  expect(/^ctx .*5h .*wk /.test(await names())).toBe(true)
  await press('show_usage_7d')
  expect([/wk/.test(await names()), /5h/.test(await names())]).toEqual([false, true])
  await ui.select({ key: 'theme', value: 'dracula' })
  await clock.settle()
  const [bars] = (await row.findAll({ type: 'Client' })) as unknown as { props: { props: { look: unknown } } }[]
  expect([blockIn(now()!), bars!.props.props.look]).toEqual(['show_usage_7d=false\ncolour_theme=dracula\n', { theme: THEMES.dracula, gradient: 'true', hasShine: true, says: USUAL }])
  // With none left the row goes, and comes back.
  await press('show_usage_5h')
  await press('show_context_bar')
  expect((await row.findAll({ type: 'Client' })).length).toBe(0)
  await press('undo')
  expect(/^ctx /.test(await names())).toBe(true)
  // The other side has them all, as that is where you look for more.
  await press('tab-usage')
  expect(/Context\|.*5-hour limit\|.*Weekly limit\|/.test(await wordsIn(ui))).toBe(true)
  await row.unmount()
  await ui.unmount()
})

for (const [why, conf, fails, said] of [
  ['the copy is refused', MINE, /write .*before-settings$/, /Not saved: .*not allowed/],
  ['the file can\'t be read', MINE, /fs\.read/, /Not saved: .*not allowed/],
  ['nothing may be written', MINE, /fs\.write/, /Not saved: .*not allowed/],
  ['it may not be written', MINE, /fs\.rename|write .*statusline\.conf$/, /Not saved: .*not allowed/],
  ['it has signs that would get lost', `${MINE}# \ufffd\n`, undefined, /Not saved: .*get lost/],
] as const) {
  test(`where ${why}, the settings stay as they are, and it says so`, async ($, on) => {
    const { ui, files, press, now } = await tabbed($, on, conf, { ...(fails && { fails }) })
    await press('show_cost')
    expect([now(), said.test(await wordsIn(ui)), await ui.find({ key: 'undo' }), [...files.all.keys()].some(name => /\.new$/.test(name))]).toEqual([conf, true, undefined, false])
    await ui.unmount()
  })
}

test('a file that can\'t be replaced, as a link can\'t, is written over', async ($, on) => {
  const { ui, files, press, now, at } = await tabbed($, on, MINE, { fails: /fs\.rename/ })
  await press('show_cost')
  expect([isSet(now()!, 'show_cost'), now()!.startsWith(MINE), files.said.at(-1)]).toEqual([false, true, `remove ${at}/statusline.conf.me-1.new`])
  await ui.unmount()
})

test('without the status bar there are only the switches that change something', async ($, on) => {
  const { ui, files, press, words, now } = await tabbed($, on, null, { version: '' })
  expect([await words(), await ui.find({ key: 'look' })]).toEqual(["Usage|Agents|Settings|● Context|● 5-hour limit|● Weekly limit|● Claude's work|● Warm or cold|○ Emojis|● Agent list|● Cost|Fewer settings|● Run-out warning|● Shine on change|● What got done|● Agent list in my colours", undefined])
  await press('show_activity')
  expect([now()!.includes('show_activity=false\n'), files.said.some(one => one.endsWith('.before-settings'))]).toEqual([true, false])
  await ui.unmount()
})

test('a look is picked with one press, on this surface where it changes something', async ($, on) => {
  const { ui, clock, press, now } = await tabbed($, on, MINE)
  await ui.select({ key: 'look', value: 'simple' })
  await clock.settle()
  expect([lookOf(now()!), isSet(now()!, 'show_effort'), isSet(now()!, 'show_activity'), isSet(now()!, 'show_cost_rate')]).toEqual(['simple', true, false, true])
  await press('undo')
  expect(now()).toBe(MINE)
  await ui.unmount()
  for (const surface of ['desktop', 'vscode']) {
    const other = (await $.ui.mount(pane(surface))) as never as Panel
    expect([surface, await other.find({ key: 'look' }), (await other.find({ key: 'theme' })) === undefined, (await other.findAll({ type: 'Button' })).map(one => one.text)]).toEqual([surface, undefined, false, ['Usage', 'Agents', 'Settings', '● Context', '● 5-hour limit', '● Weekly limit', '● Cost', 'Fewer settings', '● Run-out warning', ...(surface === 'desktop' ? ['● Shine on change'] : []), '● Agent list in my colours', 'Undo']])
    await other.unmount()
  }
})

for (const [why, has, isThere] of [['where the bar is', ['statusline-command.sh'], true], ['unless the bar is only in the usual one', [], false]] as const) {
  test(`another folder of Claude Code's counts, ${why}`, async ($, on) => {
    const files: Files = { all: new Map([['/home/me/.claude/statusline-command.sh', ''], ['/home/me/.claude/statusline.conf', ''], ...has.map(name => [`/other/${name}`, ''] as const)]), said: [] }
    on('session.id', () => ({ value: 'me-1' }) as never)
    const clock = engine(on, { files, env: { CLAUDE_CONFIG_DIR: '/other' } })
    await $.session.start(start)
    await clock.settle()
    const ui = (await $.ui.mount(pane('terminal'))) as never as Panel
    await ui.press({ key: 'tab-settings' })
    await ui.press({ key: 'more' })
    await ui.press({ key: 'show_context_bar' })
    await clock.settle()
    expect([files.all.has('/other/statusline.conf'), files.all.get('/home/me/.claude/statusline.conf') === '']).toEqual([isThere, isThere])
    await ui.unmount()
  })
}

test('what is switched off goes from the words above before the status bar knows', async ($, on) => {
  const files = `show_effort=false\nshow_lines_changed=false\nshow_stash=false\nshow_tool_counts=false\nshow_duration=false\nshow_cost=false\n`
  const { ui, line, left } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { conf: files })
  await left()
  expect(await wordsAbove(ui)).toEqual(['◆ Opus', 'C:\\my\\project on ↱ main', '⠸ Bash git log 3s'])
  await line.unmount()
  await ui.unmount()
})

test('a bar that is switched off does not come back as words, and what comes back later is told', async ($, on) => {
  const { ui, line, left } = await below($, on, `${MODEL}  ${FIVE}  ${WEEK}\n${PLACE}`, { conf: 'show_usage_7d=false\n' })
  await left()
  expect((await wordsAbove(ui)).some(one => /wk/.test(one))).toBe(false)
  await line.unmount()
  await ui.unmount()
})

test('it says when a part shows later', async ($, on) => {
  const { ui, press } = await tabbed($, on, MINE)
  for (const [key, isLater] of [['show_stash', true], ['show_stash', false], ['show_usage_5h', false], ['show_usage_5h', false], ['show_directory', true]] as const) {
    await press(key)
    expect([key, /Saved\./.test(await wordsIn(ui)), /take a minute/.test(await wordsIn(ui))]).toEqual([key, true, isLater])
  }
  await ui.unmount()
})

test('what the chat has used stands on the right, in the panel, or nowhere', async ($, on) => {
  const files: Files = { all: new Map([['/home/me/.claude/statusline.conf', 'show_cost_rate=true\nshow_tokens=true\nwords_under=false\n'], ['/home/me/.claude/.statusline-version', '2.31.1\n']]), said: [] }
  const { ui, line, left } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { files })
  await left()
  const inPanel = async (): Promise<string> => {
    const one = (await $.ui.mount(pane('terminal'))) as never as Panel
    const words = await wordsIn(one)
    await one.unmount()
    return /This chat so far.*/.exec(words)?.[0] ?? ''
  }
  const press = async (key: string): Promise<string> => {
    const one = (await $.ui.mount(pane('terminal'))) as never as Panel
    await one.press({ key: 'tab-settings' })
    await left()
    if ((await one.find({ key })) === undefined) await one.press({ key: 'more' })
    await left()
    await one.press({ key })
    await left()
    await one.press({ key: 'tab-usage' })
    await one.unmount()
    return (await wordsAbove(ui)).find(row => row.includes('↱ main'))!.replace(/ {2,}/g, '|')
  }
  const where = 'C:\\my\\project on ↱ main|+99 -2|≡ stash:1'
  expect(await press('show_duration')).toBe(`${where}|263k in 555 out|$98.74|$1.20/hr`)
  expect(/Open for/.test(await inPanel())).toBe(false)
  expect(await press('show_tokens')).toBe(`${where}|$98.74|$1.20/hr`)
  expect(await press('show_chat_above')).toBe(where)
  expect(await inPanel()).toBe('This chat so far|$98.74|Cost per hour, breaks too|$1.20|At API prices. It is not your bill.')
  expect(await press('show_chat_above')).toBe(`${where}|$98.74|$1.20/hr`)
  expect(await press('show_cost')).toBe(`${where}|$1.20/hr`)
  await line.unmount()
  await ui.unmount()
})

test('a block that is not whole takes nothing of the person\'s with it', () => {
  const block = changed('', { show_cost: false })
  const half = `# mine\n${block.split('\n').slice(0, 2).join('\n')}\n\n# my notes\nif [ "$HOSTNAME" = work ]; then\n  show_branch=false\nfi\n`
  const odd = `# mine\n${block.replace('show_cost=false\n', 'show_cost=false\n# a note\n')}`
  const long = `# mine\n${block.replace('show_cost=false\n', 'line1="model effort \\\n  dir branch"\n')}`
  // Written into it by hand: cut in the middle, bash would stop there and the whole status bar with it.
  const byHand = ['bar_width=$([ "$COLUMNS" -gt 100 ] && echo 20 || echo 10)', 'x=(a b)', 'note="say \\"hi\\" now"', 'show_stash=false; git_timeout=3', 'show_stash=false # not here', 'x=`date`'].map(line => `# mine\n${block.replace('show_cost=false\n', `show_cost=false\n${line}\n`)}`)
  for (const conf of [half, odd, long, ...byHand]) {
    let is = conf
    for (const [key, to] of [['show_context_bar', false], ['show_usage_5h', false], ['show_context_bar', true]] as const) {
      is = changed(is, { [key]: to })
      expect([key, is.startsWith(conf), isSet(is, key)]).toEqual([key, true, to])
    }
    expect(withBlock(is, '')).toBe(conf)
  }
  // After a backslash the next line would belong to that one.
  for (const end of ['\\', '\\\n', '\\\r\n']) expect(/\\\r?\n\r?\n# >>>/.test(changed(`colour_theme=nord${end}`, { show_cost: false }))).toBe(true)
})

test('text that does nothing where it stands is not put where it does', () => {
  for (const conf of ['if a; then\n  line1="model $(touch x) dir"\nfi\n', ': \'\nline1="model `touch x`"\n\'\n', `line1=model'$(touch x)'\n`, 'line1="model \\\n  dir"\n', 'line1="model dir"\nline1+=" effort"\n', 'if a; then\n  line1="model dir"\nfi\n']) {
    let why = ''
    try {
      changed(conf, { show_cost_rate: true })
    } catch (error) {
      why = String(error)
    }
    expect([conf, /line1 in statusline\.conf is written in a way/.test(why)]).toEqual([conf, true])
    // What needs no place is still picked.
    expect(blockIn(changed(conf, { show_usage_5h: false }))).toBe('show_usage_5h=false\n')
  }
})

test('what bash may read otherwise is said in so many words', () => {
  const read = (conf: string): boolean => isSet(conf, 'show_cost')
  // Read as bash does.
  expect(['export show_cost=false', 'show_stash=false show_cost=false', 'use_icons=false; show_cost=false', '# x; show_cost=false', 'show_cost=true # show_cost=false', 'show_cost="false"'].map(read)).toEqual([false, false, false, true, true, false])
  for (const conf of ['export show_cost=false\n', 'show_stash=false show_cost=false\n', 'if a; then\n  show_cost=false\nfi\n', 'if a; then\nshow_cost=false\nfi\n', 'x() {\nshow_cost=false\n}\n']) {
    for (const to of [true, false]) expect([conf, blockIn(changed(changed(conf, { show_cost: !to }), { show_cost: to }))]).toEqual([conf, `show_cost=${to}\n`])
  }
  // The older name only counts with one of these two.
  expect([['yes', true], ['false', false], ['true', true]].map(([word, is]) => isSet(`show_usage_weekly=${word}\n`, 'show_usage_7d') === is)).toEqual([true, true, true])
  expect(blockIn(changed('show_usage_weekly=yes\n', { show_usage_7d: false }))).toBe('show_usage_7d=false\n')
  // Names that every object has.
  for (const name of ['constructor', 'toString']) expect([isSet(`layout=${name}\n`, 'show_cost'), themeOf(`colour_theme=${name}\n`)]).toEqual([true, 'default'])
  // It means every part only where it stands alone.
  const all = changed('line1=""\nline2="__ALL__"\n', { show_activity: false })
  expect(blockIn(changed(all, { show_activity: true }))).toBe('line1="activity"\n')
  expect(isSet('line1="__ALL__ activity"\n', 'show_cost')).toBe(false)
})

test('where it is not sure what counts, a part gets no place, and it says why', () => {
  const why = (conf: string, picks: Record<string, boolean>): string => {
    try {
      changed(conf, picks)
      return ''
    } catch (error) {
      return String(error)
    }
  }
  // The line comes from the layout here, which only counts sometimes.
  expect(/layout in statusline\.conf is written in a way/.test(why('if a; then\n  layout=stacked\nfi\n', { show_cost_rate: true }))).toBe(true)
  // There is no line for it at all.
  expect(/statusline\.conf is written in a way/.test(why('line1="__ALL__"\nline2="__ALL__"\nline3="__ALL__"\n', { show_activity: true }))).toBe(true)
  // Another file may say something else, so the pick is always written down.
  for (const other of ['. ~/other.conf', 'source ~/other.conf', '[ -f x ] && . x']) expect([other, blockIn(changed(`${other}\n`, { show_cost: true }))]).toEqual([other, 'show_cost=true\n'])
  // Not every dot is one.
  expect(blockIn(changed('# see . here\ncolour_theme=nord\n', { show_cost: true }))).toBe('')
})

test('the older name of the weekly bar goes from the block with the person\'s own line', () => {
  const block = changed('show_usage_weekly=true\n', { show_usage_7d: false })
  expect(blockIn(block)).toBe('show_usage_weekly=false\n')
  const without = changed(block.replace('show_usage_weekly=true\n', ''), { show_cost: false })
  expect([blockIn(without), isSet(without, 'show_usage_7d')]).toEqual(['show_usage_7d=false\nshow_cost=false\n', false])
  expect(isSet(changed(without, { show_usage_7d: true }), 'show_usage_7d')).toBe(true)
})

test('undo leaves alone what a person wrote below the block', async ($, on) => {
  const { ui, press, now } = await tabbed($, on, `${changed(MINE, { show_stash: true }, 'dracula')}colour_theme=matrix\n`)
  await press('show_cost')
  expect([themeOf(now()!), isSet(now()!, 'show_cost')]).toEqual(['matrix', false])
  await press('undo')
  expect([themeOf(now()!), isSet(now()!, 'show_cost'), isSet(now()!, 'show_stash')]).toEqual(['matrix', true, true])
  await ui.unmount()
})

test('undo leaves alone what another chat picked after it', async ($, on) => {
  const { ui, files, press, now, at } = await tabbed($, on, MINE)
  await press('show_cost')
  files.all.set(`${at}/statusline.conf`, changed(now()!, { show_dirty_count: false }))
  await press('undo')
  expect([isSet(now()!, 'show_cost'), isSet(now()!, 'show_dirty_count'), /Not saved: another chat/.test(await wordsIn(ui)), await ui.find({ key: 'undo' })]).toEqual([false, false, true, undefined])
  await ui.unmount()
})

test('two chats at the same moment both get what they picked, and the copy is the old one', async ($, on) => {
  const { ui, files, press, now, at } = await tabbed($, on, MINE)
  files.before = call => {
    if (!call.endsWith('.before-settings')) return
    files.before = undefined!
    files.all.set(`${at}/statusline.conf`, changed(MINE, { show_dirty_count: false }))
  }
  await press('show_cost')
  expect([isSet(now()!, 'show_cost'), isSet(now()!, 'show_dirty_count'), files.all.get(`${at}/statusline.conf.before-settings`)]).toEqual([false, false, MINE])
  await ui.unmount()
})

test('counts are only what stands at the end of a part', () => {
  const lines: [string, string | null][] = [
    ['[mcp__playwright__browser_click 2 · Bash 1 · mcp__other__browser_click 3]', ''],
    ['→ Read main.ts  [Bash 22 · Edit 9]  │  ⚒ research 12s', '→ Read main.ts  │  ⚒ research 12s'],
    ['⠸ Bash test[case 1]  │  [Bash 2]', '⠸ Bash test[case 1]'],
    ['⚒ [PR 82] review the diff 12s', '⚒ [PR 82] review the diff 12s'],
    ['⚒ look at [PR 82]', '⚒ look at [PR 82]'],
    [`${E}[36m→${E}[2m Read main.ts  [Bash 22]${E}[0m`, `${E}[36m→${E}[2m Read main.ts${E}[0m`],
    // Where room was short.
    ['[Bash 22 · Edit 9] …', ''],
    ['→ Read main.ts  [Bash 22] …', '→ Read main.ts …'],
    [`${E}[2m→ Read main.ts  [Bash 22]${E}[0m${E}[2m …${E}[0m`, null],
  ]
  for (const [line, rest] of lines) {
    const left = uncounted(line)
    expect([line, rest === null ? /\[Bash/.test(left) : left]).toEqual([line, rest ?? false])
  }
})

for (const [last, rest] of [['[Bash 22 · Edit 9]', []], ['→ Read main.ts  [Bash 22 · Edit 9]', ['→ Read main.ts']]] as const) {
  test(`counts that are switched off show nowhere, also before Claude does something: ${last}`, async ($, on) => {
    const { ui, line, left } = await below($, on, `${MODEL}  ${FIVE}\n${PLACE}\n${E}[2m${last}${E}[0m`, { conf: 'show_tool_counts=false\n' })
    await left()
    expect([await left(), (await wordsAbove(ui)).slice(2)]).toEqual(['', [...rest]])
    await line.unmount()
    await ui.unmount()
  })
}

test('there is a switch for the limits that the account has, and for no others', async ($, on) => {
  on('turn.complete', () => ({ text: '' }) as never)
  const { ui, clock, press, words, now } = await tabbed($, on, 'show_usage_7d=false\n', { hasLimits: () => false })
  const bars = async (): Promise<string> => (await words()).replace(/^Usage\|Agents\|Settings\||\|● Folder\|.*/g, '')
  const inAnHour = new Date(Date.now() + HOUR).toISOString()
  // Before Claude's first answer nobody knows.
  expect(await bars()).toBe('● Context|● 5-hour limit|○ Weekly limit')
  await measure($, [], ['context'])
  await state($, 'busy')
  await measure($, [], ['context'])
  // Nor after Esc.
  await $.turn.complete({ turnId: 't', reason: 'aborted', text: '' } as never)
  await clock.settle()
  expect(await bars()).toBe('● Context|● 5-hour limit|○ Weekly limit')
  for (const [has, are] of [
    [['seven_day'], '● Context|○ Weekly limit'],
    // The answer named one only, but the other one is still known.
    [['five_hour'], '● Context|● 5-hour limit|○ Weekly limit'],
    // As with an API key.
    [[], '● Context'],
    [['five_hour'], '● Context|● 5-hour limit'],
    [['five_hour', 'seven_day', 'spend_limit'], '● Context|● 5-hour limit|○ Weekly limit'],
  ] as const) {
    await state($, 'busy')
    await measure($, has.map(kind => ({ kind, percentUsed: 12, resetsAt: inAnHour })))
    if (has.length === 0) await answered($)
    await clock.settle()
    expect([has, await bars()]).toEqual([has, are])
  }
  // Another look or an undo doesn't trip over one that isn't there.
  await measure($, [])
  await answered($)
  await clock.settle()
  await ui.select({ key: 'look', value: 'full' })
  await clock.settle()
  expect([lookOf(now()!), await bars()]).toEqual(['full', '● Context'])
  await press('undo')
  expect(now()).toBe('show_usage_7d=false\n')
  await ui.unmount()
})

test('an account without limits has no switch for one model\'s either', async ($, on) => {
  on('turn.complete', () => ({ text: '' }) as never)
  const { ui, clock, words } = await tabbed($, on, 'usage_scoped=false\n', { hasLimits: () => false })
  expect(/Model weekly/.test(await words())).toBe(true)
  await state($, 'busy')
  await answered($)
  await clock.settle()
  expect(/weekly/i.test(await words())).toBe(false)
  await ui.unmount()
})

test('the switch of one model\'s limit stays where it is when it is switched on again', async ($, on) => {
  const { ui, clock, press, words, files, at } = await tabbed($, on, 'usage_scoped=false\n', { usage: usageFile(Date.now(), [weekly(11, 'Fable', Date.now() + 90 * HOUR)]) })
  await state($, 'busy')
  await measure($, [{ kind: 'seven_day', percentUsed: 12, resetsAt: new Date(Date.now() + HOUR).toISOString() }])
  await clock.settle()
  expect(/○ Model weekly/.test(await words())).toBe(true)
  await press('usage_scoped')
  expect([/● Fable weekly/.test(await words()), files.all.has(`${at}/.statusline-usage-cache`)]).toEqual([true, true])
  await ui.unmount()
})

test('the simple look is one row, at once, and leaves nothing for the status bar below', async ($, on) => {
  const files: Files = { all: new Map([['/home/me/.claude/statusline.conf', 'show_cost_rate=true\nshow_tokens=true\nwords_under=false\n'], ['/home/me/.claude/.statusline-version', '2.31.1\n']]), said: [] }
  const { ui, line, left, draw } = await below($, on, ALL_SAID.replace(`${CTX}  `, ''), { files })
  await left()
  expect((await wordsAbove(ui)).length).toBe(3)
  const one = (await $.ui.mount(pane('terminal'))) as never as Panel & { select: (q: object) => Promise<void> }
  await one.press({ key: 'tab-settings' })
  await left()
  await one.select({ key: 'look', value: 'simple' })
  expect([await left(), await wordsAbove(ui)]).toEqual(['', ['◆ Opus|eff:xhigh']])
  // The panel still tells what the chat has used.
  await one.press({ key: 'tab-usage' })
  await left()
  expect(/\$98\.74\|Open for\|82h25m/.test(await wordsIn(one))).toBe(true)
  await one.unmount()
  await line.unmount()
  // What the status bar then writes, and news on top of it.
  const next = await draw(`${MODEL}  ${EFFORT}  ${FIVE}  ${TIME}  ${COST}`)
  expect([await left(), await wordsAbove(ui)]).toEqual(['', ['◆ Opus|eff:xhigh']])
  await next.unmount()
  const news = await draw(`${MODEL}  ${EFFORT}  ${FIVE}  ● Claude: major outage`)
  expect([await left(), await wordsAbove(ui)]).toEqual(['', ['◆ Opus|eff:xhigh', '● Claude: major outage']])
  await news.unmount()
  await ui.unmount()
})

// ---- Under the message box ----

test('under the message box a bar is read from the status bar\'s own text', () => {
  const spots = spotsIn(rowsIn(`${MODEL}  ${CTX}  ${FIVE}  ${WEEK}\n${PLACE}  ${OPUS}`))
  expect(spots.map(({ kind, width, used, marker, isOver, isHigh }) => [kind, width, used, marker, isOver, isHigh])).toEqual([
    // Its own warning, a calm one, one that is too fast, and one model's.
    ['context', 4, 82, 2, true, true],
    ['five_hour', 2, 42, null, false, false],
    ['seven_day', 2, 71, 1, true, false],
    ['model_week', 2, 81, null, false, false],
  ])
  // Past its line without a word about it, and nearly used up.
  const wide = (used: number): string => `5hr (2h1m) ${'█'.repeat(3)}│${'░'.repeat(6)} ${used}%`
  expect(spotsIn(rowsIn(`${wide(39)}\n${wide(40)}`.replace('\n5hr', '  wk'))).map(({ isOver, isHigh }) => [isOver, isHigh])).toEqual([[false, false], [true, false]])
  expect(spotsIn(rowsIn(wide(93)))[0]!.isHigh).toBe(true)
  // Twice the same one: only the first moves.
  expect(spotsIn(rowsIn(`${FIVE}  ${FIVE}\n${FIVE}`)).length).toBe(1)
  // Somebody else's status line, and names that look a bit like a bar.
  for (const other of ['Opus  ████░░ 40%  $1.20', 'CPU  ██░ 20%', '5h  ██░ 42%  7d  █░░ 20%', '███░ 50%', 'ctx ███░░ 40%  $1.20', 'session 5h ██░ 42% | week █░░ 12%', '█ 40% done  main', 'wk 12%  5hr (2h)', '  indented  text  ', '']) expect([other, spotsIn(rowsIn(other)).length]).toEqual([other, 0])
})

test('under the message box every word stays the status bar\'s, and only the cells are drawn', () => {
  for (const text of [ALL_SAID, `${MODEL}  ${CTX}  ${FIVE}  ${WEEK}\n\n${PLACE}  ${OPUS}`, `${FIVE}`, `  ${FIVE}  `, `Opus  ██░ 20%\n${WEEK}`]) {
    const [was, is] = [text.split('\n').map(line => styled(line)), atRest(text)]
    expect(is.map(plain).map(row => row.replace(BLOCKS, '#'))).toEqual(was.map(plain).map(row => row.replace(BLOCKS, '#')))
    // What is no cell of a bar keeps its colour and its link too, letter by letter.
    const others = (rows: Styled[][]): string => JSON.stringify(rows.map(row => row.flatMap(({ text: letters, color, dim, bold, href }) => [...letters].flatMap(letter => (/[█░│▏▎▍▌▋▊▉]/.test(letter) ? [] : [[letter, color, dim, bold, href]])))))
    expect(others(is)).toBe(others(was))
  }
  expect(plain(atRest(`${MODEL}  ${CTX}  ${FIVE}  ${WEEK}`)[0]!)).toBe('◆ Opus  ▲ ██│▎ 82% of 400k  5hr (2h1m) ▉░ 42%  wk (▲3d2h) █│ 71%~')
  // The line and the empty cells are the status bar's own, the fill is the theme's.
  const cells = atRest(`${CTX}`)[0]!.filter(run => /^[█░│▏▎▍▌▋▊▉]+$/.test(run.text))
  expect(cells.map(({ text, color, dim }) => [text, color !== undefined, dim === true])).toEqual([['█', true, false], ['█', true, false], ['│', true, false], ['▎', true, false]])
  expect([cells[2]!.color, atRest(`${FIVE}`)[0]!.find(run => run.text === '░')?.dim]).toEqual(['magenta', true])
  // Without colours there, none here.
  expect(atRest('5hr (2h1m) ███│░░░░░░ 42%')[0]!.every(({ color }) => color === undefined)).toBe(true)
})

test('under the message box a bar fills by eighths of a cell and never changes its width', () => {
  const spot = spotsIn(rowsIn(`5hr (2h1m) ${E}[32m███${E}[35m│${E}[2m░░░░░░${E}[0m 42%`))[0]!
  const seen = new Set<string>()
  for (let shown = 0; shown <= 100; shown += 0.7) {
    const bars = [{ kind: spot.kind, reading: toldBy(spot), shown, beat: 1, shine: (shown % 10) / 10 }]
    const drawn = plain(cellsOf(spot, viewOf(bars[0]!, spot.width, false, { bars, columns: 0, t: T + shown * 91, isStill: false, look: DEFAULT_LOOK }), '#ff00af', false))
    expect([shown, cellsIn(drawn), drawn[3]]).toEqual([shown, 10, '│'])
    for (const cell of drawn) seen.add(cell)
  }
  expect([...seen].sort().join('')).toBe([...'│█░▏▎▍▌▋▊▉'].sort().join(''))
})

test('under the message box the status bar keeps its place and its words, and its bars fill up and come to rest', async ($, on) => {
  const { ui, line, tick, stepsIn, word, passed } = await under($, on, SAID_UNDER)
  // Nothing above, so the status bar has all its room, and what is drawn is drawn here.
  expect([(await ui.findAll({ type: 'Client' })).length, word.now, passed]).toEqual([0, undefined, []])
  expect(await rowsUnder(line)).toEqual(['◆ Opus  ▲ ░░│░ 82% of 400k  5hr (2h1m) ░░ 42%  wk (▲3d2h) ░│ 71%~', RESTS[1]!])
  const seen = new Set<string>()
  for (let i = 0; i < 25; i += 1) {
    await tick()
    seen.add((await rowsUnder(line))[0]!)
  }
  expect([seen.size > 4, await rowsUnder(line)]).toEqual([true, RESTS])
  // A warning breathes on for a moment, and then nothing asks for a drawing any more.
  await tick(60)
  expect([await stepsIn(40), await rowsUnder(line)]).toEqual([0, RESTS])
  await line.unmount()
  await ui.unmount()
})

test('under the message box a bar moves when its number does, and stops when nobody draws it', async ($, on) => {
  // Ten cells, as the status bar has them.
  const five = `5hr (2h1m) ${E}[32m████${E}[2m░░░░░░${E}[32m${E}[0m ${E}[32m42%${E}[0m`
  const { ui, line, draw, tick, stepsIn } = await under($, on, `${MODEL}  ${five}`)
  await tick(40)
  expect(await stepsIn(20)).toBe(0)
  await line.unmount()
  // That Claude works is no reason by itself.
  const calm = await draw(undefined, { isWorking: true })
  expect(await stepsIn(20)).toBe(0)
  await calm.unmount()
  const busy = await draw(`${MODEL}  ${five.replace('42%', '43%')}`, { isWorking: true })
  const looks = new Set<string>()
  for (let i = 0; i < 10; i += 1) {
    await tick()
    looks.add(JSON.stringify(await busy.drawn()))
  }
  // The shine runs along the fill: other colours, the same words.
  expect([looks.size > 8, await rowsUnder(busy), (await stepsIn(2)) >= 1]).toEqual([true, ['◆ Opus  5hr (2h1m) ████▎░░░░░ 43%'], true])
  // A dialog covers it, or the status bar is switched off: it stops by itself.
  await busy.unmount()
  await tick(30)
  expect(await stepsIn(20)).toBe(0)
  const again = await draw(`${MODEL}  ${five}`, { isWorking: true })
  expect((await stepsIn(10)) >= 9).toBe(true)
  // The number moved on: the fill goes there, and the words are right at once.
  await again.unmount()
  const more = await draw(`${MODEL}  ${five.replace('42%', '93%')}`)
  expect((await rowsUnder(more))[0]).toBe('◆ Opus  5hr (2h1m) ████▎░░░░░ 93%')
  await tick(40)
  expect((await rowsUnder(more))[0]).toBe('◆ Opus  5hr (2h1m) █████████▎ 93%')
  await more.unmount()
  await ui.unmount()
})

for (const [why, more, args] of [
  ['nobody looks at the window', { focus: () => 'blurred' }, undefined],
  ['somebody asked for still bars', {}, 'still'],
  ['the layout is the classic one', { isFullscreen: false }, undefined],
] as const) {
  test(`under the message box nothing moves where ${why}`, async ($, on) => {
    const { ui, line, draw, tick, stepsIn } = await under($, on, SAID_UNDER, more)
    if (args !== undefined) await $.command.run({ command: 'bars', args } as never)
    await tick()
    // The fill stands where the number is, at once.
    expect([await rowsUnder(line), await stepsIn(20)]).toEqual([RESTS, 0])
    await line.unmount()
    const busy = await draw(undefined, { isWorking: true })
    expect([await rowsUnder(busy), await stepsIn(20)]).toEqual([RESTS, 0])
    await busy.unmount()
    await ui.unmount()
  })
}

for (const [why, text, more, props] of [
  ['there is no status bar yet', null, {}, {}],
  ['the status line is somebody else\'s', 'Opus  ████░░ 40%  $1.20\nmain', {}, {}],
  ['it has more rows than fit', SAID_UNDER, {}, { maxRows: 1 }],
  ['the status bar has no bar switched on', `${MODEL}\n${PLACE}`, {}, {}],
] as const) {
  test(`under the message box the status bar's own text stands where ${why}`, async ($, on) => {
    const { ui, line, stepsIn, passed, word } = await under($, on, text, { ...more, props })
    expect([await rowsUnder(line), passed, await stepsIn(20), word.now, (await ui.findAll({ type: 'Client' })).length]).toEqual([[], [text], 0, undefined, 0])
    await line.unmount()
    await ui.unmount()
  })
}

test('under the message box /bars off gives the status bar back as it is, and /bars on moves it again', async ($, on) => {
  const { ui, line, tick, stepsIn, passed } = await under($, on, SAID_UNDER, { props: { isWorking: true } })
  await tick(5)
  await $.command.run({ command: 'bars', args: 'off' } as never)
  await tick()
  expect([await rowsUnder(line), passed.at(-1), await stepsIn(20)]).toEqual([[], SAID_UNDER, 0])
  await $.command.run({ command: 'bars', args: 'on' } as never)
  await tick()
  expect([(await rowsUnder(line)).length, (await stepsIn(10)) >= 9]).toEqual([2, true])
  await line.unmount()
  await ui.unmount()
})

test('without the status bar installed there is nothing under the message box to move, so the bars stay above', async ($, on) => {
  const { ui, line, passed } = await under($, on, SAID_UNDER, { version: '' })
  expect([(await ui.findAll({ type: 'Client' })).length > 0, await rowsUnder(line), passed.length > 0]).toEqual([true, [], true])
  const said = (await $.command.run({ command: 'bars', args: 'under' } as never)) as { text?: string }
  expect(/not installed/.test(said.text ?? '')).toBe(true)
  // The two other places are above the message box, where the bars are anyway.
  for (const word of ['above', 'split']) expect([word, ((await $.command.run({ command: 'bars', args: word } as never)) as { text?: string }).text]).toEqual([word, 'The status bar is not installed here, so the bars are always above the message box.'])
  await line.unmount()
  await ui.unmount()
})

test('/bars under and /bars above move the bars, in the status bar\'s settings', async ($, on) => {
  const { ui, line, tick, now, files, word, clock } = await under($, on, `${MODEL}  ${FIVE}  ${WEEK}`, { conf: '# mine\nshow_cost=false\n' })
  await tick(3)
  expect([(await ui.findAll({ type: 'Client' })).length > 0, await rowsUnder(line), word.now]).toEqual([true, [], 'me-1 usage_5h usage_7d usage_promo'])
  const down = (await $.command.run({ command: 'bars', args: 'under' } as never)) as { text?: string }
  await clock.settle()
  await tick(3)
  expect([/under the message box/.test(down.text ?? ''), blockIn(now()!), now()!.startsWith('# mine\nshow_cost=false\n'), files.all.get('/home/me/.claude/statusline.conf.before-settings')]).toEqual([true, 'bars_under=true\n', true, '# mine\nshow_cost=false\n'])
  expect([(await ui.findAll({ type: 'Client' })).length, (await rowsUnder(line)).length, word.now]).toEqual([0, 1, undefined])
  const up = (await $.command.run({ command: 'bars', args: 'above' } as never)) as { text?: string }
  await clock.settle()
  await tick(3)
  // All of it above is not the usual place, so that is written down.
  expect([/above the message box/.test(up.text ?? ''), now(), (await ui.findAll({ type: 'Client' })).length > 0, await rowsUnder(line)]).toEqual([true, '# mine\nshow_cost=false\n# >>> Picked in the settings tab of the moving bars. It wins over the lines above.\nwords_under=false\n# <<< Without these lines everything is as it was.\n', true, []])
  // And one of each, which is the usual place: the bars above, the status bar's other words in its own row. Nothing is left to say then.
  const both = (await $.command.run({ command: 'bars', args: 'split' } as never)) as { text?: string }
  await clock.settle()
  await tick(3)
  expect([/the folder and the numbers under it/.test(both.text ?? ''), now(), (await ui.findAll({ type: 'Client' })).length > 0]).toEqual([true, '# mine\nshow_cost=false\n', true])
  // Each says where the bars are now. Split is where people start, so the two others name the way back to it.
  expect([down.text, up.text, both.text]).toEqual([
    'The bars now move in the legacy status bar, under the message box. /bars split or /bars above brings the new mod back.',
    'The new mod now shows everything above the message box: the bars, the folder and the numbers. /bars split puts the folder and the numbers back under it.',
    'The bars are above the message box, the folder and the numbers under it. /bars above puts them all above.',
  ])
  await $.command.run({ command: 'bars', args: 'above' } as never)
  await clock.settle()
  await tick(3)
  expect([blockIn(now()!), await rowsUnder(line)]).toEqual(['words_under=false\n', []])
  await line.unmount()
  await ui.unmount()
})

test('the demo plays under the message box too, with its own numbers in the status bar\'s bars', async ($, on) => {
  const { ui, line, tick, stepsIn, clock } = await under($, on, SAID_UNDER)
  await tick(80)
  await $.command.run({ command: 'bars', args: 'demo' } as never)
  await tick(30)
  const [first] = await rowsUnder(line)
  // 84k of 200k, 34% and 32%: the words around them are still the status bar's.
  expect([/ 42% of 400k {2}5hr \(2h1m\) \S\S 34% {2}wk \(▲3d2h\) \S\S 32%~$/.test(first!), (await stepsIn(5)) >= 4]).toEqual([true, true])
  await clock.advance(DEMO_MS)
  await clock.settle()
  await tick(80)
  expect([await rowsUnder(line), await stepsIn(20)]).toEqual([RESTS, 0])
  await line.unmount()
  await ui.unmount()
})

test('a mod that is switched off stops moving the bars under the message box', async ($, on) => {
  on('session.end', () => ({ sessionId: 'me-1' }) as never)
  const { ui, line, stepsIn } = await under($, on, SAID_UNDER, { props: { isWorking: true } })
  expect((await stepsIn(10)) >= 9).toBe(true)
  await $.session.end({ reason: 'unload', sessionId: 'me-1' } as never)
  expect(await stepsIn(10)).toBe(0)
  await line.unmount()
  await ui.unmount()
})

test('the settings tab says where the bars are, and a look leaves them there', async ($, on) => {
  const { ui, clock, words, now } = await tabbed($, on, '')
  const row = (await $.ui.mount(band('terminal'))) as never as Ui & Mounted
  const where = async (): Promise<unknown> => ((await ui.find({ key: 'where' })) as unknown as { props: { value: string } } | null)?.props.value
  expect([await where(), /Also next to the folder/.test(await words()), (await row.findAll({ type: 'Client' })).length > 0]).toEqual(['split', true, true])
  await ui.select({ key: 'where', value: 'under' })
  await clock.settle()
  // The switch for the words above has nothing to switch then, and the chat's numbers are in the status bar there.
  expect([await where(), blockIn(now()!), /Also next to the folder/.test(await words()), /Also in the status bar/.test(await words()), /No cards or clicks.*The words around them/.test(await wordsIn(ui)), (await row.findAll({ type: 'Client' })).length]).toEqual(['under', 'bars_under=true\n', false, true, true, 0])
  for (const look of ['simple', 'full'] as const) {
    await ui.select({ key: 'look', value: look })
    await clock.settle()
    expect([lookOf(now()!), isSet(now()!, 'bars_under')]).toEqual([look, true])
  }
  await ui.select({ key: 'where', value: 'split' })
  await clock.settle()
  expect([await where(), isSet(now()!, 'bars_under'), isSet(now()!, 'words_under'), (await row.findAll({ type: 'Client' })).length > 0]).toEqual(['split', false, true, true])
  await ui.select({ key: 'where', value: 'under' })
  await clock.settle()
  expect([await where(), isSet(now()!, 'bars_under')]).toEqual(['under', true])
  await ui.select({ key: 'where', value: 'above' })
  await clock.settle()
  expect([await where(), isSet(now()!, 'bars_under'), isSet(now()!, 'words_under'), lookOf(now()!), (await row.findAll({ type: 'Client' })).length > 0]).toEqual(['above', false, false, 'full', true])
  await row.unmount()
  await ui.unmount()
  // Only a terminal has a status bar under the message box.
  for (const surface of ['desktop', 'vscode']) {
    const other = (await $.ui.mount(pane(surface))) as never as Panel
    expect([surface, await other.find({ key: 'where' })]).toEqual([surface, undefined])
    await other.unmount()
  }
})

test('under the message box what the chat has used is left to the panel where somebody picked that', async ($, on) => {
  const rest = (text: string, isGone?: (part: string) => boolean): string => JSON.stringify(atRest(text, false, isGone).map(row => row.flatMap(({ text: letters, color, dim, bold, href }) => [...letters].map(letter => [letter, color, dim, bold, href]))))
  // Each goes with the blanks before it, and all else stays as it was, colours too.
  for (const [all, left] of [
    [ALL_SAID, `${MODEL}  ${EFFORT}  ${CTX}  ${FIVE}  ${WEEK}\n${PLACE}  ${LINES}  ${STASH}\n${DOING}`],
    [`${TIME}  ${FIVE}  ${COST}`, FIVE],
    [`  ${TOKENS}  ${FIVE}`, `  ${FIVE}`],
    [`${MODEL}   ${RATE}   ${FIVE}`, `${MODEL}   ${FIVE}`],
    // A row with nothing else goes whole, and an empty one of the status bar's stays.
    [`${TIME}  ${COST}\n${FIVE}\n\n${PLACE}`, `${FIVE}\n\n${PLACE}`],
    [`${COST}  ${RATE}`, ''],
    [SAID_UNDER, SAID_UNDER],
  ] as const) expect([all, rest(all, isOfChat)]).toEqual([all, left === '' ? '[]' : rest(left)])
  // Nobody picked it: every word stands.
  expect(rest(ALL_SAID, undefined)).toBe(rest(ALL_SAID))
  // The simple look is the bars and the model alone, above the message box and under it.
  expect(picksOf('simple').show_chat_above).toBe(false)

  const { ui, line, tick } = await under($, on, `${MODEL}  ${CTX}  ${FIVE}  ${WEEK}  ${TIME}  ${COST}\n${PLACE}`, { conf: 'bars_under=true\nshow_chat_above=false\n' })
  await tick(90)
  expect(await rowsUnder(line)).toEqual(RESTS)
  await line.unmount()
  await ui.unmount()
})

test('under the message box what the chat has used stands in the status bar unless somebody switched that off', async ($, on) => {
  const { ui, line, tick } = await under($, on, `${MODEL}  ${CTX}  ${FIVE}  ${WEEK}  ${TIME}  ${COST}\n${PLACE}`)
  await tick(90)
  expect(await rowsUnder(line)).toEqual([`${RESTS[0]}  82h25m  $98.74`, RESTS[1]!])
  await line.unmount()
  await ui.unmount()
})

// ---- The agent list ----

test('a row of the agent list says which model, how long, how full and what it cost, with one sign at most', () => {
  expect(agentText(worker())).toBe('Count files slowly  Haiku  25s  75k ctx  $0.03')
  // Claude Code draws the bullet of one that runs. Only an end has a sign here, and no time: nobody knows when it ended.
  expect([agentText(worker({ status: 'completed' })), agentText(worker({ status: 'failed' })), agentText(worker({ status: 'killed' }))]).toEqual(['✓ Count files slowly  Haiku  75k ctx  $0.03', '✗ Count files slowly  Haiku  75k ctx  $0.03', '✗ Count files slowly  Haiku  75k ctx  $0.03'])
  for (const status of ['pending', 'waiting', 'idle']) expect(agentText(worker({ status }))).toBe('Count files slowly  Haiku  25s  75k ctx  $0.03')
  // What is not known is not told, and no speed is made up from the context.
  expect(agentText(worker({ tokenCount: 0, startTime: T, cost: { usd: 0 }, model: 'some-other-model' }))).toBe('Count files slowly')
  expect(agentText({ status: 'running' })).toBe('task')
  expect(/tok/.test(agentText(worker()))).toBe(false)
  // The cost goes with the status bar's own switch for it.
  expect(agentText(worker(), 100, 18, { ...DRESS, hasCost: false })).toBe('Count files slowly  Haiku  25s  75k ctx')
  // Its latest words about itself, on one line, without signs that draw nothing.
  expect(agentText(worker({ label: 'Reading\x1b[31m the docs\nand more' }))).toBe('Reading [31m the docs  Haiku  25s  75k ctx  $0.03')
  expect([familyOf('claude-fable-5-2'), familyOf('us.anthropic.claude-opus-5-6[1m]'), familyOf('gpt'), familyOf(undefined)]).toEqual(['Fable', 'Opus', '', ''])
})

test('the rows of the agent list line up, and a narrow one drops the cost, the model, the context and the time, and cuts the name last', () => {
  const [one, two] = [worker(), worker({ label: 'Read the changelog top', tokenCount: 90_000, cost: { usd: 1.239 }, status: 'failed' })]
  const wide = namesWide([one, two])
  expect([one, two].map(agent => agentText(agent, 100, wide))).toEqual(['Count files slowly        Haiku  25s  75k ctx  $0.03', '✗ Read the changelog top  Haiku  90k ctx  $1.24'])
  // A long name is cut, so the numbers stay.
  expect(namesWide([worker({ label: 'x'.repeat(70) })])).toBe(44)
  const seen: string[] = []
  for (let columns = 60; columns > 0; columns -= 1) {
    const row = agentText(one, columns)
    expect(cellsIn(row) <= columns).toBe(true)
    if (seen.at(-1) !== row) seen.push(row)
  }
  expect(seen.slice(0, 5)).toEqual(['Count files slowly  Haiku  25s  75k ctx  $0.03', 'Count files slowly  Haiku  25s  75k ctx', 'Count files slowly  25s  75k ctx', 'Count files slowly  25s', 'Count files slowly'])
  expect(seen.at(-1)).toBe('…')
})

test('a full context of an agent is told in the colour of a full bar, and a plain terminal gets no colour', () => {
  const hue = (tokens: number, dress = DRESS) => agentRow(worker({ tokenCount: tokens }), 18, 100, dress, T).find(({ text }) => text.endsWith(' ctx'))
  expect([hue(75_000), hue(120_000), hue(170_000)]).toEqual([{ text: '75k ctx', dim: true }, { text: '120k ctx', color: DEFAULT_LOOK.theme.med }, { text: '170k ctx', color: DEFAULT_LOOK.theme.high }])
  expect(agentRow(worker({ tokenCount: 170_000, status: 'failed' }), 20, 100, { ...DRESS, isPlain: true }, T).every(({ color }) => color === undefined)).toBe(true)
  expect(agentRow(worker({ status: 'failed' }), 20, 100, DRESS, T)[0]).toEqual({ text: '✗ ', color: DEFAULT_LOOK.theme.high })
})

test('an agent with a row in the list under the message box is only counted above it', () => {
  const helper = (about: string, at: number, isListed: boolean): Helper => ({ about, at: T + at * S, isListed })
  const call = started(begun(IDLE, T), { id: 'a', tool: 'Agent', input: { description: 'Look for bugs' } }, T)
  expect([true, false].map(isListed => row(call, 9, 120, { helpers: [helper('Look for bugs', 0, isListed)], isStill: true }))).toEqual(['⠋ Waiting for the agent 9s', '⚒ Look for bugs 9s'])
  const read = started(begun(IDLE, T), { id: 'r', tool: 'WebFetch', input: { url: 'https://x.y' } }, T + S)
  expect(row(read, 9, 120, { helpers: [helper('x', 0, true), helper('y', 0, false)] }).slice(2)).toBe('WebFetch x.y 8s|│|⚒ 2 agents|▄|1 step')
  // The turn is over, and they run on.
  expect(row(stopped(read, T + 2 * S), 90, 120, { helpers: [helper('x', 0, true)] })).toBe('✓ Done in 2s|│|⚒ 1 agent')
  // Until they are over too.
  expect(row(stopped(read, T + 2 * S), 90, 120, { helpers: [{ ...helper('x', 0, true), status: 'completed' }] })).toBe('✓ Done in 2s')
})

test('the rows of the agent list are drawn in the look of the bars, lined up, over another mod\'s words for them', async ($, on) => {
  const { rowOf } = await agentList($, on)
  expect([await rowOf(0), await rowOf(1), await rowOf(0, { body: 'another mod' }), await rowOf(0, { columns: 30 }), await rowOf(2)]).toEqual([
    'Count files slowly      Haiku  25s  75k ctx  $0.03',
    'Read the changelog top  Haiku  25s  170k ctx  $0.03 (red)',
    'Count files slowly      Haiku  25s  75k ctx  $0.03',
    'Count files slowly      25s',
    '✓ A long name of one that ended a while ago  Haiku  75k ctx  $0.03',
  ])
})

test('the row of an agent that another agent started is two columns a level narrower, and its numbers stand under the others', async ($, on) => {
  // Claude Code draws the connector, two columns for each level. The agent that started one may be over, as the third is.
  const { rowOf } = await agentList($, on, {}, [listed('b1', { parentId: 'a3' }), listed('b2', { parentId: 'b1' })])
  const rows = [await rowOf(0), await rowOf(3), await rowOf(4)]
  expect(rows).toEqual(['Count files slowly      Haiku  25s  75k ctx  $0.03', 'Count files slowly    Haiku  25s  75k ctx  $0.03', 'Count files slowly  Haiku  25s  75k ctx  $0.03'])
  expect(rows.map((row, level) => 2 * level + row.indexOf('Haiku'))).toEqual([24, 24, 24])
  // As wide as its room and no wider: 27 columns hold the name and the time of a top row, and no more of one further in.
  expect([await rowOf(0, { columns: 27 }), await rowOf(3, { columns: 27 }), await rowOf(4, { columns: 27 })]).toEqual(['Count files slowly      25s', 'Count files slowly    25s', 'Count files slowly  25s'])
  const [top, child, grandchild] = [worker(), worker({ level: 1 }), worker({ level: 2 })]
  for (let columns = 60; columns > 0; columns -= 1) for (const [level, agent] of [top, child, grandchild].entries()) expect([columns, level, cellsIn(agentText(agent, columns, 22)) <= Math.max(1, columns - 2 * level)]).toEqual([columns, level, true])
  // The level is the way up through the agents that are known, however the list is sorted, and a list that goes round in a circle hangs nothing.
  const known = [{ id: 'c', parentId: 'b' }, { id: 'a' }, { id: 'b', parentId: 'a' }, { id: 'x', parentId: 'y' }, { id: 'y', parentId: 'x' }]
  expect([levelOf(undefined, parentsIn(known)), levelOf('a', parentsIn(known)), levelOf('b', parentsIn(known)), levelOf('c', parentsIn(known)), levelOf('gone', parentsIn(known)), levelOf('a', parentsIn([])), levelOf('x', parentsIn(known)) <= known.length]).toEqual([0, 1, 2, 3, 0, 0, true])
  // The longest name counts from where its row starts.
  expect([namesWide([top, worker({ level: 2 })]), namesWide([worker({ label: 'x'.repeat(70), level: 3 })])]).toEqual([22, 44])
})

test('the rows of the agent list are Claude Code\'s own with the bars off, or with the rows switched off', async ($, on) => {
  const off = await agentList($, on, { kept: { mode: 'off' } })
  expect([await off.rowOf(0), await off.rowOf(0, { body: 'another mod' })]).toEqual(["Claude Code's own", 'another mod'])
})

test('the switch for the agent rows keeps Claude Code\'s own rows, and is no part of a look', async ($, on) => {
  const { rowOf } = await agentList($, on, { conf: 'subagent_rows=false\n' })
  expect(await rowOf(0)).toBe("Claude Code's own")
  const off = changed('', { subagent_rows: false })
  expect([blockIn(off), isSet(off, 'subagent_rows'), blockIn(changed(off, { subagent_rows: true }))]).toEqual(['subagent_rows=false\n', false, ''])
  for (const look of ['simple', 'full'] as const) {
    expect('subagent_rows' in picksOf(look)).toBe(false)
    expect([lookOf(changed(off, picksOf(look))), isSet(changed(off, picksOf(look)), 'subagent_rows')]).toEqual([look, false])
  }
})

test('the first page has what most people change, and a button for the rest', async ($, on) => {
  const { ui, clock, press, words } = await tabbed($, on, '', { isMore: false })
  const selects = async (): Promise<string[]> => ((await ui.findAll({ type: 'Select' })) as unknown as { props: { label: string } }[]).map(({ props }) => props.label)
  expect([await words(), await selects()]).toEqual(["Usage|Agents|Settings|● Context|● 5-hour limit|● Weekly limit|● Folder|● Git branch|● Claude's work|● Warm or cold|○ Emojis|● Agent list|● Time|● Cost|○ Claude status|More settings", ['Look', 'Theme', 'Where', 'Limit times', 'Bar colours', 'Keep warm']])
  await press('more')
  expect([/Fewer settings\|● Run-out warning/.test(await words()), (await selects()).slice(6)]).toEqual([true, ['Folder', 'Icons']])
  // What a name can't say stands below it.
  expect(/Run-out warning: ▲1h20m when/.test(await wordsIn(ui))).toBe(true)
  // How much trouble is asked only of who wants to know of any.
  await press('show_claude_status')
  expect((await selects()).slice(6)).toEqual(['Folder', 'Icons', 'Tell me about'])
  await press('more')
  await clock.settle()
  expect(/More settings/.test(await words())).toBe(true)
  await ui.unmount()
})

test('every option of a choice is written so that it reads back, and the usual one leaves nothing behind', () => {
  for (const choice of CHOICES) {
    expect(chosenIn('', choice)).toBe(choice.options[0]!.value)
    for (const conf of ['', MINE, 'usage_label=clock\nbar_gradient=heat\ndir_style=full\nicon_set=modern\nuse_icons=false\nclaude_status_min=minor\n']) {
      for (const { value } of choice.options) {
        const is = changed(conf, {}, undefined, { key: choice.key, value })
        expect([choice.key, value, chosenIn(is, choice), withBlock(is, '')]).toEqual([choice.key, value, value, conf])
        // Back to what it was, and no line of ours is left.
        expect(changed(is, {}, undefined, { key: choice.key, value: chosenIn(conf, choice) }).includes('>>>') && choice.key !== 'icons').toBe(false)
      }
    }
  }
  const of = (key: string, conf: string): string => chosenIn(conf, CHOICES.find(one => one.key === key)!)
  // As the script takes a word it doesn't know.
  expect([of('times', 'usage_label=x'), of('folder', 'dir_style=x'), of('icons', 'icon_set=x'), of('colours', 'bar_gradient='), of('trouble', 'claude_status_min=x')]).toEqual(['clock', 'full', 'classic', 'flat', 'big'])
  expect(['', 'x', 'heat', 'true', 'false'].map(value => parseConf(`bar_gradient=${value}`).gradient)).toEqual(['false', 'false', 'heat', 'true', 'false'])
  expect(changed('', {}, undefined, { key: 'times', value: 'nope' })).toBe('')
  // Nothing between the quotes is no default, and one word can mean the same as another.
  expect([of('times', 'usage_label=""'), of('icons', 'use_icons=""'), of('icons', 'use_icons=yes'), of('trouble', 'claude_status_min=maintenance'), isSet('usage_forecast=""', 'usage_forecast')]).toEqual(['clock', 'none', 'none', 'all', true])
})

test('what a person writes behind another setting on one line counts, and no later pick brings the old one back', () => {
  const on = changed('', { auto_update: true })
  const off = `${on}colour_theme="default"; auto_update=false\n`
  expect([isSet(on, 'auto_update'), isSet(off, 'auto_update')]).toEqual([true, false])
  const later = changed(off, {}, undefined, { key: 'times', value: 'clock' })
  expect([isSet(later, 'auto_update'), blockIn(later)]).toEqual([false, 'usage_label=clock\n'])
  // Not what only stands in the quotes of another one, nor in a comment.
  expect([isSet('x="a; auto_update=true"', 'auto_update'), isSet('x="a" # auto_update=true', 'auto_update')]).toEqual([false, false])
})

test('a choice is saved, the bars follow at once, and it can be undone', async ($, on) => {
  const { ui, clock, press, now } = await tabbed($, on, MINE)
  await ui.select({ key: 'times', value: 'clock' })
  await clock.settle()
  expect([parseConf(now()!).says.isClock, blockIn(now()!), /Saved\./.test(await wordsIn(ui))]).toEqual([true, 'usage_label=clock\n', true])
  await ui.select({ key: 'folder', value: 'last' })
  await clock.settle()
  expect([blockIn(now()!), /take a minute/.test(await wordsIn(ui))]).toEqual(['usage_label=clock\ndir_style=basename\n', true])
  await press('undo')
  expect(blockIn(now()!)).toBe('usage_label=clock\n')
  await ui.unmount()
})
