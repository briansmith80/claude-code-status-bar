import type { ClientModule } from 'claude-code'

import type { Busy, Helper } from '../types'
import { busyRow } from './busy'
import type { Run } from './cells'
import type { Look } from './theme'

type Props = { busy: Busy; helpers: Helper[]; todo: string; columns: number; look: Look; isPlain: boolean; isStill: boolean }

/** A look a second is all it takes: the times count in seconds, and the little wheel turns with them. */
const EVERY_MS = 1000
const latest = new WeakMap<object, Props>()

const Activity: ClientModule<Props, { at: number }> = (props, surface) => {
  const { Box, Text } = surface.elements
  const rowOf = (is: Props): Run[] => busyRow({ ...is, columns: surface.columns || is.columns, isStill: is.isStill || surface.isMotionReduced }, Date.now())
  if (!latest.has(surface)) {
    let last = ''
    surface.every(EVERY_MS, () => {
      const row = JSON.stringify(rowOf(latest.get(surface)!))
      if (row !== last) surface.setState({ at: Date.now() })
      last = row
    })
  }
  latest.set(surface, props)

  return (
    <Box height={1}>
      {rowOf(props).map(({ text, color, dim, bold }) => (
        <Text {...(color !== undefined && { color })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
          {text}
        </Text>
      ))}
    </Box>
  )
}

export default Activity
