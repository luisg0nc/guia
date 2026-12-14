// The person's changes to booklet.json, made on the page: each one is a small description of what changed, applied to the
// file as parsed, so that a key the person did not touch, and the order of keys, stay as they were.

import type { StageCamera } from '@molda/sdk'
import { z } from 'zod'
import type { Group, LineEntry } from './types'

export type Edit =
  | { op: 'step'; index: number; title: string; words: string }
  | { op: 'move'; index: number; to: number }
  | { op: 'remove'; index: number }
  | { op: 'add'; after: number; title: string; words: string }
  | { op: 'camera'; index: number; camera: StageCamera }
  | { op: 'line'; key: string; fields: Partial<Pick<LineEntry, 'group' | 'count' | 'unit' | 'name' | 'words'>> }
  | { op: 'omit'; key: string; omit: boolean }
  | { op: 'own'; group: Group; count: number; unit?: string; name: string }

const index = z.number().int()
const vec = z.tuple([z.number(), z.number(), z.number()])
const group = z.enum(['buy', 'order', 'make'])

const schema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('step'), index, title: z.string(), words: z.string() }).strict(),
  z.object({ op: z.literal('move'), index, to: index }).strict(),
  z.object({ op: z.literal('remove'), index }).strict(),
  z.object({ op: z.literal('add'), after: index, title: z.string(), words: z.string() }).strict(),
  z.object({ op: z.literal('camera'), index, camera: z.object({ position: vec, target: vec }).strict() }).strict(),
  z
    .object({
      op: z.literal('line'),
      key: z.string(),
      fields: z.object({ group: group.optional(), count: z.number().optional(), unit: z.string().optional(), name: z.string().optional(), words: z.string().optional() }).strict()
    })
    .strict(),
  z.object({ op: z.literal('omit'), key: z.string(), omit: z.boolean() }).strict(),
  z.object({ op: z.literal('own'), group, count: z.number(), unit: z.string().optional(), name: z.string() }).strict()
])

/** What the page sent, as an edit; it throws in words for anything else. */
export function readEdit(body: unknown): Edit {
  const read = schema.safeParse(body)
  if (!read.success) throw new Error('That change cannot be read')
  return read.data as Edit
}

type Raw = Record<string, unknown>
const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The list `raw[name]` holds, made when the file has none. */
function listOf(raw: Raw, name: 'steps' | 'lines'): Raw[] {
  const held = raw[name]
  if (held === undefined) return (raw[name] = [] as Raw[])
  if (!Array.isArray(held) || !held.every(isRaw)) throw new Error(`booklet.json's ${name} are not a list of objects`)
  return held as Raw[]
}

function stepAt(steps: Raw[], at: number): Raw {
  const step = steps[at]
  if (!Number.isInteger(at) || step === undefined) throw new Error(`There is no step ${at + 1}`)
  return step
}

/** Puts `words` in the step, or takes the key out for no words, so that a step is not left with an empty one. */
function setWords(step: Raw, words: string): void {
  if (words === '') delete step.words
  else step.words = words
}

/** Sets what is given, leaving the rest of the entry as it is. */
function setFields(entry: Raw, fields: Raw): void {
  for (const [name, value] of Object.entries(fields)) if (value !== undefined) entry[name] = value
}

/** The edit applied to a copy of the file as parsed; the copy is not checked here: `readBooklet` does that. */
export function applyEdit(raw: Raw, edit: Edit): Raw {
  const out = structuredClone(raw)
  switch (edit.op) {
    case 'step': {
      const step = stepAt(listOf(out, 'steps'), edit.index)
      step.title = edit.title
      setWords(step, edit.words)
      break
    }
    case 'move': {
      const steps = listOf(out, 'steps')
      const step = stepAt(steps, edit.index)
      if (!Number.isInteger(edit.to) || edit.to < 0 || edit.to >= steps.length) throw new Error(`There is no place ${edit.to + 1} for step ${edit.index + 1}: there are ${steps.length} steps`)
      steps.splice(edit.index, 1)
      steps.splice(edit.to, 0, step)
      break
    }
    case 'remove': {
      const steps = listOf(out, 'steps')
      stepAt(steps, edit.index)
      steps.splice(edit.index, 1)
      break
    }
    case 'add': {
      const steps = listOf(out, 'steps')
      if (!Number.isInteger(edit.after) || edit.after < -1 || edit.after >= steps.length) throw new Error(`There is no step ${edit.after + 1} to add one after`)
      const step: Raw = { title: edit.title }
      setWords(step, edit.words)
      steps.splice(edit.after + 1, 0, step)
      break
    }
    case 'camera':
      stepAt(listOf(out, 'steps'), edit.index).camera = edit.camera
      break
    case 'line': {
      const lines = listOf(out, 'lines')
      const entry = lines.find((one) => one.key === edit.key)
      if (entry) setFields(entry, edit.fields)
      else {
        const made: Raw = { key: edit.key }
        setFields(made, edit.fields)
        lines.push(made)
      }
      break
    }
    case 'omit': {
      const lines = listOf(out, 'lines')
      const at = lines.findIndex((one) => one.key === edit.key)
      if (edit.omit) {
        if (at >= 0) lines[at]!.omit = true
        else lines.push({ key: edit.key, omit: true })
      } else if (at >= 0) {
        delete lines[at]!.omit
        if (Object.keys(lines[at]!).length === 1) lines.splice(at, 1)
      }
      break
    }
    case 'own': {
      const lines = listOf(out, 'lines')
      let n = 1
      while (lines.some((one) => one.key === `own-${n}`)) n += 1
      const made: Raw = { key: `own-${n}`, group: edit.group, count: edit.count }
      if (edit.unit !== undefined && edit.unit !== '') made.unit = edit.unit
      made.name = edit.name
      lines.push(made)
      break
    }
  }
  return out
}
