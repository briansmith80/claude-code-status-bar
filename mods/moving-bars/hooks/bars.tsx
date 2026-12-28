import type { ClientModule } from 'claude-code'

import { FRAME_HIGH } from './frame'
import { begin, cardAt, keepUp, step } from './motion'
import type { Drawn, Life, Props } from './motion'
import type { Run } from './cells'
import { MARKER } from './smooth'

/** Beside the surface, as the state in it is only what was drawn last. */
const lives = new WeakMap<object, Life>()

const Bars: ClientModule<Props, Drawn> = (props, surface) => {
  // It only moves for someone who looks, and who didn't ask for less motion.
  const stepOf = (life: Life): ReturnType<typeof step> =>
    step(life, surface.columns || life.props.columns, life.props.isStill || surface.isMotionReduced || !surface.isWindowFocused, Date.now())
  const { Box, Text } = surface.elements
  const known = lives.get(surface)
  if (known === undefined) {
    const life = begin(props, Date.now())
    let last = ''
    let said = ''
    /** Where nobody tells when a window loses the focus, it looks as if it always had it. */
    let isTelling = false
    lives.set(surface, life)
    // What the hooks module can't know: a click, whether anybody looks at this window, and the words of the card, which it draws as there is no room here.
    const report = (isDown = false): void => {
      isTelling ||= !surface.isWindowFocused
      const card = cardAt(life, surface.columns || life.props.columns, Date.now())
      // A card shows for as long as the mouse was just here.
      const isWatched = !surface.isWindowFocused ? false : isTelling || card !== null ? true : null
      const key = JSON.stringify([card, isWatched])
      const isClick = isDown && card !== null
      if (key !== said || isClick) surface.post({ card, isClick, isWatched })
      said = key
    }
    const look = (): boolean => {
      report()
      const { drawn, isMoving } = stepOf(life)
      const key = JSON.stringify(drawn)
      if (key !== last) surface.setState(drawn)
      last = key
      return isMoving
    }
    keepUp((ms, fn) => surface.every(ms, fn), look)
    surface.onPointer(({ type, x, y, button }) => {
      life.pointer = type === 'leave' || y < 0 || y >= (life.props.isFramed ? FRAME_HIGH : 1) ? null : { x, at: Date.now() }
      if (type === 'down' && button === 'left') report(true)
      look()
    })
  } else known.props = props

  const last: Drawn = surface.state ?? { runs: [], boxes: [] }
  // The frame comes and goes with the height, and the next look may be a second away.
  const { runs, rows, boxes } = known !== undefined && (last.rows !== undefined) !== props.isFramed ? stepOf(known).drawn : last
  if (!props.isSmooth) {
    const row = (some: Run[]) => (
      <Box height={1}>
        {some.map(({ text, color, back, dim, bold }) => (
          <Text {...(color !== undefined && { color })} {...(back !== undefined && { backgroundColor: back })} {...(dim && { dimColor: true })} {...(bold && { bold: true })}>
            {text}
          </Text>
        ))}
      </Box>
    )
    return rows === undefined ? row(runs) : <Box flexDirection="column">{rows.map(row)}</Box>
  }

  return (
    <Box height={1} width="100%">
      {boxes.flatMap(({ left, track, width, slices, marker, name, isPointed, percent, note, isOver, isHigh }) => [
        <Box position="absolute" left={left}>
          <Text {...(isPointed ? { bold: true } : { dimColor: true })}>{name}</Text>
        </Box>,
        <Box position="absolute" left={track} top={0.25} width={width} height={0.5} backgroundColor="promptBorder" />,
        ...slices.map(slice => <Box position="absolute" left={track + slice.left} top={0.25} width={slice.width} height={0.5} backgroundColor={slice.color} />),
        ...(marker === null ? [] : [<Box position="absolute" left={track + marker} top={0.05} width={MARKER} height={0.9} backgroundColor={props.look.theme.pace} />]),
        <Box position="absolute" left={track + width + 1}>
          <Text tabular {...(isHigh && { color: 'error', bold: true })}>
            {percent.padStart(4)}
          </Text>
          {note !== null && <Text tabular {...(isOver ? { color: 'error', bold: true } : { dimColor: true })}>{` ${note}`}</Text>}
        </Box>,
      ])}
    </Box>
  )
}

export default Bars
