import type { ClientModule } from 'claude-code'

import type { Busy, Helper, Warmth } from '../types'
import { markCard, rowAt } from './busy'
import type { Run } from './cells'
import { CARD_MS } from './motion'
import type { Look } from './theme'

type Props = { busy: Busy; helpers: Helper[]; todo: string; warmth: Warmth | null; columns: number; look: Look; hasCounts: boolean; isPlain: boolean; isStill: boolean }

/** A look a second is all it takes: the times count in seconds, and the little wheel turns with them. */
const EVERY_MS = 1000
type Life = { props: Props; pointer: { x: number; at: number } | null }
const lives = new WeakMap<object, Life>()

const Activity: ClientModule<Props, { at: number }> = (props, surface) => {
  const { Box, Text } = surface.elements
  const sceneOf = ({ props: is }: Life): Props => ({ ...is, columns: surface.columns || is.columns, isStill: is.isStill || surface.isMotionReduced })
  const rowOf = (life: Life): Run[] => rowAt(sceneOf(life), Date.now()).runs
  let life = lives.get(surface)
  if (life === undefined) {
    const mine: Life = { props, pointer: null }
    life = mine
    lives.set(surface, mine)
    let last = ''
    let said = 'null'
    const report = (): void => {
      const now = Date.now()
      const { pointer } = mine
      const card = pointer === null || now - pointer.at >= CARD_MS ? null : markCard(sceneOf(mine), pointer.x, now)
      const key = JSON.stringify(card)
      if (key !== said) surface.post({ card })
      said = key
    }
    surface.every(EVERY_MS, () => {
      const row = JSON.stringify(rowOf(mine))
      if (row !== last) surface.setState({ at: Date.now() })
      last = row
      report()
    })
    surface.onPointer(({ type, x, y }) => {
      mine.pointer = type === 'leave' || y !== 0 ? null : { x, at: Date.now() }
      report()
    })
  } else life.props = props

  return (
    <Box height={1}>
      {rowOf(life).map(({ text, color, dim, bold }) => (
        <Text {...(color !== undefined && { color })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
          {text}
        </Text>
      ))}
    </Box>
  )
}

export default Activity
