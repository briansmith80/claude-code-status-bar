// The agents at work for this chat: the card over their place in the row, and
// the panel's own tab about them. Everything is handed in.

import type { ElementTable, RenderElement } from 'claude-code'

import type { Card, Helper } from '../types'
import { ENDS, isAtWork, lasted } from './busy'
import { WORDS_WIDE } from './card'
import { cellsIn, cutTo } from './cells'
import { size } from './reading'

/** `Explore · Haiku`: what kind it is and what it runs on, as far as anybody knows. */
const kindOf = ({ type, model }: Helper): string => [type, model].filter(one => one !== undefined && one !== '').join(' · ')
/** `75k of 200k tokens · $0.03`. */
const usedBy = ({ tokens = 0, window = 0, usd = null }: Helper): string =>
  [tokens > 0 ? `${size(tokens)}${window > 0 ? ` of ${size(window)}` : ''} tokens` : '', usd !== null && usd > 0 ? (usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`) : ''].filter(one => one !== '').join(' · ')
/** Its own words are cut there: they are the model's, and may be long. */
const SAYS_WIDE = 160
/** What it does right now, where that is more than what it was started for. */
const doingOf = ({ doing = '', about }: Helper): string => (doing === about ? '' : cutTo(doing, SAYS_WIDE))

/** How long it has worked, or how it ended. */
function stateOf({ status, at }: Helper, now: number): string {
  const end = ENDS.find(([is]) => is === status)?.[1]
  return end !== undefined ? `${end[0]!.toUpperCase()}${end.slice(1)}` : status === 'waiting' ? 'Waiting' : lasted(Math.max(0, now - at))
}

/** So many of them have a line each in the card. */
const LINES = 4

/** What the card says while the pointer rests on the agents in the row, which start in the column `left` of so many. */
export function crewCard(all: readonly Helper[], left: number, columns: number, now: number): Card | null {
  const working = all.filter(isAtWork)
  const list = working.length > 0 ? working : all.filter(({ ended }) => ended !== undefined)
  const [first] = list
  if (first === undefined) return null
  const line = (text: string): { text: string; isAlarm: boolean } => ({ text: cutTo(text, WORDS_WIDE), isAlarm: false })
  const time = (one: Helper): string => stateOf(one, now)
  const pair = (name: string, value: string): string => {
    const short = cutTo(name, WORDS_WIDE - cellsIn(value) - 2)
    return `${short}${' '.repeat(WORDS_WIDE - cellsIn(short) - cellsIn(value))}${value}`
  }
  const more = line('Click for more')
  if (list.length === 1) {
    const of = time(first)
    return { title: cutTo(first.about, WORDS_WIDE - cellsIn(of) - 2), percent: of, isHigh: false, lines: [...[isAtWork(first) ? doingOf(first) : '', kindOf(first), usedBy(first)].filter(text => text !== '').map(line), more], note: null, bonus: null, left, columns }
  }
  const shown = list.slice(0, list.length > LINES ? LINES - 1 : LINES)
  return { title: `${list.length} agents`, percent: '', isHigh: false, lines: [...shown.map(one => line(pair(one.about, time(one)))), ...(list.length > shown.length ? [line(`and ${list.length - shown.length} more`)] : []), more], note: null, bonus: null, left, columns }
}

type Shown = { agents: readonly Helper[]; viewed: string | null; now: number; columns: number; open: (id: string) => void; back: () => void }
/** The panel's tab: those at work first, and then those that are over, for as long as Claude Code knows of them. */
export function crewOf({ Box, Text, Button }: Pick<ElementTable, 'Box' | 'Text' | 'Button'>, { agents, viewed, now, columns, open, back }: Shown): RenderElement {
  const width = Math.max(1, Math.min(60, columns - 2))
  const one = (agent: Helper, i: number): RenderElement => {
    const { id, about, status } = agent
    const isDone = !isAtWork(agent)
    return (
      <Box key={`agent-${id ?? i}`} flexDirection="column">
        <Box width={width} justifyContent="space-between" gap={2}>
          <Text bold wrap="truncate-end">
            {about}
          </Text>
          <Text {...(status === 'completed' ? { color: 'success' as const } : isDone ? { color: 'error' as const } : {})}>{stateOf(agent, now)}</Text>
        </Box>
        {!isDone && doingOf(agent) !== '' && <Text>{doingOf(agent)}</Text>}
        {[kindOf(agent), usedBy(agent)].filter(text => text !== '').map(text => (
          <Text dimColor>{text}</Text>
        ))}
        {id !== undefined && (
          <Box>
            {viewed === id ? (
              <Button key="agent-back" variant="primary" onPress={back}>
                Back to the main chat
              </Button>
            ) : (
              <Button key={`open-${id}`} onPress={() => open(id)}>
                Open its chat
              </Button>
            )}
          </Box>
        )}
      </Box>
    )
  }
  const isKnown = agents.some(({ id }) => id === viewed)
  return (
    <Box flexDirection="column" gap={1}>
      {viewed !== null && <Text color="warning">You are looking at an agent's chat. What you type now goes to that agent.</Text>}
      {viewed !== null && !isKnown && (
        <Box>
          <Button key="agent-back" variant="primary" onPress={back}>
            Back to the main chat
          </Button>
        </Box>
      )}
      {agents.length === 0 && <Text dimColor>No agents at work. When Claude starts one, it shows here.</Text>}
      {[...agents.filter(isAtWork), ...agents.filter(agent => !isAtWork(agent))].map(one)}
    </Box>
  )
}
