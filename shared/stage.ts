// What a step shows: the staged Assembly for step n, and which lines of the list the step lights.

import type { Stage, StageLabel } from '@molda/sdk'
import { itemOf } from './ref'
import type { ListLine, Step } from './types'

// The host's limits of a stage (`stageProblem`): a stage past them is refused whole, so what is past them is left off.
const MOST_ITEMS = 200
const MOST_REFS = 500
const MOST_LABELS = 50
const LABEL_TEXT = 60
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/gu

/** A label's text on one line, cut to the host's length. */
const cut = (text: string): string => {
  const one = text.replace(CONTROL, ' ')
  return one.length <= LABEL_TEXT ? one : `${one.slice(0, LABEL_TEXT - 1)}…`
}

/** The Assembly as it stands at step `index` (0-based): all that was placed so far, the step's own lifted and lit. */
export function stageFor(steps: Step[], index: number, lines: ListLine[]): Stage {
  const upTo = steps.slice(0, index + 1)
  const step = steps[index]
  const items = [...new Set(upTo.flatMap((s) => s.places.map(itemOf)))].slice(0, MOST_ITEMS)
  const drawn = new Set(items)
  const placedRefs = new Set(upTo.flatMap((s) => s.places))
  const hidden = [
    ...new Set(
      steps
        .slice(index + 1)
        .flatMap((s) => s.places)
        .filter((place) => place.includes('/') && drawn.has(itemOf(place)) && !placedRefs.has(place))
    )
  ].slice(0, MOST_REFS)
  // What the step places of an item past the cap is not drawn, so it is not lifted, lit or labelled either.
  const places = step ? [...new Set(step.places)].filter((place) => drawn.has(itemOf(place))) : []
  const moves: Record<string, [number, number, number]> = {}
  for (const place of places) moves[place] = [...step!.lift]
  const makes = lines.filter((line) => line.group === 'make')
  const labels: StageLabel[] = places.slice(0, MOST_LABELS).map((place) => {
    const item = itemOf(place)
    const isRef = place.includes('/')
    const made = makes.find((line) => line.from.some((f) => f.item === item && (!isRef || f.ref === place)))
    return { ref: place, text: cut(made ? made.name : place.split('/').pop()!) }
  })
  return { items, hidden, moves, emphasis: places, labels }
}

/** The ids of the lines a step is about: what it uses, what it makes of an item it places whole, and lines of a ref it places. */
export function litLines(step: Step, lines: ListLine[]): Set<string> {
  const lit = new Set(step.uses.map((use) => use.line))
  const whole = new Set(step.places.filter((place) => !place.includes('/')))
  const refs = new Set(step.places.filter((place) => place.includes('/')))
  for (const line of lines) {
    if (line.group === 'make' && line.from.some((f) => whole.has(f.item))) lit.add(line.id)
    if (line.from.some((f) => f.ref !== undefined && refs.has(f.ref))) lit.add(line.id)
  }
  return lit
}
