import { describe, expect, test } from 'vitest'
import { readBooklet } from './booklet'
import { applyEdit, readEdit } from './edits'

const file = (): Record<string, unknown> => ({
  format: 1,
  title: 'Lamp',
  reads: ['a'],
  lines: [{ key: 'a/bolt', count: 5, note: 'kept' }],
  steps: [{ title: 'One', words: 'first' }, { title: 'Two', mystery: 1 }, { title: 'Three' }]
})
const titles = (raw: Record<string, unknown>): string[] => (raw.steps as Array<{ title: string }>).map((s) => s.title)

describe('applyEdit', () => {
  test('it changes a copy and leaves the file it was given', () => {
    const raw = file()
    const out = applyEdit(raw, { op: 'remove', index: 0 })
    expect(titles(raw)).toEqual(['One', 'Two', 'Three'])
    expect(titles(out)).toEqual(['Two', 'Three'])
  })

  test('step sets the title and words, keeps the other keys and takes out empty words', () => {
    const out = applyEdit(applyEdit(file(), { op: 'step', index: 1, title: 'Second', words: 'now' }), { op: 'step', index: 0, title: 'One', words: '' })
    expect(out.steps).toEqual([{ title: 'One' }, { title: 'Second', mystery: 1, words: 'now' }, { title: 'Three' }])
    expect(Object.keys((out.steps as object[])[1]!)).toEqual(['title', 'mystery', 'words'])
  })

  test('move 0 to 2 reorders', () => {
    expect(titles(applyEdit(file(), { op: 'move', index: 0, to: 2 }))).toEqual(['Two', 'Three', 'One'])
    expect(titles(applyEdit(file(), { op: 'move', index: 2, to: 0 }))).toEqual(['Three', 'One', 'Two'])
  })

  test('remove drops step 1', () => {
    expect(titles(applyEdit(file(), { op: 'remove', index: 1 }))).toEqual(['One', 'Three'])
  })

  test('add after 0 inserts at 1, and after -1 first, and with no words has none', () => {
    const out = applyEdit(file(), { op: 'add', after: 0, title: 'New', words: '' })
    expect(titles(out)).toEqual(['One', 'New', 'Two', 'Three'])
    expect((out.steps as object[])[1]).toEqual({ title: 'New' })
    expect(titles(applyEdit(file(), { op: 'add', after: -1, title: 'First', words: 'x' }))).toEqual(['First', 'One', 'Two', 'Three'])
    expect(titles(applyEdit(file(), { op: 'add', after: 2, title: 'Last', words: '' })).at(-1)).toBe('Last')
  })

  test('add makes the steps of a file that has none', () => {
    const raw: Record<string, unknown> = { format: 1, title: 'x', reads: [] }
    expect(applyEdit(raw, { op: 'add', after: -1, title: 'First', words: '' }).steps).toEqual([{ title: 'First' }])
  })

  test('camera sets the step\'s camera', () => {
    const camera = { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number] }
    expect((applyEdit(file(), { op: 'camera', index: 2, camera }).steps as Array<{ camera?: unknown }>)[2]!.camera).toEqual(camera)
  })

  test('line adds an entry for a new key, and merges into one that is there keeping its other fields', () => {
    const added = applyEdit(file(), { op: 'line', key: 'x/y', fields: { count: 3 } })
    expect((added.lines as object[])[1]).toEqual({ key: 'x/y', count: 3 })
    const merged = applyEdit(file(), { op: 'line', key: 'a/bolt', fields: { name: 'Bolt', unit: undefined } })
    expect((merged.lines as object[])[0]).toEqual({ key: 'a/bolt', count: 5, note: 'kept', name: 'Bolt' })
  })

  test('omit adds the entry, and un-omit removes the entry when only the key is left', () => {
    const omitted = applyEdit(file(), { op: 'omit', key: 'a/nut', omit: true })
    expect((omitted.lines as object[])[1]).toEqual({ key: 'a/nut', omit: true })
    const back = applyEdit(omitted, { op: 'omit', key: 'a/nut', omit: false })
    expect(back.lines).toEqual(file().lines)
    const kept = applyEdit(applyEdit(file(), { op: 'omit', key: 'a/bolt', omit: true }), { op: 'omit', key: 'a/bolt', omit: false })
    expect(kept.lines).toEqual(file().lines)
    expect(applyEdit(file(), { op: 'omit', key: 'nope', omit: false }).lines).toEqual(file().lines)
  })

  test('own takes the lowest free own-<n>', () => {
    const one = applyEdit(file(), { op: 'own', group: 'make', count: 2, unit: 'g', name: 'Glue' })
    expect((one.lines as object[])[1]).toEqual({ key: 'own-1', group: 'make', count: 2, unit: 'g', name: 'Glue' })
    const two = applyEdit(one, { op: 'own', group: 'buy', count: 1, name: 'Tape' })
    expect((two.lines as Array<{ key: string }>)[2]).toEqual({ key: 'own-2', group: 'buy', count: 1, name: 'Tape' })
    const lines = (two.lines as Array<{ key: string }>).filter((l) => l.key !== 'own-1')
    const again = applyEdit({ ...two, lines }, { op: 'own', group: 'buy', count: 1, name: 'More' })
    expect((again.lines as Array<{ key: string }>).at(-1)!.key).toBe('own-1')
  })

  test('an index out of range throws in words', () => {
    expect(() => applyEdit(file(), { op: 'step', index: 3, title: 'x', words: '' })).toThrow('There is no step 4')
    expect(() => applyEdit(file(), { op: 'remove', index: -1 })).toThrow('There is no step 0')
    expect(() => applyEdit(file(), { op: 'camera', index: 9, camera: { position: [0, 0, 1], target: [0, 0, 0] } })).toThrow('There is no step 10')
    expect(() => applyEdit(file(), { op: 'move', index: 0, to: 3 })).toThrow('There is no place 4 for step 1')
    expect(() => applyEdit(file(), { op: 'move', index: 5, to: 0 })).toThrow('There is no step 6')
    expect(() => applyEdit(file(), { op: 'add', after: 3, title: 'x', words: '' })).toThrow('There is no step 4 to add one after')
    expect(() => applyEdit(file(), { op: 'add', after: -2, title: 'x', words: '' })).toThrow()
  })

  test('a file whose steps are no list is refused in words', () => {
    expect(() => applyEdit({ steps: 3 }, { op: 'remove', index: 0 })).toThrow("booklet.json's steps are not a list of objects")
  })
})

describe('readEdit', () => {
  test('it reads each op', () => {
    expect(readEdit({ op: 'move', index: 0, to: 1 })).toEqual({ op: 'move', index: 0, to: 1 })
    expect(readEdit({ op: 'line', key: 'k', fields: { count: 2, group: 'buy' } })).toEqual({ op: 'line', key: 'k', fields: { count: 2, group: 'buy' } })
  })

  test('it refuses what is no edit, in words', () => {
    for (const bad of [null, 'x', {}, { op: 'nope' }, { op: 'move', index: 'a', to: 1 }, { op: 'move', index: 0.5, to: 1 }, { op: 'remove', index: 0, extra: 1 }, { op: 'line', key: 'k', fields: { omit: true } }, { op: 'own', group: 'x', count: 1, name: 'n' }]) {
      expect(() => readEdit(bad)).toThrow('That change cannot be read')
    }
  })
})

describe('an edit of a file that reads', () => {
  test('the result of each op reads as a booklet', () => {
    const edits = [
      { op: 'step', index: 0, title: 'Z', words: 'w' },
      { op: 'move', index: 0, to: 2 },
      { op: 'remove', index: 2 },
      { op: 'add', after: -1, title: 'N', words: '' },
      { op: 'line', key: 'a/bolt', fields: { count: 9 } },
      { op: 'omit', key: 'a/bolt', omit: true },
      { op: 'own', group: 'buy', count: 1, name: 'Tape' }
    ] as const
    let raw = file()
    delete (raw.lines as Array<Record<string, unknown>>)[0]!.note
    delete (raw.steps as Array<Record<string, unknown>>)[1]!.mystery
    for (const edit of edits) {
      raw = applyEdit(raw, edit)
      expect(readBooklet(JSON.stringify(raw))).toMatchObject({ ok: true })
    }
  })
})
