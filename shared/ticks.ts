// The ticks: what the person has in hand. A tick holds the count its line had; a line that has grown is no longer ticked.

import type { ListLine, Ticks } from './types'

export interface TickState { ticked: boolean; had?: number }

/** A line's count with its unit: `4`, `400 g`. */
export const countWords = (line: Pick<ListLine, 'count' | 'unit'>): string => (line.unit ? `${line.count} ${line.unit}` : String(line.count))

/** Ticked only while the tick covers the line's count; `had` is what an older tick covered. */
export function tickOf(line: ListLine, ticks: Ticks): TickState {
  // Only an own entry is a tick: `constructor` and the like are an object's own, not a line's.
  const tick = Object.hasOwn(ticks, line.id) ? ticks[line.id] : undefined
  if (!tick) return { ticked: false }
  if (tick.count >= line.count) return { ticked: true }
  return { ticked: false, had: tick.count }
}

/** `had 2, needs 4` for a tick that fell behind its line; '' for any other. */
export function tickWords(line: ListLine, t: TickState): string {
  return t.ticked || t.had === undefined ? '' : `had ${t.had}, needs ${countWords(line)}`
}

/** How many of the lines are in hand. A tick whose line is not in `lines` counts for nothing. */
export function inHand(lines: ListLine[], ticks: Ticks): { have: number; of: number } {
  return { have: lines.filter((line) => tickOf(line, ticks).ticked).length, of: lines.length }
}

/** The line of the item's card on the Map. */
export function cardLineOf(h: { have: number; of: number }): string {
  return h.of === 0 ? 'Nothing needed yet' : `${h.have} of ${h.of} in hand`
}
