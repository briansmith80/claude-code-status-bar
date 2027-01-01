#!/usr/bin/env node
// Regenerates two animated SVGs of the usage-bars mod in docs/assets:
//   moving-bars-demo.svg   its own `/bars demo` in its usual place (split)
//   moving-bars-panel.svg  its side panel, one tab after the other
//   node docs/assets/generate-moving-bars.mjs
//
// The numbers, colours, words and motion come from the mod's own code
// (mods/moving-bars/hooks), sampled ten times a second: the bars from motion.ts,
// the line of what Claude is doing from busy.ts, the words beside and under the
// bars from words.ts. They are fed made-up input: the demo's own numbers, one
// line as the status bar writes it, and a few tool calls. Only the window around
// them is drawn here, after a capture of Claude Code 2.1.358 in a terminal: the
// "Working" line, the [-], the rules, the prompt and the caption.
// Needs Node.js 22.18 or later (it reads TypeScript), and TypeScript itself for
// the panel's files (npm install -g typescript).

import { execSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ts = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x.js'))('typescript')
const HOOKS = new URL('../../mods/moving-bars/hooks/', import.meta.url)
const fileOf = name => (existsSync(new URL(`${name}.ts`, HOOKS)) ? `${name}.ts` : `${name}.tsx`)
registerHooks({
  // The mod's files name each other without an ending, as Claude Code wants them.
  resolve: (name, context, next) => next(/^\.\/[a-z]+$/.test(name) ? `./${fileOf(name.slice(2))}` : name, context),
  // Node reads TypeScript, but no JSX.
  load: (url, context, next) =>
    url.endsWith('.tsx')
      ? { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { module: 'esnext', target: 'esnext', jsx: 'react', jsxFactory: 'h' } }).outputText }
      : next(url, context),
})
globalThis.h = (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity).filter(child => child !== null && child !== undefined && typeof child !== 'boolean') })
const from = name => import(new URL(fileOf(name), HOOKS).href)
const { begin, step } = await from('motion')
const { DEMO_MS, demoAt } = await from('demo')
const { DEFAULT_LOOK } = await from('theme')
const { fitting, readAll, GAP, GOOD } = await from('view')
const { cellsIn, PARTS } = await from('cells')
const { wideOf } = await from('styled')
const { saidBy, withoutBars } = await from('below')
const { sorted, sideBySide, wordsRow } = await from('words')
const { goneIn, hiddenIn, isSet } = await from('conf')
const { IDLE, started, ended, stopped, ran, halted, busyRow } = await from('busy')

/** The window is so many columns wide. In the capture the rows above the message box had 5 less, and the status bar's row started 2 further in and ended with them. */
const WINDOW = 110
const BODY = WINDOW - 5
const INSET = 2
const FRAME_MS = 100
const CELL = 8.4
const ROW = 20
const PAD = 22
const TOP = 18
/** The rows, from the top. */
const [WORKING, HEAD, BARS, BUSY, RULE, PROMPT, RULE_2, UNDER, CAPTION] = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const [WIDTH, HEIGHT] = [Math.round(WINDOW * CELL + 2 * PAD), (CAPTION + 1) * ROW + 2 * TOP]
const start = 1_800_000_000_000
const count = DEMO_MS / FRAME_MS

// ---- Made-up input ----

const dyed = (code, words) => `\x1b[${code}m${words}\x1b[0m`
/** One line of the status bar, as statusline-command.sh writes it with its usual settings, so what a new install shows. The mod takes the three bars out and keeps the words. */
const STATUS_BAR = [
  dyed('0;36', '~/my-app') + dyed('0;35', ' on ↱ main'),
  dyed('38;5;208', '◆ Opus 5.6'),
  dyed('0;36', 'eff:high'),
  `${dyed('0;32', '██░░░░░░│░')} ${dyed('0;32', '19% of 200k')}`,
  `5hr (2h45m) ${dyed('0;32', '██░░│░░░░░')} ${dyed('0;32', '18%')}`,
  `wk (2d19h) ${dyed('0;32', '███░░░│░░░')} ${dyed('0;32', '31%')}`,
  dyed('0;36', '12m'),
  dyed('0;32', '$0.45'),
].join('  ')
/** The person's statusline.conf: empty, as after a new install. */
const CONF = ''

const file = name => ({ file_path: `src/${name}` })
const tests = { command: 'npm test', description: 'Run the signup tests' }
/** What the mod hears of Claude's work, so many seconds after the demo's start: a call, its end, or the end of the turn. The first ones are a turn before the demo. */
const HEARD = [
  [-200, 'a', 'Read', file('SignupForm.tsx')],
  [-198.6, 'a'],
  [-196, 'b', 'Edit', file('SignupForm.tsx')],
  [-191.5, 'b'],
  [-190, 'c', 'Bash', tests],
  [-179.6, 'c'],
  [-179],
  [3.9, 'd', 'Read', file('SignupForm.tsx')],
  [4.7, 'd'],
  [5.1, 'e', 'Edit', file('SignupForm.tsx')],
  [10.3, 'e'],
  [10.6, 'f', 'Read', file('validation.ts')],
  [11.9, 'f'],
  [12.2, 'g', 'Edit', file('validation.ts')],
  [12.9, 'g'],
  [13.2, 'h', 'Bash', tests],
  [21.3, 'h'],
  [21.5],
]
function busyAt(now) {
  let busy = IDLE
  for (const [secs, id, tool, input] of HEARD) {
    const at = start + Math.round(secs * 1000)
    if (at > now) break
    busy = id === undefined ? stopped(busy, at) : tool === undefined ? ended(halted(busy, id, false, at), id, false, at) : tool === 'Bash' ? ran(busy, id, tool, input.command, at) : started(busy, { id, tool, input }, at)
  }
  return busy
}

// ---- What the mod makes of it ----

/** As register.tsx does it, which can't be asked from here: as many of the words as leave the bars their room. */
function leadFor(words, gauges, columns) {
  const has = room => {
    const { bars, width } = fitting(gauges, room)
    return width < GOOD ? null : `${bars.length} ${bars.filter(({ hasNote }) => hasNote).length}`
  }
  const bare = has(columns)
  for (let n = bare === null ? 0 : words.length; n > 0; n -= 1) if (has(columns - wideOf(sideBySide(words.slice(0, n))) - GAP) === bare) return words.slice(0, n)
  return []
}

const said = saidBy(STATUS_BAR)
let life
const frames = Array.from({ length: count }, (_, i) => {
  const now = start + i * FRAME_MS
  const { gauges, isWorking } = demoAt(i * FRAME_MS, now)
  const told = readAll(gauges, now)
  const known = fitting(told, BODY).bars.map(({ bar }) => bar.kind)
  const { lead, left, right } = sorted(withoutBars(said.words, [...known, ...hiddenIn(CONF)]), goneIn(CONF), isSet(CONF, 'show_chat_above'))
  // The model and its effort stand beside the bars, which are that much shorter.
  const beside = leadFor(lead, told, BODY)
  const taken = beside.length === 0 ? 0 : wideOf(sideBySide(beside)) + GAP
  const columns = BODY - taken
  life ??= begin({ gauges: [], promo: null, demoFrom: start, isWorking: false, columns, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: false }, start)
  return {
    isWorking,
    taken,
    beside: sideBySide(beside),
    bars: step(life, columns, false, now).drawn.runs,
    busy: busyRow({ busy: busyAt(now), helpers: [], todo: '', warmth: { until: start + 3621_500, keeps: 3600e3, tokens: 84_000 }, columns: BODY, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: false }, now),
    under: wordsRow(beside.length === 0 ? [...lead, ...left] : [...left, ...lead.slice(beside.length)], right, BODY - INSET),
  }
})
/** What is drawn once has to be the same all through. */
function always(pick) {
  if (new Set(frames.map(frame => JSON.stringify(pick(frame)))).size > 1) throw new Error('A row that is drawn once changes during the demo')
  return pick(frames[0])
}

// ---- Drawing ----

const [BACK, FORE, DIM, FAINT, LINE, TRACK, CLAUDE] = ['#0d1117', '#e6edf3', '#8b949e', '#7d8590', '#484f58', '#30363d', '#d97757']
/** The terminal's own sixteen colours, which the status bar's usual theme is written in. */
const NAMED = {
  black: '#484f58', red: '#ff7b72', green: '#3fb950', yellow: '#d29922', blue: '#58a6ff', magenta: '#bc8cff', cyan: '#39c5cf', white: '#b1bac4',
  gray: '#6e7681', redBright: '#ffa198', greenBright: '#56d364', yellowBright: '#e3b341', blueBright: '#79c0ff', magentaBright: '#d2a8ff', cyanBright: '#56d4dd', whiteBright: '#ffffff',
}
function fillOf({ color, dim }) {
  if (color === undefined) return dim ? DIM : FORE
  const hex = color.startsWith('#') ? color : NAMED[color]
  if (hex === undefined) throw new Error(`No colour for ${color}`)
  return hex
}

const num = n => String(Math.round(n * 100) / 100)
const num4 = n => String(Math.round(n * 1e4) / 1e4)
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const x = column => num(PAD + column * CELL)
const y = row => TOP + row * ROW

/** An `<animate>` over all frames, without the values in the middle of a stretch where nothing changes. None at all for what never changes. */
function animate(attribute, values, mode = 'linear') {
  if (values.every(value => value === values[0])) return ''
  const keep = values.map((value, i) => i === 0 || value !== values[i - 1] || (mode === 'linear' && value !== values[i + 1]))
  const [kept, times] = [[], []]
  values.forEach((value, i) => {
    if (!keep[i]) return
    kept.push(value)
    times.push(num4(i / count))
  })
  kept.push(kept.at(-1))
  times.push('1')
  return `<animate attributeName="${attribute}" dur="${DEMO_MS / 1000}s" repeatCount="indefinite"${mode === 'linear' ? '' : ` calcMode="${mode}"`} values="${kept.join(';')}" keyTimes="${times.join(';')}"/>`
}
/** Each value where there is one, and the one before it where there is none: so nothing is written for that time. */
function held(values) {
  let last = values.find(value => value !== undefined)
  return values.map(value => (last = value ?? last))
}
/** One element for each thing that shows at some time, seen in its own frames only. A frame names its things: the element without its colour, the colour, and what is in it. */
function shown(perFrame) {
  const all = new Map()
  perFrame.forEach((things, i) => {
    for (const [open, fill, inside = ''] of things) {
      const key = open + inside
      if (!all.has(key)) all.set(key, { open, inside, fills: Array(count).fill(undefined) })
      all.get(key).fills[i] = fill
    }
  })
  return [...all.values()]
    .map(({ open, inside, fills }) => {
      const seen = fills.map(fill => (fill === undefined ? '0' : '1'))
      const paint = held(fills)
      return `${open} fill="${paint[0]}"${seen[0] === '1' ? '' : ' opacity="0"'}>${inside}${animate('fill', paint)}${animate('opacity', seen, 'discrete')}</${open.slice(1, open.indexOf(' '))}>`
    })
    .join('')
}

/** A command's own little bar stands apart from the words around it. */
const apart = runs => runs.flatMap(run => run.text.split(/([▰▱]+)/).filter(text => text !== '').map(text => ({ ...run, text })))
/** A bar's cells and the marks of the steps are boxes here, not letters: no font has to have them. */
const isBoxes = ({ text, back }) => back !== undefined || /^([▁-█]+|[▰▱]+)$/.test(text)
/** The words in a row of runs, each with the column it starts in. What two blanks keep apart stands by itself. */
function wordsIn(runs, left = 0) {
  const out = []
  let column = left
  for (const run of runs) {
    if (!isBoxes(run)) for (const { 0: words, index } of run.text.matchAll(/\S+(?: \S+)*/g)) out.push({ column: column + cellsIn(run.text.slice(0, index)), words, fill: fillOf(run), isBold: run.bold === true })
    column += cellsIn(run.text)
  }
  return out
}
/** Each letter takes its column, whichever font draws it. */
const textAt = ({ column, words, isBold }, row) => `<text x="${x(column)}" y="${num(y(row) + 14.5)}"${isBold ? ' font-weight="700"' : ''}${cellsIn(words) > 1 ? ` textLength="${num(cellsIn(words) * CELL)}"` : ''}`
const texts = (runs, row, left = 0) => wordsIn(runs, left).map(word => [textAt(word, row), word.fill, esc(word.words)])
const once = things => things.map(([open, fill, inside]) => `${open} fill="${fill}">${inside}</text>`).join('')
const text = (column, row, words, fill) => once([[textAt({ column, words, isBold: false }, row), fill, esc(words)]])

/** The bars in a row of runs: where each stands, how far it is filled, where its upright line is and what colour its cells have. */
function barsIn(runs, left) {
  const bars = []
  let [column, bar] = [left, null]
  for (const run of runs) {
    if (!isBoxes(run)) {
      bar = null
      column += cellsIn(run.text)
      continue
    }
    for (const letter of run.text) {
      if (bar === null) bars.push((bar = { track: column, width: 0, end: 0, marker: null, pace: '', colors: [] }))
      const eighths = letter === '█' ? 8 : PARTS.indexOf(letter)
      if (letter === '┃') [bar.marker, bar.pace] = [bar.width, run.color]
      else if (eighths > 0) [bar.end, bar.colors[bar.width]] = [bar.width + eighths / 8, run.color]
      bar.width += 1
      column += 1
    }
  }
  return bars
}
/** A bar moves along its row when a note gets longer or shorter. It is drawn once for each place it has, and seen there while it is there. */
function barsDrawn() {
  const all = frames.map(({ bars, taken }) => barsIn(bars, taken))
  if (all.some(some => some.length !== all[0].length)) throw new Error('A bar comes or goes during the demo')
  const top = y(BARS)
  const placeOf = ({ track, width, marker }) => `${track} ${width} ${marker}`
  return all[0].flatMap((_, n) => {
    const at = all.map(some => some[n])
    return [...new Set(at.map(placeOf))].map((place, k) => {
      const isHere = at.map(one => placeOf(one) === place)
      const here = (pick, i) => (isHere[i] ? pick(at[i]) : undefined)
      const { track, width, marker, pace } = at[isHere.indexOf(true)]
      const wide = held(at.map((_, i) => here(({ end }) => num(end * CELL), i)))
      const cells = Array.from({ length: width }, (_, cell) => {
        const colors = held(at.map((_, i) => here(({ colors }) => colors[cell], i)))
        return colors[0] === undefined ? '' : `<rect x="${x(track + cell)}" y="${top + 1}" width="${num(CELL + 0.3)}" height="${ROW - 2}" fill="${colors[0]}">${animate('fill', colors)}</rect>`
      }).join('')
      const id = `f${n}${'abcdefghijklmnopqrstuvwxyz'[k]}`
      return (
        `<g${isHere[0] ? '' : ' opacity="0"'}>${animate('opacity', isHere.map(is => (is ? '1' : '0')), 'discrete')}` +
        `<clipPath id="${id}"><rect x="${x(track)}" y="${top}" height="${ROW}" width="${wide[0]}">${animate('width', wide)}</rect></clipPath>` +
        `<rect x="${x(track)}" y="${top + 1}" width="${num(width * CELL)}" height="${ROW - 2}" fill="${TRACK}"/><g clip-path="url(#${id})">${cells}</g>` +
        (marker === null ? '' : `<rect x="${num(PAD + (track + marker + 0.5) * CELL - 1.5)}" y="${top}" width="3" height="${ROW}" fill="${pace}"/>`) +
        '</g>'
      )
    })
  })
}

/** A mark for each step, as high as the step took long: an eighth of the row for each of the letter's eighths. */
function marksIn(runs) {
  const out = []
  let column = 0
  for (const run of runs) {
    if (isBoxes(run)) {
      ;[...run.text].forEach((letter, i) => {
        if ('▰▱'.includes(letter)) return out.push([`<rect x="${x(column + i)}" y="${num(y(BUSY) + ROW / 2 - 4)}" width="${num(CELL - 1.5)}" height="8"`, letter === '▰' ? fillOf(run) : LINE])
        const high = ((letter.codePointAt(0) - 0x2580) / 8) * (ROW - 2)
        out.push([`<rect x="${x(column + i)}" y="${num(y(BUSY) + ROW - 1 - high)}" width="${num(CELL + 0.3)}" height="${num(high)}"`, fillOf(run)])
      })
    }
    column += cellsIn(run.text)
  }
  return out
}

const work = frames.map(({ isWorking }) => (isWorking ? '1' : '0'))
const rule = row => `<rect x="${PAD}" y="${y(row) + 10}" width="${WIDTH - 2 * PAD}" height="1" fill="${LINE}"/>`

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="ui-monospace, 'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace" font-size="14" role="img" aria-label="The moving bars in a terminal. Above the message box: the model and its effort, three bars for context, 5-hour limit and weekly limit, and a line of what Claude is doing. Under the message box: the folder, the branch and what the chat used. The bars fill while Claude works and turn red when one runs ahead.">
<rect width="${WIDTH}" height="${HEIGHT}" rx="8" fill="${BACK}"/>
<g opacity="${work[0]}">${text(0, WORKING, '✻ Working…', CLAUDE)}${animate('opacity', work, 'discrete')}</g>
${text(WINDOW - 4, HEAD, '[-]', DIM)}
${once(texts(always(frame => frame.beside), BARS))}
${barsDrawn().join('\n')}
${shown(frames.map(({ bars, taken }) => texts(bars, BARS, taken)))}
${shown(frames.map(({ busy }) => [...texts(apart(busy), BUSY), ...marksIn(apart(busy))]))}
${rule(RULE)}${text(0, PROMPT, '❯', FORE)}<rect x="${x(2)}" y="${y(PROMPT) + 2}" width="${CELL}" height="${ROW - 4}" fill="${DIM}"/>${rule(RULE_2)}
${once(texts(always(frame => frame.under), UNDER, INSET))}
<text x="${PAD}" y="${y(CAPTION) + 17}" font-size="12" fill="${FAINT}">/bars demo: made-up numbers, real motion</text>
</svg>
`
writeFileSync(new URL('./moving-bars-demo.svg', import.meta.url), svg)
console.log(`moving-bars-demo.svg: ${Math.round(Buffer.byteLength(svg) / 1024)} KB, ${WIDTH} x ${HEIGHT}`)

// ---- The side panel ----

const { panelOf, tabsOf } = await from('panel')
const { crewOf } = await from('crew')
const { settingsOf } = await from('settings')

/** The panel's columns, with the line on its left and the blank after it, and for how long each tab stands. */
const SIDE = 46
const TAB_SECS = 5
const [GREEN, RED, YELLOW] = [NAMED.green, NAMED.red, NAMED.yellow]
const TOLD = { success: GREEN, error: RED, warning: YELLOW }

/** As Claude Code 2.1.358 draws them in a terminal: `[ Button ]`, and `Label: Choice ▾`. */
const nameOf = ({ options, value }) => { const one = options.find(some => some.value === value); return one.label ?? one.value }
const inline = (node, style = {}) => {
  if (typeof node !== 'object') return [{ text: String(node), ...style }]
  const { props, children, type } = node
  const own = { ...style, ...(props.color !== undefined && { color: TOLD[props.color] ?? props.color }), ...(props.backgroundColor !== undefined && { back: props.backgroundColor }), ...(props.dimColor && { dim: true }), ...(props.bold && { bold: true }) }
  if (type === 'Select') return [{ text: `${props.label}: ${nameOf(props)} ▾`, ...style }]
  const inside = children.flatMap(child => inline(child, own))
  return type === 'Button' && !props.plain ? [{ text: '[ ', ...own }, ...inside, { text: ' ]', ...own }] : inside
}
const wide = runs => runs.reduce((sum, { text }) => sum + cellsIn(text), 0)
const blank = n => ({ text: ' '.repeat(Math.max(0, n)) })
/** One run of words over as many rows as it needs. */
function wrapped(runs, width) {
  if (wide(runs) <= width || runs.length > 1) return [runs]
  const rows = ['']
  for (const word of runs[0].text.split(' ')) {
    const longer = rows.at(-1) === '' ? word : `${rows.at(-1)} ${word}`
    if (cellsIn(longer) <= width) rows[rows.length - 1] = longer
    else rows.push(word)
  }
  return rows.map(text => [{ ...runs[0], text }])
}
/** The rows of a tree, each a list of runs. Only what the panel uses of Claude Code's layout. */
function rowsOf(node, width) {
  if (node.type !== 'Box') return wrapped(inline(node), width)
  const { props, children } = node
  const own = Math.min(width, props.width ?? width)
  const gap = props.gap ?? 0
  const above = Array.from({ length: props.marginTop ?? 0 }, () => [])
  if (props.flexDirection === 'column') return [...above, ...children.flatMap((child, i) => [...(i > 0 ? Array.from({ length: gap }, () => []) : []), ...rowsOf(child, own)])]
  // Side by side: only the last one may take more than one row.
  const cells = children.map(child => rowsOf(child, own)[0] ?? [])
  const room = own - cells.reduce((sum, cell) => sum + wide(cell), 0)
  return [...above, cells.flatMap((cell, i) => {
    const fixed = children[i].type === 'Box' && children[i].props.width !== undefined ? [blank(children[i].props.width - wide(cell))] : []
    const between = i === 0 ? [] : [blank(props.justifyContent === 'space-between' ? room / (cells.length - 1) : gap)]
    return [...between, ...cell, ...fixed]
  }).filter(({ text }) => text !== '')]
}

const at = start + 40_000
const columns = SIDE - 2
const COUNTS = [
  { kind: 'context', tokens: 84_000, window: 200_000, compactAt: 167_000 },
  { kind: 'five_hour', used: 34, resetAt: at + 9_900_000, at },
  { kind: 'seven_day', used: 32, resetAt: at + 241_200_000, at },
]
const FILLING = { usd: 0.45, parts: [['Messages', 51_000, '#d2a8ff'], ['System tools', 17_000, '#8b949e'], ['Memory files', 9000, '#ffa657'], ['Skills', 4000, '#e3b341'], ['System prompt', 3000, '#8b949e']].map(([name, tokens, color]) => ({ name, tokens, color })) }
const HELPERS = [
  { id: 'a', about: 'Check the signup form', at: at - 72_000, isListed: true, status: 'running', doing: 'Reading SignupForm.tsx', type: 'Explore', model: 'Haiku', tokens: 75_000, window: 200_000, usd: 0.03 },
  { id: 'b', about: 'Write the missing tests', at: at - 41_000, isListed: true, status: 'running', doing: 'Running npm test', type: 'builder', model: 'Sonnet', tokens: 48_000, window: 200_000, usd: 0.21 },
  { id: 'c', about: 'Read the changelog', at: at - 95_000, isListed: true, status: 'completed', type: 'Explore', model: 'Haiku', tokens: 31_000, window: 200_000, usd: 0.01 },
]
const none = () => {}
const KIT = { Box: 'Box', Text: 'Text', Button: 'Button', Select: 'Select' }
const TABS = [
  ['usage', panelOf(KIT, { gauges: COUNTS, promo: null, filling: FILLING, chat: { time: '12m', rate: null, out: null, cost: '$0.45' }, compacting: null, look: DEFAULT_LOOK, isPlain: false, now: at, columns, isTerminal: true, presses: { ask: none, go: none, leave: none } })],
  ['agents', crewOf(KIT, { agents: HELPERS, viewed: null, now: at, columns, open: none, back: none })],
  ['settings', settingsOf(KIT, { isMore: false, conf: CONF, hasBlock: false, hasWords: true, isTerminal: true, isMoving: true, isPlain: false, kinds: ['five_hour', 'seven_day'], modelName: null, saved: null, columns, turns: {} })],
].map(([side, tree]) => [...rowsOf(tabsOf(KIT, side, none), columns), [], ...rowsOf(tree, columns)])

// The chat beside it, and the rows of the mod under both, as they stand in the middle of a turn.
const CHAT = [
  [['❯ ', DIM], ['Check the signup form and add the missing tests', FORE]],
  [],
  [['● ', FORE], ['Three agents are on it: one reads the form, one', FORE]],
  [['  writes the tests, one read the changelog.', FORE]],
  [],
  [['● ', GREEN], ['Edit', FORE], ['(src/SignupForm.tsx)', FORE]],
  [['  ⎿  Added 14 lines, removed 3 lines', DIM]],
  [],
  [['✻ Working…', CLAUDE]],
]
const high = Math.max(...TABS.map(rows => rows.length)) + 2
const leftWide = WINDOW - SIDE
const told = readAll(COUNTS, at)
const lead = sorted(withoutBars(said.words, COUNTS.map(({ kind }) => kind)), goneIn(CONF), true).lead
const besideAt = leadFor(lead, told, BODY)
const takenAt = wideOf(sideBySide(besideAt)) + GAP
const settled = begin({ gauges: COUNTS, promo: null, demoFrom: 0, isWorking: true, columns: BODY - takenAt, look: DEFAULT_LOOK, isSmooth: false, isPlain: false, isStill: true }, at - 6000)
// Long enough for the bars to have filled.
for (let i = 1; i < 60; i += 1) step(settled, BODY - takenAt, false, at - 6000 + i * FRAME_MS)
const barRuns = step(settled, BODY - takenAt, false, at).drawn.runs
const workRow = busyRow({ busy: busyAt(start + 12_950), helpers: HELPERS.filter(({ status }) => status === 'running'), todo: '', warmth: null, columns: BODY, look: DEFAULT_LOOK, hasCounts: true, isPlain: false, isStill: true }, start + 13_100)

const plainText = (column, row, words, fill, isBold = false) => once([[textAt({ column, words, isBold }, row), fill, esc(words)]])
/** Bars that stand still, in any row and from any column. */
const stillBars = (runs, row, left) => barsIn(runs, left).map(({ track, width, marker, pace, colors, end }, n) => {
  const id = `s${row}-${track}-${n}`
  return `<clipPath id="${id}"><rect x="${x(track)}" y="${y(row)}" height="${ROW}" width="${num(end * CELL)}"/></clipPath><rect x="${x(track)}" y="${y(row) + 1}" width="${num(width * CELL)}" height="${ROW - 2}" fill="${TRACK}"/><g clip-path="url(#${id})">${colors.map((color, cell) => `<rect x="${x(track + cell)}" y="${y(row) + 1}" width="${num(CELL + 0.3)}" height="${ROW - 2}" fill="${color}"/>`).join('')}</g>${marker === null ? '' : `<rect x="${num(PAD + (track + marker + 0.5) * CELL - 1.5)}" y="${y(row)}" width="3" height="${ROW}" fill="${pace}"/>`}`
}).join('')
const tabDrawn = (rows, i) => {
  const seen = TABS.map((_, k) => (k === i ? '1' : '0'))
  const body = rows.map((runs, row) => {
    // Lines of one weight in front of a number are lines here too.
    const isStroke = runs.some(({ text }) => /^━+$/.test(text))
    let column = leftWide + 2
    const strokes = !isStroke ? '' : runs.map(run => { const from = column; column += cellsIn(run.text); return /^━+$/.test(run.text) ? `<rect x="${x(from)}" y="${num(y(row + 1) + ROW / 2 - 1)}" width="${num(cellsIn(run.text) * CELL)}" height="3" fill="${fillOf(run)}"/>` : '' }).join('')
    return once(texts(runs.map(run => (/^━+$/.test(run.text) ? blank(run.text.length) : run)), row + 1, leftWide + 2)) + strokes + stillBars(runs, row + 1, leftWide + 2)
  }).join('')
  return `<g opacity="${seen[0]}">${body}<animate attributeName="opacity" dur="${TABS.length * TAB_SECS}s" repeatCount="indefinite" calcMode="discrete" values="${seen.join(';')};${seen.at(-1)}" keyTimes="${TABS.map((_, k) => num4(k / TABS.length)).join(';')};1"/></g>`
}
const chatDrawn = CHAT.map((pieces, row) => {
  let column = 0
  return pieces.map(([words, fill]) => { const drawn = plainText(column, row + 1, words.trimEnd(), fill); column += cellsIn(words); return drawn }).join('')
}).join('')
const panelHeight = high * ROW + (UNDER - HEAD + 1) * ROW + 2 * TOP
const panelSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${panelHeight}" viewBox="0 0 ${WIDTH} ${panelHeight}" font-family="ui-monospace, 'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace" font-size="14" role="img" aria-label="The side panel of the moving bars, beside a chat in a terminal. It shows its three tabs in turn. Usage: the context and both limits with what fills the context and what the chat cost. Agents: what each agent does, its model, its context and its cost. Settings: a look, a theme and a switch for each part.">
<rect width="${WIDTH}" height="${panelHeight}" rx="8" fill="${BACK}"/>
${chatDrawn}
<rect x="${num(PAD + (leftWide + 0.5) * CELL)}" y="${TOP}" width="1" height="${high * ROW - ROW / 2}" fill="${LINE}"/>${plainText(WINDOW - 1, 0, '✕', DIM)}
${TABS.map(tabDrawn).join('\n')}
<g transform="translate(0 ${(high - HEAD) * ROW})">${text(WINDOW - 4, HEAD, '[-]', DIM)}
${once(texts(sideBySide(besideAt), BARS))}${stillBars(barRuns, BARS, takenAt)}${once(texts(barRuns, BARS, takenAt))}
${once(texts(apart(workRow), BUSY))}${marksIn(apart(workRow)).map(([open, fill]) => `${open} fill="${fill}"/>`).join('')}
${rule(RULE)}${text(0, PROMPT, '❯', FORE)}<rect x="${x(2)}" y="${y(PROMPT) + 2}" width="${CELL}" height="${ROW - 4}" fill="${DIM}"/>${rule(RULE_2)}
${once(texts(always(frame => frame.under), UNDER, INSET))}</g>
</svg>
`
writeFileSync(new URL('./moving-bars-panel.svg', import.meta.url), panelSvg)
console.log(`moving-bars-panel.svg: ${Math.round(Buffer.byteLength(panelSvg) / 1024)} KB, ${WIDTH} x ${panelHeight}`)
