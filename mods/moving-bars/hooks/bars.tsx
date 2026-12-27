import type { ClientModule } from 'claude-code'

import { begin, step } from './motion'
import type { Drawn, Life, Props } from './motion'
import { MARKER } from './smooth'

/** About sixteen a second. Fewer, or fewer colours, made no difference to the load that could be measured. */
const FRAME_MS = 60
/** At rest only the countdown can change, so there is one look a second and no other timer. */
const REST_MS = 1000
/** Beside the surface, as the state in it is only what was drawn last. */
const lives = new WeakMap<object, Life>()

const Bars: ClientModule<Props, Drawn> = (props, surface) => {
  const { Box, Text } = surface.elements
  const known = lives.get(surface)
  if (known === undefined) {
    const life = begin(props, Date.now())
    let last = ''
    lives.set(surface, life)
    let stopFast: (() => void) | undefined
    const look = (): void => {
      // It only moves for someone who looks, and who didn't ask for less motion.
      const isStill = life.props.isStill || surface.isMotionReduced || !surface.isWindowFocused
      const { drawn, isMoving } = step(life, surface.columns || life.props.columns, isStill, Date.now())
      if (isMoving) stopFast ??= surface.every(FRAME_MS, look)
      else {
        stopFast?.()
        stopFast = undefined
      }
      const key = JSON.stringify(drawn)
      if (key === last) return
      last = key
      surface.setState(drawn)
    }
    surface.every(REST_MS, look)
    stopFast = surface.every(FRAME_MS, look)
  } else known.props = props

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
      {boxes.flatMap(({ left, track, width, slices, marker, name, percent, note, isOver, isHigh }) => [
        <Box position="absolute" left={left}>
          <Text dimColor>{name}</Text>
        </Box>,
        <Box position="absolute" left={track} top={0.25} width={width} height={0.5} backgroundColor="promptBorder" />,
        ...slices.map(slice => <Box position="absolute" left={track + slice.left} top={0.25} width={slice.width} height={0.5} backgroundColor={slice.color} />),
        ...(marker === null ? [] : [<Box position="absolute" left={track + marker} top={0.05} width={MARKER} height={0.9} backgroundColor={props.look.theme.pace} />]),
        <Box position="absolute" left={track + width + 1}>
          <Text tabular {...(isHigh && { color: 'error', bold: true })}>
            {percent.padStart(4)}
          </Text>
          <Text tabular {...(isOver ? { color: 'error', bold: true } : { dimColor: true })}>{` ${note}`}</Text>
        </Box>,
      ])}
    </Box>
  )
}

export default Bars
