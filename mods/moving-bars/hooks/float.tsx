import type { Beneath, ClientModule } from 'claude-code'

import type { Card } from '../types'

export type Floating = Pick<Card, 'title' | 'percent' | 'isHigh' | 'lines' | 'note' | 'bonus'>

/** The border and the title. */
export const FRAME_ROWS = 3
export const rowsOf = ({ lines, note, bonus }: Floating): number => FRAME_ROWS + lines.length + (note === null ? 0 : 1) + (bonus === null ? 0 : 1)

/**
 * How many rows up the card stands. Claude Code's own lines are never painted over (what it works on, a warning, a
 * message that waits), so the card goes to the first place clear of them, or else to where they hide the least of it.
 */
export function liftOf(rows: number, tall: number, beneath: readonly Beneath[]): number {
  const fixed = beneath.filter(one => one.kind === 'interface' && one.columns > 0)
  let best = { lift: 0, hidden: Infinity }
  for (let lift = 0; lift + tall <= rows; lift++) {
    const foot = rows - lift
    const hidden = fixed.reduce((sum, { y, rows: high, columns }) => sum + Math.max(0, Math.min(foot, y + high) - Math.max(foot - tall, y)) * columns, 0)
    if (hidden < best.hidden) best = { lift, hidden }
    if (hidden === 0) break
  }
  return best.lift
}

const Float: ClientModule<Floating> = (card, surface) => {
  const { Box, Text } = surface.elements
  // What lies under it is known once it has a size, and a card that jumps is worse than one that comes a frame later.
  if (surface.rows === 0) return <Box />
  return (
    <Box width="100%" height="100%">
      <Box position="absolute" bottom={liftOf(surface.rows, rowsOf(card), surface.beneath)} left={0} width="100%" flexDirection="column" borderStyle="round" borderColor="promptBorder" paddingX={1}>
        <Box justifyContent="space-between">
          <Text bold>{card.title}</Text>
          <Text bold {...(card.isHigh && { color: 'error' })}>
            {card.percent}
          </Text>
        </Box>
        {card.lines.map(({ text, isAlarm }) => (
          <Text {...(isAlarm && { color: 'error' })}>{text}</Text>
        ))}
        {card.note !== null && <Text>{card.note}</Text>}
        {card.bonus !== null && <Text color="success">{card.bonus}</Text>}
      </Box>
    </Box>
  )
}

export default Float
