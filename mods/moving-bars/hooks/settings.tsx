// The settings tab of the panel. What most people change stands on top: the look,
// the theme, the place and a few more. A button opens the rest below that. It gets
// everything handed in and asks for nothing itself.

import type { ElementTable, RenderElement } from 'claude-code'

import type { Gauge, Saved } from '../types'
import { cellsIn } from './cells'
import { CHOICES, chosenIn, isOn, isSet, isSplit, isListHidden, isUnder, lookOf, picksOf, SETTINGS, themeOf } from './conf'
import type { Choice, Picks, Setting } from './conf'
import { THEME_NAMES } from './theme'

/** Two switches side by side need so much, and none needs more than its share of a wide panel. */
const TWO_WIDE = 34
const SWITCH_WIDE = 28

export type Turns = { more: (is: boolean) => void; choose: (key: string, value: string) => void; pick: (picks: Picks) => void; theme: (name: string) => void; undo: () => void; back: () => void }
/** `conf` is the file's text. `isMoving` says that bars can move on this surface. `hasWords` says that the status bar is there, and drawn here. `kinds` are the limits the account has, or null where nobody knows yet. */
type Shown = { isMore: boolean; conf: string; hasBlock: boolean; hasWords: boolean; isTerminal: boolean; isMoving: boolean; isPlain: boolean; kinds: readonly Gauge['kind'][] | null; modelName: string | null; saved: Saved; columns: number; turns: Turns }

const HEADS = [
  ['bar', 'Bars'],
  ['words', 'Beside and under them'],
  ['work', 'What Claude is doing'],
  ['chat', 'What this chat used'],
  ['news', 'News'],
] as const

export function settingsOf({ Box, Text, Button, Select }: Pick<ElementTable, 'Box' | 'Text' | 'Button' | 'Select'>, { isMore, conf, hasBlock, hasWords, isTerminal, isMoving, isPlain, kinds, modelName, saved, columns, turns }: Shown): RenderElement {
  const width = Math.max(1, columns - 2)
  const isBelow = isTerminal && hasWords && isUnder(conf)
  const isHere = (one: Setting): boolean => {
    const { where, key, kind, token } = one
    // Claude Code has its list of agents on every surface, wherever the bars are.
    if (key === 'subagent_rows') return !(isTerminal && isListHidden(conf, hasWords))
    if (key === 'bars_shine') return isMoving && !isPlain
    if (key === 'usage_forecast') return kinds?.length !== 0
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
  // What keeps a chat warm works without the row that tells of it.
  const isThere = ({ key, where }: Choice): boolean => (key === 'keep' ? true : key === 'colours' ? !isPlain : key === 'times' ? kinds?.length !== 0 : where === 'bar' || (isTerminal && hasWords && (key !== 'trouble' || isSet(conf, 'show_claude_status')) && (key !== 'folder' || isSet(conf, 'show_directory'))))
  const choiceOf = (choice: Choice): RenderElement => (
    <Select key={choice.key} label={choice.name} value={chosenIn(conf, choice)} options={choice.options.map(({ value, label }) => ({ value, label }))} onSelect={value => turns.choose(choice.key, value)} />
  )
  /** Side by side where there is room for the names, and a long one on a row of its own. */
  const switchesOf = (all: readonly Setting[]): RenderElement[] => {
    const cell = Math.min(SWITCH_WIDE, Math.floor(width / each))
    const rows: Setting[][] = []
    let isFull = true
    for (const one of all) {
      const isLong = cellsIn(one.name) + 3 > cell
      if (isFull || isLong || rows.at(-1)!.length === each) rows.push([one])
      else rows.at(-1)!.push(one)
      isFull = isLong
    }
    return rows.map(row => (
      <Box>
        {row.map(one => (
          <Box width={row.length === 1 ? width : cell}>{switchOf(one)}</Box>
        ))}
      </Box>
    ))
  }
  const notesOf = (all: readonly (Setting | Choice)[]): RenderElement[] => all.flatMap(({ name, note }) => (note === undefined ? [] : [<Text dimColor>{`${name}: ${note}`}</Text>]))
  const basics = SETTINGS.filter(one => one.isBasic && isHere(one))
  const sections = !isMore ? [] : HEADS.map(([where, title]) => {
    const all = SETTINGS.filter(one => one.where === where && !one.isBasic && isHere(one))
    if (all.length === 0) return null
    return (
      <Box flexDirection="column">
        <Text bold>{where === 'words' && isBelow ? 'The words around them' : title}</Text>
        {switchesOf(all)}
        {CHOICES.filter(choice => choice.where === where && !choice.isBasic && isThere(choice)).map(choiceOf)}
        {notesOf(all)}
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
            options={[{ value: 'usual', label: 'Usual' }, { value: 'simple', label: 'Simple' }, { value: 'full', label: 'Full' }, ...(look === 'own' ? [{ value: 'own', label: 'My own' }] : [])]}
            onSelect={value => {
              if (value === 'usual' || value === 'simple' || value === 'full') turns.pick(picksOf(value))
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
        {CHOICES.filter(choice => choice.isBasic && isThere(choice)).map(choiceOf)}
        {isBelow && <Text dimColor>No cards or clicks under the box. /bars panel opens this.</Text>}
      </Box>
      <Box flexDirection="column">
        {switchesOf(basics)}
        {notesOf([...basics, ...CHOICES.filter(choice => choice.isBasic && isThere(choice))])}
      </Box>
      <Box>
        <Button key="more" onPress={() => turns.more(!isMore)}>
          {isMore ? 'Fewer settings' : 'More settings'}
        </Button>
      </Box>
      {sections}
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
