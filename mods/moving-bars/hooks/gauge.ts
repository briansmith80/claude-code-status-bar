// A still bar as a picture, for the VS Code panel: mods can't move anything there.

import type { Look } from './theme'
import { fillFor } from './theme'

const WIDTH = 160
const HEIGHT = 14
const THICK = 8

export function gaugeSvg(look: Look, used: number, line: number | null): string {
  const colors = fillFor(look, used)
  const top = (HEIGHT - THICK) / 2
  const x = Math.max(1.5, Math.min(WIDTH - 1.5, ((line ?? 0) / 100) * WIDTH))
  const fill = Math.max(0, Math.min(100, used)) * (WIDTH / 100)
  const stops = colors.map((color, i) => `<stop offset="${colors.length > 1 ? (i / (colors.length - 1)) * 100 : 0}%" stop-color="${color}"/>`).join('')
  const marker = (color: string, width: number, extra = ''): string => `<line x1="${x}" y1="1" x2="${x}" y2="${HEIGHT - 1}" stroke="${color}" stroke-width="${width}"${extra}/>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">` +
    `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${WIDTH}" y2="0">${stops}</linearGradient></defs>` +
    `<rect x="0" y="${top}" width="${WIDTH}" height="${THICK}" rx="2" fill="#8a919c" fill-opacity="0.25"/>` +
    (fill > 0 ? `<rect x="0" y="${top}" width="${fill}" height="${THICK}" rx="2" fill="url(#g)"/>` : '') +
    // A dark edge keeps a pale line readable on a light background.
    (line === null ? '' : marker('#000', 4, ' stroke-opacity="0.4"') + marker(look.theme.pace, 2)) +
    `</svg>`
  )
}
