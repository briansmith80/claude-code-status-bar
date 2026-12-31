#!/usr/bin/env node
// Regenerates docs/assets/moving-bars-demo.svg: the usage-bars mod
// playing its own `/bars demo` in its usual place (split), as an animated SVG.
//   node docs/assets/generate-moving-bars.mjs
//
// The numbers, colours, words and motion come from the mod's own code
// (mods/moving-bars/hooks), sampled ten times a second: the bars from motion.ts,
// the line of what Claude is doing from busy.ts, the words beside and under the
// bars from words.ts. They are fed made-up input: the demo's own numbers, one
// line as the status bar writes it, and a few tool calls. Only the window around
// them is drawn here, after a capture of Claude Code 2.1.358 in a terminal: the
// "Working" line, the [-], the rules, the prompt and the caption.
// Needs Node.js 22.18 or later (it reads TypeScript).

import { writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

// The mod's files name each other without `.ts`, as Claude Code wants them.
registerHooks({ resolve: (name, context, next) => next(/^\.\/[a-z]+$/.test(name) ? `${name}.ts` : name, context) })
const from = name => import(`../../mods/moving-bars/hooks/${name}.ts`)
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
