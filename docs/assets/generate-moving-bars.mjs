#!/usr/bin/env node
// Regenerates docs/assets/moving-bars-demo.svg: the status-bar-moving-bars mod
// playing its own `/bars demo`, as an animated SVG.
//   node docs/assets/generate-moving-bars.mjs
//
// The numbers, colours, words and motion come from the mod's own code
// (mods/moving-bars/hooks), sampled ten times a second. Only the window around
// the bars is drawn here. Needs Node.js 22.18 or later (it reads TypeScript).

import { writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

// The mod's files name each other without `.ts`, as Claude Code wants them.
registerHooks({ resolve: (name, context, next) => next(/^\.\/[a-z]+$/.test(name) ? `${name}.ts` : name, context) })
const { begin, step } = await import('../../mods/moving-bars/hooks/motion.ts')
const { DEMO_MS, demoAt } = await import('../../mods/moving-bars/hooks/demo.ts')
const { DEFAULT_LOOK } = await import('../../mods/moving-bars/hooks/theme.ts')

const COLUMNS = 110
const FRAME_MS = 100
const CELL = 8.4
const ROW = 20
const PAD = 22
const [WIDTH, HEIGHT] = [Math.round(COLUMNS * CELL + 2 * PAD), 7 * ROW + 2 * 18]
const start = 1_800_000_000_000
const count = DEMO_MS / FRAME_MS

const life = begin({ gauges: [], demoFrom: start, isWorking: false, columns: COLUMNS, look: DEFAULT_LOOK, isSmooth: true, isPlain: false, isStill: false }, start)
const frames = Array.from({ length: count }, (_, i) => ({
  boxes: step(life, COLUMNS, false, start + i * FRAME_MS).drawn.boxes,
  isWorking: demoAt(i * FRAME_MS, start).isWorking,
}))

const num = n => String(Math.round(n * 100) / 100)
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
/** An `<animate>` over all frames, without the values in the middle of a stretch where nothing changes. */
function animate(attribute, values, mode = 'linear') {
  const keep = values.map((value, i) => i === 0 || value !== values[i - 1] || (mode === 'linear' && value !== values[i + 1]))
  if (keep.filter(Boolean).length < 2) return ''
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
const num4 = n => String(Math.round(n * 1e4) / 1e4)

const top = 18 + 2 * ROW
const x = column => num(PAD + column * CELL)
const text = (column, row, words, more = '') => `<text x="${x(column)}" y="${num(18 + row * ROW + 14.5)}"${more}>${esc(words)}</text>`
/** One text for each thing it says, of which one shows at a time. */
function says(column, wordsAt, moreFor) {
  const all = [...new Set(wordsAt)]
  return all
    .map(words => {
      const seen = wordsAt.map(now => (now === words ? '1' : '0'))
      return `<text x="${x(column)}" y="${num(top + 14.5)}" xml:space="preserve" opacity="${seen[0]}"${moreFor(words)}>${esc(words)}${animate('opacity', seen, 'discrete')}</text>`
    })
    .join('')
}

const RED = '#ff6b61'
const bars = frames[0].boxes.map((box, n) => {
  const at = frames.map(({ boxes }) => boxes[n])
  const filled = at.map(({ slices }) => slices.reduce((end, { left, width }) => Math.max(end, left + width), 0))
  const cells = Array.from({ length: box.width }, (_, cell) => {
    let last = null
    const colors = at.map(({ slices }) => (last = slices.find(({ left, width }) => cell >= left && cell < left + width - 0.05)?.color ?? last))
    const first = colors.find(Boolean)
    if (!first) return ''
    const full = colors.map(color => color ?? first)
    return `<rect x="${x(box.track + cell)}" y="${top + 1}" width="${num(CELL + 0.3)}" height="${ROW - 2}" fill="${full[0]}">${animate('fill', full)}</rect>`
  }).join('')
  const line = Math.floor(box.marker) + 0.5
  const wide = filled.map(end => num(end * CELL))
  return (
    `<g><clipPath id="f${n}"><rect x="${x(box.track)}" y="${top}" height="${ROW}" width="${wide[0]}">${animate('width', wide)}</rect></clipPath>` +
    `<rect x="${x(box.track)}" y="${top + 1}" width="${num(box.width * CELL)}" height="${ROW - 2}" fill="#30363d"/><g clip-path="url(#f${n})">${cells}</g>` +
    `<rect x="${num(PAD + (box.track + line) * CELL - 1.5)}" y="${top}" width="3" height="${ROW}" fill="${DEFAULT_LOOK.theme.pace}"/>` +
    text(box.left, 2, box.name, ' fill="#8b949e"') +
    says(box.track + box.width + 1, at.map(({ percent, isHigh }) => `${percent.padStart(4)}${isHigh ? '\u200b' : ''}`), words => (words.endsWith('\u200b') ? ` fill="${RED}" font-weight="700"` : ' fill="#e6edf3"')) +
    says(box.track + box.width + 6, at.map(({ note }) => note), words => (words.startsWith('▲') ? ` fill="${RED}" font-weight="700"` : ' fill="#8b949e"')) +
    '</g>'
  )
})
const work = frames.map(({ isWorking }) => (isWorking ? '1' : '0'))
const rule = row => `<rect x="${PAD}" y="${18 + row * ROW + 10}" width="${WIDTH - 2 * PAD}" height="1" fill="#484f58"/>`

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="ui-monospace, 'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace" font-size="14" role="img" aria-label="Three bars above the message box fill as Claude works: context, 5-hour limit and weekly limit. Each warns in red when it runs ahead.">
<rect width="${WIDTH}" height="${HEIGHT}" rx="8" fill="#0d1117"/>
<g opacity="${work[0]}" fill="#d97757">${text(0, 0, '✻ Working…')}${animate('opacity', work, 'discrete')}</g>
${bars.join('\n')}
${rule(3)}${text(0, 4, '❯', ' fill="#e6edf3"')}<rect x="${x(2)}" y="${18 + 4 * ROW + 2}" width="${CELL}" height="${ROW - 4}" fill="#8b949e"/>${rule(5)}
${text(0, 6, '/bars demo: made-up numbers, real motion', ' fill="#6e7681"')}
</svg>
`
writeFileSync(new URL('./moving-bars-demo.svg', import.meta.url), svg)
console.log(`moving-bars-demo.svg: ${Math.round(svg.length / 1024)} KB, ${WIDTH} x ${HEIGHT}`)
