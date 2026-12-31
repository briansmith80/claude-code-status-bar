// The settings tab of the panel: a look, a theme and a switch for each part. It
// gets everything handed in and asks for nothing itself.

import type { ElementTable, RenderElement } from 'claude-code'

import type { Gauge, Saved } from '../types'
import { isOn, isSplit, isListHidden, isUnder, lookOf, picksOf, SETTINGS, themeOf } from './conf'
import type { Picks, Setting } from './conf'
import { THEME_NAMES } from './theme'

/** Two switches side by side need so much, and none needs more than its share of a wide panel. */
const TWO_WIDE = 34
const SWITCH_WIDE = 28

export type Turns = { pick: (picks: Picks) => void; theme: (name: string) => void; undo: () => void; back: () => void }
/** `conf` is the file's text. `isMoving` says that bars can move on this surface. `hasWords` says that the status bar is there, and drawn here. `kinds` are the limits the account has, or null where nobody knows yet. */
type Shown = { conf: string; hasBlock: boolean; hasWords: boolean; isTerminal: boolean; isMoving: boolean; isPlain: boolean; kinds: readonly Gauge['kind'][] | null; modelName: string | null; saved: Saved; columns: number; turns: Turns }

const HEADS = [
  ['bar', 'Bars'],
  ['words', 'Beside and under them'],
  ['work', 'What Claude is doing'],
  ['chat', 'What this chat used'],
] as const

export function settingsOf({ Box, Text, Button, Select }: Pick<ElementTable, 'Box' | 'Text' | 'Button' | 'Select'>, { conf, hasBlock, hasWords, isTerminal, isMoving, isPlain, kinds, modelName, saved, columns, turns }: Shown): RenderElement {
  const width = Math.max(1, columns - 2)
  const isBelow = isTerminal && hasWords && isUnder(conf)
  const isHere = (one: Setting): boolean => {
    const { where, key, kind, token } = one
    // Claude Code has its list of agents on every surface, wherever the bars are.
    if (key === 'subagent_rows') return !(isTerminal && isListHidden(conf, hasWords))
    if (key === 'bars_shine') return isMoving && !isPlain
    // Under the message box the status bar draws its own words, and this one is about the words above it.
    if (isBelow && token === undefined && where === 'work') return false
    // A limit that the account doesn't have needs no switch. Of the one for a model nothing is known while it is switched off.
    if (kind === 'five_hour' || kind === 'seven_day') return kinds === null || kinds.includes(kind)
    if (kind === 'model_week') return kinds?.length !== 0 && (modelName !== null || !isOn(conf, one))
    // Elsewhere there is nothing but the bars and the panel, which only knows the cost there.
    return where === 'bar' || key === 'show_cost' || (isTerminal && (where === 'work' || hasWords))
  }
  const look = lookOf(conf)
  const each = width >= TWO_WIDE ? Math.max(2, Math.min(4, Math.floor(width / SWITCH_WIDE))) : 1

  const switchOf = (one: Setting): RenderElement => {
    const is = isOn(conf, one)
    return (
      <Button key={one.key} plain onPress={() => turns.pick({ [one.key]: !is })}>
        <Text {...(is ? !isPlain && { color: 'success' } : { dimColor: true })}>{is ? '●' : '○'}</Text>
        <Text wrap="truncate-end" {...(!is && { dimColor: true })}>{` ${one.kind === 'model_week' && modelName !== null ? `${modelName} weekly` : isBelow && one.key === 'show_chat_above' ? 'Also in the status bar' : one.name}`}</Text>
      </Button>
    )
  }
  const sections = HEADS.map(([where, title]) => {
    const all = SETTINGS.filter(one => one.where === where && isHere(one))
    if (all.length === 0) return null
    const rows = Array.from({ length: Math.ceil(all.length / each) }, (_, i) => all.slice(i * each, (i + 1) * each))
    return (
      <Box flexDirection="column">
        <Text bold>{where === 'words' && isBelow ? 'The words around them' : title}</Text>
        {rows.map(row => (
          <Box>
            {row.map(one => (
              <Box width={row.length === 1 ? width : Math.min(SWITCH_WIDE, Math.floor(width / each))}>{switchOf(one)}</Box>
            ))}
          </Box>
        ))}
      </Box>
    )
  })

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        {isTerminal && hasWords && (
          <Select
            key="look"
            label="Look"
            value={look}
            options={[{ value: 'simple', label: 'Simple' }, { value: 'full', label: 'Full' }, ...(look === 'own' ? [{ value: 'own', label: 'My own' }] : [])]}
            onSelect={value => {
              if (value === 'simple' || value === 'full') turns.pick(picksOf(value))
            }}
          />
        )}
        {!isPlain && <Select key="theme" label="Theme" value={themeOf(conf)} options={THEME_NAMES.map(value => ({ value }))} onSelect={turns.theme} />}
        {isTerminal && hasWords && (
          <Select
            key="where"
            label="Where"
            value={isBelow ? 'under' : isSplit(conf) ? 'split' : 'above'}
            options={[{ value: 'above', label: 'Above the box (new mod)' }, { value: 'split', label: 'Split (above and under)' }, { value: 'under', label: 'Under the box (legacy bar)' }]}
            onSelect={value => turns.pick(value === 'under' ? { bars_under: true } : { bars_under: false, words_under: value === 'split' })}
          />
        )}
        {isBelow && <Text dimColor>No cards or clicks under the box. /bars panel opens this.</Text>}
      </Box>
      {sections}
      {isTerminal && hasWords && <Text dimColor>Claude status shows only when Claude has trouble. It asks status.claude.com.</Text>}
      {saved !== null && <Text {...(saved.isAlarm ? { color: 'error' } : { dimColor: true })}>{saved.text}</Text>}
      {(hasBlock || (saved !== null && saved.undo !== null)) && (
        <Box gap={2}>
          {saved !== null && saved.undo !== null && (
            <Button key="undo" onPress={turns.undo}>
              Undo
            </Button>
          )}
          {hasBlock && (
            <Button key="back" onPress={turns.back}>
              Put my old settings back
            </Button>
          )}
        </Box>
      )}
      <Text dimColor>These are the status bar's settings, so they count in all your chats.</Text>
    </Box>
  )
}
