import type { ClientModule } from 'claude-code'

import type { Busy, Card, Helper, Warmth } from '../types'
import { markCard, rowAt, WHEEL_MS } from './busy'
import type { Run } from './cells'
import { crewCard } from './crew'
import { CARD_MS } from './motion'
import type { Look } from './theme'

type Props = { busy: Busy; helpers: Helper[]; todo: string; warmth: Warmth | null; columns: number; look: Look; hasCounts: boolean; hasEmoji: boolean; isPlain: boolean; isStill: boolean }

/** The times count in seconds, so a look a second is all it takes. Only the little wheel needs more, while Claude works and somebody can see it. */
const EVERY_MS = 1000
type Life = { props: Props; pointer: { x: number; at: number } | null }
const lives = new WeakMap<object, Life>()

const Activity: ClientModule<Props, { at: number }> = (props, surface) => {
  const { Box, Text } = surface.elements
  const sceneOf = ({ props: is }: Life): Props => ({ ...is, columns: surface.columns || is.columns, isStill: is.isStill || surface.isMotionReduced })
  const rowOf = (life: Life): { runs: Run[]; isTurning: boolean } => rowAt(sceneOf(life), Date.now())
  let life = lives.get(surface)
  if (life === undefined) {
    const mine: Life = { props, pointer: null }
    life = mine
    lives.set(surface, mine)
    let last = ''
    let said = 'null'
    const agentsAt = (x: number, now: number): Card | null => {
      const scene = sceneOf(mine)
      const { agents } = rowAt(scene, now)
      return agents !== null && x >= agents.from && x < agents.to ? crewCard(scene.helpers, agents.from, scene.columns, now) : null
    }
    /** A click on the agents opens the panel with all about them. */
    const report = (isDown = false): void => {
      const now = Date.now()
      const { pointer } = mine
      const ofAgents = pointer === null ? null : agentsAt(pointer.x, now)
      const card = pointer === null || now - pointer.at >= CARD_MS ? null : (ofAgents ?? markCard(sceneOf(mine), pointer.x, now))
      const isClick = isDown && ofAgents !== null
      const key = JSON.stringify(card)
      if (key !== said || isClick) surface.post({ card, isClick })
      said = key
    }
    let stop: (() => void) | undefined
    const look = (): void => {
      const { runs, isTurning } = rowOf(mine)
      const row = JSON.stringify(runs)
      if (row !== last) surface.setState({ at: Date.now() })
      last = row
      if (isTurning && surface.isWindowFocused) stop ??= surface.every(WHEEL_MS, look)
      else {
        stop?.()
        stop = undefined
      }
    }
    surface.every(EVERY_MS, () => {
      look()
      report()
    })
    surface.onPointer(({ type, x, y, button }) => {
      mine.pointer = type === 'leave' || y !== 0 ? null : { x, at: Date.now() }
      report(type === 'down' && button === 'left')
    })
  } else life.props = props

  return (
    <Box height={1}>
      {rowOf(life).runs.map(({ text, color, dim, bold }) => (
        <Text {...(color !== undefined && { color })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
          {text}
        </Text>
      ))}
    </Box>
  )
}

export default Activity
