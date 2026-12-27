import type { ClientModule } from 'claude-code'

import type { Limit } from '../types'
import { rowOf } from './cells'
import type { Run } from './cells'
import { demoAt } from './demo'
import { boxesOf, MARKER } from './smooth'
import type { Smooth } from './smooth'
import type { Look } from './theme'
import { viewOf } from './view'
import type { Bar, Scene } from './view'

/** `isSmooth` where parts of a cell can be drawn, `isPlain` where there are no colours. */
type Props = { limits: Limit[]; demoFrom: number; isWorking: boolean; columns: number; look: Look; isSmooth: boolean; isPlain: boolean; isStill: boolean }
type Drawn = { runs: Run[]; boxes: Smooth[] }

const FRAME_MS = 40
/** Where nothing moves, only the countdown can change: one look a second. */
const RESTS = 25
/** How fast the fill goes to a new value. */
const EASE_MS = 420

type Life = { props: Props; shown: Map<string, number>; last: number; drawn: string; isMoving: boolean }
/** Kept beside the surface, as the state in it is only what was drawn last. */
const lives = new WeakMap<object, Life>()

/** Moves everything on to now, and says what there is to draw. */
function step(life: Life, columns: number, isStill: boolean, now: number): Drawn {
  const { props, shown } = life
  const demo = demoAt(now - props.demoFrom, now)
  const isWorking = demo?.isWorking ?? props.isWorking
  const by = isStill ? 1 : 1 - Math.exp(-Math.max(0, Math.min(250, now - life.last)) / EASE_MS)
  life.last = now
  life.isMoving = demo !== null || isWorking

  const bars = (demo?.limits ?? props.limits).flatMap((limit): Bar[] => {
    if (limit.resetAt <= now) return []
    const from = shown.get(limit.kind) ?? 0
    const to = Math.abs(limit.used - from) < 0.05 ? limit.used : from + (limit.used - from) * by
    shown.set(limit.kind, to)
    if (to !== limit.used) life.isMoving = true
    return [{ limit, shown: to }]
  })
  const scene: Scene = { bars, columns, now, t: now, isWorking, isStill, look: props.look }
  if (bars.some(bar => ((view): boolean => view.isOver || view.isHigh)(viewOf(bar, 1, scene)))) life.isMoving = true

  return props.isSmooth ? { runs: [], boxes: boxesOf(scene) } : { runs: rowOf(scene, props.isPlain), boxes: [] }
}

const Pulse: ClientModule<Props, Drawn> = (props, surface) => {
  const { Box, Text } = surface.elements
  const known = lives.get(surface)
  if (known === undefined) {
    const life: Life = { props, shown: new Map(), last: Date.now(), drawn: '', isMoving: true }
    lives.set(surface, life)
    let frames = -1
    surface.every(FRAME_MS, () => {
      frames = (frames + 1) % RESTS
      // It only moves for someone who looks, and who didn't ask for less motion.
      const isStill = life.props.isStill || surface.isMotionReduced || !surface.isWindowFocused
      if ((isStill || !life.isMoving) && frames !== 0) return
      const drawn = step(life, surface.columns || life.props.columns, isStill, Date.now())
      const key = JSON.stringify(drawn)
      if (key === life.drawn) return
      life.drawn = key
      surface.setState(drawn)
    })
  } else {
    known.props = props
    known.isMoving = true
  }

  const { runs, boxes } = surface.state ?? { runs: [], boxes: [] }
  if (!props.isSmooth) {
    return (
      <Box height={1}>
        {runs.map(({ text, color, back, dim, bold }) => (
          <Text {...(color !== undefined && { color })} {...(back !== undefined && { backgroundColor: back })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
            {text}
          </Text>
        ))}
      </Box>
    )
  }

  return (
    <Box height={1} width="100%">
      {boxes.flatMap(({ left, width, slices, marker, name, percent, time, isOver, isHigh }) => [
        <Box position="absolute" left={left}>
          <Text dimColor>{name}</Text>
        </Box>,
        <Box position="absolute" left={left + 3} top={0.25} width={width} height={0.5} backgroundColor="promptBorder" />,
        ...slices.map(slice => <Box position="absolute" left={left + 3 + slice.left} top={0.25} width={slice.width} height={0.5} backgroundColor={slice.color} />),
        <Box position="absolute" left={left + 3 + marker} top={0.05} width={MARKER} height={0.9} backgroundColor={props.look.theme.pace} />,
        <Box position="absolute" left={left + 4 + width}>
          <Text tabular {...(isHigh && { color: 'error', bold: true })}>
            {percent.padStart(4)}
          </Text>
          <Text tabular {...(isOver ? { color: 'error', bold: true } : { dimColor: true })}>{` ${time}`}</Text>
        </Box>,
      ])}
    </Box>
  )
}

export default Pulse
