// The merged list: what the items read need, added up where they say the same thing, corrected by booklet.json's
// `lines`; and the words and checks that go with it. Pure, no host.

import type { BuildProblem, Need } from '@molda/sdk'
import { itemOf } from './ref'
import { litLines } from './stage'
import { DEFAULT_LIFT } from './types'
import type { Group, LineEntry, ListLine, Step, StepEntry } from './types'

const GROUPS: Group[] = ['buy', 'order', 'make']
const CORRECTABLE = ['group', 'count', 'unit', 'name', 'words', 'supplier'] as const

/** What one item read gave: the needs of the build `build`. */
export interface Gathered { item: string; build: number; needs: Need[] }

const info = (code: string, message: string): BuildProblem => ({ severity: 'info', code, message })
const warning = (code: string, message: string): BuildProblem => ({ severity: 'warning', code, message })

/** A line of one need. */
function lineOf(id: string, from: string, build: number, need: Need): ListLine {
  const line: ListLine = {
    id,
    group: need.group,
    count: need.count,
    name: need.name,
    for: [from],
    from: [{ item: from, key: need.key, build, count: need.count, ...(need.ref !== undefined ? { ref: need.ref } : {}) }]
  }
  if (need.unit !== undefined) line.unit = need.unit
  if (need.words !== undefined) line.words = need.words
  if (need.supplier !== undefined) line.supplier = need.supplier
  if (need.same !== undefined) line.same = need.same
  return line
}

/** Puts lines by group, the order inside a group kept. */
function byGroup(lines: ListLine[]): ListLine[] {
  return GROUPS.flatMap((group) => lines.filter((line) => line.group === group))
}

/**
 * The needs of the items read, as one list. Needs that say the same thing (`same`, group and unit) are one line with
 * their counts added; then each entry of the file corrects a line by its id, takes one off the list (`omit`), or, when
 * it matches no line and says what it is, is a line of its own.
 */
export function mergeLines(gathered: Gathered[], entries: LineEntry[]): { lines: ListLine[]; omitted: ListLine[]; problems: BuildProblem[] } {
  const problems: BuildProblem[] = []
  const lines: ListLine[] = []
  /** The lines of each `same`, the first being the one with the bare id. */
  const variants = new Map<string, ListLine[]>()

  for (const { item, build, needs } of gathered) {
    for (const need of needs) {
      if (need.same === undefined) {
        lines.push(lineOf(`${item}/${need.key}`, item, build, need))
        continue
      }
      const seen = variants.get(need.same) ?? []
      const match = seen.find((line) => line.group === need.group && line.unit === need.unit)
      if (match) {
        match.count += need.count
        if (!match.for.includes(item)) match.for.push(item)
        match.from.push({ item, key: need.key, build, count: need.count, ...(need.ref !== undefined ? { ref: need.ref } : {}) })
        continue
      }
      const id = seen.length === 0 ? need.same : `${need.same}#${seen.length + 1}`
      if (seen.length > 0) problems.push(warning('same', `${need.same} is said with another group or unit by ${item}: kept apart as ${id}`))
      const line = lineOf(id, item, build, need)
      seen.push(line)
      variants.set(need.same, seen)
      lines.push(line)
    }
  }

  const own: ListLine[] = []
  const omitted: ListLine[] = []
  const byId = new Map<string, ListLine>(lines.map((line) => [line.id, line]))
  entries.forEach((entry, index) => {
    const line = byId.get(entry.key)
    if (line) {
      const done: NonNullable<ListLine['corrected']> = []
      for (const field of CORRECTABLE) {
        const value = entry[field]
        if (value === undefined) continue
        if (field === 'unit' && value === '') delete line.unit
        else (line as unknown as Record<string, unknown>)[field] = value
        done.push(field)
      }
      if (done.length > 0 && !line.own) line.corrected = done
      if (entry.omit) omitted.push(line)
      return
    }
    if (entry.group !== undefined && entry.count !== undefined && entry.name !== undefined) {
      const made: ListLine = { id: entry.key, group: entry.group, count: entry.count, name: entry.name, for: [], from: [], own: true }
      if (entry.unit !== undefined && entry.unit !== '') made.unit = entry.unit
      if (entry.words !== undefined) made.words = entry.words
      if (entry.supplier !== undefined) made.supplier = entry.supplier
      own.push(made)
      byId.set(made.id, made)
      if (entry.omit) omitted.push(made)
      return
    }
    problems.push(info('line', `lines[${index}] corrects ${entry.key}, which no item needs now`))
  })

  const gone = new Set(omitted)
  return {
    lines: byGroup([...lines, ...own].filter((line) => !gone.has(line))),
    omitted: byGroup(omitted),
    problems
  }
}

/** What differs between two lists, by line id; no change against no earlier list. */
export function listChanges(before: ListLine[] | null, after: ListLine[]): { added: number; gone: number; counts: number } {
  if (before === null) return { added: 0, gone: 0, counts: 0 }
  const was = new Map(before.map((line) => [line.id, line.count]))
  const now = new Set(after.map((line) => line.id))
  let added = 0
  let counts = 0
  for (const line of after) {
    const count = was.get(line.id)
    if (count === undefined) added++
    else if (count !== line.count) counts++
  }
  return { added, gone: before.filter((line) => !now.has(line.id)).length, counts }
}

/** `2 new, 1 gone, 1 count changed`; '' when nothing changed. */
export function changeWords(c: { added: number; gone: number; counts: number }): string {
  const parts: string[] = []
  if (c.added > 0) parts.push(`${c.added} new`)
  if (c.gone > 0) parts.push(`${c.gone} gone`)
  if (c.counts > 0) parts.push(`${c.counts} ${c.counts === 1 ? 'count' : 'counts'} changed`)
  return parts.join(', ')
}

/** `1 step`, `5 steps`: the noun in the singular for exactly one. */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** A build's verdict: `5 steps, 23 things`, then the change after a semicolon when there is one. */
export function verdictOf(steps: number, things: number, change: string): string {
  const base = `${plural(steps, 'step')}, ${plural(things, 'thing')}`
  return change === '' ? base : `${base}; ${change}`
}

/**
 * The steps of the file as `Step`s, with the problems the build says: a place of an item that is not read, a use of a
 * line that is not in the list (dropped), a read item no step places, and a line no step lights.
 */
export function checkSteps(entries: StepEntry[], lines: ListLine[], reads: string[]): { steps: Step[]; problems: BuildProblem[] } {
  const problems: BuildProblem[] = []
  const byId = new Map(lines.map((line) => [line.id, line]))
  const readSet = new Set(reads)
  const placed = new Set<string>()

  const steps = entries.map((entry, index): Step => {
    const number = index + 1
    // A place of an item the booklet does not read is left out: the host refuses a stage that names an item it cannot draw.
    const places: string[] = []
    for (const place of entry.places ?? []) {
      if (readSet.has(itemOf(place))) {
        placed.add(itemOf(place))
        places.push(place)
      } else problems.push(warning('place', `Step ${number} places ${place}, which this booklet does not read: it is left out of the step`))
    }
    const uses: Step['uses'] = []
    for (const use of entry.uses ?? []) {
      const key = typeof use === 'string' ? use : use.line
      const line = byId.get(key)
      if (!line) {
        problems.push(warning('use', `Step ${number} uses ${key}, which is not in the list`))
        continue
      }
      uses.push({ line: key, count: typeof use === 'string' ? line.count : use.count })
    }
    const step: Step = { number, title: entry.title, words: entry.words ?? '', places: [...places], uses, lift: entry.lift ? [...entry.lift] : [...DEFAULT_LIFT] }
    if (entry.camera) step.camera = { position: [...entry.camera.position], target: [...entry.camera.target] }
    return step
  })

  if (steps.length === 0) {
    problems.push(info('steps', 'No steps yet'))
  } else {
    // Only an item with something to make is asked for a step: a bought part or a room has none, and may stay out of the stage.
    const makes = new Set(lines.filter((line) => line.group === 'make').flatMap((line) => line.from.map((f) => f.item)))
    for (const item of reads) if (makes.has(item) && !placed.has(item)) problems.push(warning('unplaced', `No step places ${item}`))
    // A line a step lights is used: what it uses, what it makes of an item it places whole, a line of a ref it places.
    const lit = new Set(steps.flatMap((step) => [...litLines(step, lines)]))
    for (const line of lines) if (!lit.has(line.id)) problems.push(info('unused', `No step uses ${line.name}`))
  }
  return { steps, problems }
}
