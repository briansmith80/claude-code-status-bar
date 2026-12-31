// The panel beside the chat: all there is to tell about the context and the
// limits, and a button to compact. It gets everything handed in and asks for
// nothing itself.

import type { ElementTable, RenderElement } from 'claude-code'

import type { Compacting, Filling, Gauge, Promo } from '../types'
import { wordsOf } from './card'
import { barOf } from './cells'
import { bonusOf } from './promo'
import { readingOf, size } from './reading'
import type { Look } from './theme'
import { viewOf } from './view'
import type { Chat } from './words'

/** So wide it wants to be beside the chat, and so many rows above the message box, where there is no room beside it. */
export const PANEL_WIDE = 48
export const PANEL_ROWS = 24
/** A longer line than this is hard to follow from its name to its number. */
const MOST = 60
/** The longest line after a part's name, and the room for the names. */
const STROKE = 10
const NAME = 24

/** The two sides of the panel. */
export function tabsOf({ Box, Button }: Pick<ElementTable, 'Box' | 'Button'>, now: 'usage' | 'settings', go: (to: 'usage' | 'settings') => void): RenderElement {
  return (
    <Box gap={3}>
      {([['usage', 'Usage'], ['settings', 'Settings']] as const).map(([side, name]) => (
        <Button key={`tab-${side}`} plain {...(side !== now && { dimColor: true })} onPress={() => go(side)}>
          {name}
        </Button>
      ))}
    </Box>
  )
}

export type Presses = { ask: () => void; go: () => void; leave: () => void }
type Shown = { gauges: readonly Gauge[]; promo: Promo | null; filling: Filling | null; chat: Chat; compacting: Compacting; look: Look; isPlain: boolean; now: number; columns: number; isTerminal: boolean; presses: Presses }

export function panelOf({ Box, Text, Button }: Pick<ElementTable, 'Box' | 'Text' | 'Button'>, { gauges, promo, filling, chat, compacting, look, isPlain, now, columns, isTerminal, presses }: Shown): RenderElement {
  // One blank on each side, off the edge of the chat.
  const width = Math.max(1, Math.min(MOST, columns - 2))

  const level = (gauge: Gauge): RenderElement => {
    const reading = readingOf(gauge, now, look.says)
    const used = reading.used ?? 0
    const view = viewOf({ kind: gauge.kind, reading, shown: used, beat: 0, shine: null }, width, true, { bars: [], columns: width, t: 0, isStill: true, look })
    if (!isTerminal)
      return (
        <Box width="100%" height={0.3} backgroundColor="promptBorder">
          <Box width={`${Math.round(used)}%`} height={0.3} backgroundColor={view.colorAt(Math.max(0, Math.ceil(view.filled) - 1))} />
        </Box>
      )
    return (
      <Box height={1}>
        {barOf(view, width, look.theme.pace, isPlain).map(({ text, color, back, bold }) => (
          <Text {...(color !== undefined && { color })} {...(back !== undefined && { backgroundColor: back })} {...(bold && { bold: true })}>
            {text}
          </Text>
        ))}
      </Box>
    )
  }

  const parts = filling?.parts ?? []
  const biggest = Math.max(1, ...parts.map(({ tokens }) => tokens))
  const filled = (
    <Box flexDirection="column" marginTop={1}>
      <Text bold>What fills it, about</Text>
      {parts.map(({ name, tokens, color }) => (
        <Box width={width}>
          <Box width={NAME}>
            <Text wrap="truncate-end">{name}</Text>
          </Box>
          <Box width={STROKE + 1}>
            <Text {...(!isPlain && { color })}>{'━'.repeat(Math.max(1, Math.round((tokens / biggest) * STROKE)))}</Text>
          </Box>
          <Text>{tokens < 1000 ? '<1k' : size(tokens)}</Text>
        </Box>
      ))}
    </Box>
  )

  // Once for both limits.
  const bonus = gauges.some(({ kind }) => kind !== 'context') ? bonusOf(promo, now) : null
  const sections = gauges.map(gauge => {
    const { title, percent, isHigh, lines, note } = wordsOf(gauge, now, null, look.says)
    return (
      <Box flexDirection="column">
        <Box width={width} justifyContent="space-between">
          <Text bold>{title}</Text>
          <Text bold {...(isHigh && { color: 'error' })}>
            {percent}
          </Text>
        </Box>
        {level(gauge)}
        {lines.map(({ text, isAlarm }) => (
          <Text {...(isAlarm && { color: 'error' })}>{text}</Text>
        ))}
        {note !== null && <Text>{note}</Text>}
        {gauge.kind === 'context' && gauge.tokens !== null && parts.length > 0 && filled}
      </Box>
    )
  })

  const button =
    compacting === 'sure' ? (
      <Box flexDirection="column">
        <Text>Compact this chat? Claude then only remembers a short summary of it. You can't undo that.</Text>
        <Box gap={2} marginTop={1}>
          <Button key="compact-yes" variant="primary" onPress={presses.go}>
            Yes, compact
          </Button>
          <Button key="compact-no" onPress={presses.leave}>
            No
          </Button>
        </Box>
      </Box>
    ) : compacting === 'runs' ? (
      <Text>Compacting. This can take a minute.</Text>
    ) : (
      <Box flexDirection="column">
        {compacting !== null && <Text {...(compacting.isAlarm && { color: 'error' })}>{compacting.text}</Text>}
        <Box>
          <Button key="compact" onPress={presses.ask}>
            Compact now
          </Button>
        </Box>
      </Box>
    )

  const cost = typeof filling?.usd === 'number' ? `$${filling.usd.toFixed(2)}` : chat.cost
  const told = ([['Open for', chat.time], ['Cost per hour, breaks too', chat.rate], ['Last answer', chat.out && `${chat.out} tokens`]] as const).filter(([, value]) => value !== null)

  return (
    <Box flexDirection="column" gap={1}>
      {sections.length === 0 && <Text dimColor>Nothing to show yet. Ask Claude something first.</Text>}
      {sections}
      {bonus !== null && <Text color="success">{bonus}</Text>}
      {(cost !== null || told.length > 0) && (
        <Box flexDirection="column">
          <Box width={width} justifyContent="space-between">
            <Text bold>This chat so far</Text>
            <Text bold>{cost ?? ''}</Text>
          </Box>
          {told.map(([name, value]) => (
            <Box width={width} justifyContent="space-between">
              <Text>{name}</Text>
              <Text>{value}</Text>
            </Box>
          ))}
          {cost !== null && <Text dimColor>At API prices. It is not your bill.</Text>}
        </Box>
      )}
      {gauges.some(one => one.kind === 'context' && one.tokens !== null) || compacting !== null ? button : null}
    </Box>
  )
}
