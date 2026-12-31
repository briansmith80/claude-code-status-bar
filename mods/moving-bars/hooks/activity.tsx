import type { ClientModule } from 'claude-code'

import type { Busy, Helper } from '../types'
import { busyRow } from './busy'
import type { Run } from './cells'
import type { Look } from './theme'

type Props = { busy: Busy; helpers: Helper[]; todo: string; columns: number; look: Look; isPlain: boolean; isStill: boolean }

/** A look a second is all it takes: the times count in seconds, and the little wheel turns with them. */
const EVERY_MS = 1000
type Life = { props: Props }
const lives = new WeakMap<object, Life>()

const Activity: ClientModule<Props, { at: number }> = (props, surface) => {
  const { Box, Text } = surface.elements
  const rowOf = ({ props: is }: Life): Run[] => busyRow({ ...is, columns: surface.columns || is.columns, isStill: is.isStill || surface.isMotionReduced }, Date.now())
  let life = lives.get(surface)
  if (life === undefined) {
    const mine: Life = { props }
    life = mine
    lives.set(surface, mine)
    let last = ''
    surface.every(EVERY_MS, () => {
      const row = JSON.stringify(rowOf(mine))
      if (row !== last) surface.setState({ at: Date.now() })
      last = row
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
