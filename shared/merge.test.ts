import { describe, expect, it } from 'vitest'
import type { Need } from '@molda/sdk'
import { changeWords, checkSteps, listChanges, mergeLines, verdictOf } from './merge'
import { stageFor } from './stage'
import { DEFAULT_LIFT } from './types'
import type { LineEntry, ListLine, StepEntry } from './types'

const need = (extra: Partial<Need> & { key: string }): Need => ({ group: 'buy', count: 1, name: extra.key, ...extra })
const item = (id: string, needs: Need[], build = 1) => ({ item: id, build, needs })

describe('mergeLines', () => {
  it('adds the counts of lines that share a same', () => {
    const got = mergeLines(
      [
        item('a', [need({ key: 'k1', same: 'example:bolt', count: 2, name: 'Bolt', words: 'Zinc' })]),
        item('b', [need({ key: 'k9', same: 'example:bolt', count: 3, name: 'Other name' })], 4)
      ],
      []
    )
    expect(got.problems).toEqual([])
    expect(got.lines).toHaveLength(1)
    expect(got.lines[0]).toMatchObject({ id: 'example:bolt', same: 'example:bolt', group: 'buy', count: 5, name: 'Bolt', words: 'Zinc', for: ['a', 'b'] })
    expect(got.lines[0]!.from).toEqual([
      { item: 'a', key: 'k1', build: 1, count: 2 },
      { item: 'b', key: 'k9', build: 4, count: 3 }
    ])
  })

  it('gives a line with no same the id <item>/<key>', () => {
    const got = mergeLines([item('a', [need({ key: 'k', ref: 'a/lid' })])], [])
    expect(got.lines[0]).toMatchObject({ id: 'a/k', for: ['a'] })
    expect(got.lines[0]!.same).toBeUndefined()
    expect(got.lines[0]!.from).toEqual([{ item: 'a', key: 'k', build: 1, count: 1, ref: 'a/lid' }])
  })

  it('keeps apart a same said with another unit, with a warning', () => {
    const got = mergeLines(
      [
        item('a', [need({ key: 'k', same: 'example:bolt', count: 2 })]),
        item('b', [need({ key: 'k', same: 'example:bolt', count: 100, unit: 'g' })]),
        item('c', [need({ key: 'k', same: 'example:bolt', count: 50, unit: 'g' })])
      ],
      []
    )
    expect(got.lines.map((l) => [l.id, l.count, l.for])).toEqual([
      ['example:bolt', 2, ['a']],
      ['example:bolt#2', 150, ['b', 'c']]
    ])
    expect(got.problems).toHaveLength(1)
    expect(got.problems[0]).toMatchObject({ severity: 'warning', message: 'example:bolt is said with another group or unit by b: kept apart as example:bolt#2' })
  })

  it('keeps apart a same said with another group', () => {
    const got = mergeLines(
      [item('a', [need({ key: 'k', same: 'x:y' })]), item('b', [need({ key: 'k', same: 'x:y', group: 'make' })])],
      []
    )
    expect(got.lines.map((l) => l.id).sort()).toEqual(['x:y', 'x:y#2'])
  })

  it('corrects a line by its id, and the correction holds when the count moves', () => {
    const entries: LineEntry[] = [{ key: 'example:bolt', count: 7 }]
    const first = mergeLines([item('a', [need({ key: 'k', same: 'example:bolt', count: 2 })])], entries)
    expect(first.lines[0]).toMatchObject({ count: 7, corrected: ['count'] })
    const second = mergeLines([item('a', [need({ key: 'k', same: 'example:bolt', count: 9 })], 2)], entries)
    expect(second.lines[0]!.count).toBe(7)
    expect(second.problems).toEqual([])
  })

  it('lists every field a correction gives', () => {
    const got = mergeLines(
      [item('a', [need({ key: 'k', unit: 'g' })])],
      [{ key: 'a/k', group: 'order', count: 3, unit: 'pcs', name: 'New', words: 'W', supplier: { name: 'S' } }]
    )
    expect(got.lines[0]).toMatchObject({ group: 'order', count: 3, unit: 'pcs', name: 'New', words: 'W', supplier: { name: 'S' }, corrected: ['group', 'count', 'unit', 'name', 'words', 'supplier'] })
  })

  it('moves an omitted line to omitted', () => {
    const got = mergeLines([item('a', [need({ key: 'k' }), need({ key: 'j' })])], [{ key: 'a/k', omit: true }])
    expect(got.lines.map((l) => l.id)).toEqual(['a/j'])
    expect(got.omitted.map((l) => l.id)).toEqual(['a/k'])
  })

  it('makes an own line of an entry that matches nothing and says all three', () => {
    const got = mergeLines([], [{ key: 'tape', group: 'buy', count: 1, name: 'Tape' }])
    expect(got.lines).toEqual([{ id: 'tape', group: 'buy', count: 1, name: 'Tape', for: [], from: [], own: true }])
  })

  it('says in an info what an entry that matches nothing corrects', () => {
    const got = mergeLines([item('a', [need({ key: 'k' })])], [{ key: 'a/k', count: 2 }, { key: 'gone', count: 2 }])
    expect(got.problems).toEqual([{ severity: 'info', code: 'line', message: 'lines[1] corrects gone, which no item needs now' }])
    expect(got.lines).toHaveLength(1)
  })

  it('orders by group, then gathered, then own lines', () => {
    const got = mergeLines(
      [item('a', [need({ key: 'm', group: 'make' }), need({ key: 'b1' }), need({ key: 'o', group: 'order' })]), item('b', [need({ key: 'b2' })])],
      [{ key: 'own-make', group: 'make', count: 1, name: 'X' }, { key: 'own-buy', group: 'buy', count: 1, name: 'Y' }]
    )
    expect(got.lines.map((l) => l.id)).toEqual(['a/b1', 'b/b2', 'own-buy', 'a/o', 'a/m', 'own-make'])
  })

  it('orders again after a correction moves a line to another group', () => {
    const got = mergeLines([item('a', [need({ key: 'x' }), need({ key: 'y', group: 'make' })])], [{ key: 'a/x', group: 'make' }])
    expect(got.lines.map((l) => l.id)).toEqual(['a/x', 'a/y'])
    expect(got.lines.map((l) => l.group)).toEqual(['make', 'make'])
  })
})

describe('listChanges and changeWords', () => {
  const line = (id: string, count = 1): ListLine => ({ id, group: 'buy', count, name: id, for: [], from: [] })
  it('counts what was added, gone and recounted by id', () => {
    expect(listChanges([line('a'), line('b'), line('c', 2)], [line('a'), line('c', 5), line('d'), line('e')])).toEqual({ added: 2, gone: 1, counts: 1 })
  })
  it('has no change against no earlier list', () => {
    expect(listChanges(null, [line('a')])).toEqual({ added: 0, gone: 0, counts: 0 })
  })
  it('words it', () => {
    expect(changeWords({ added: 2, gone: 1, counts: 1 })).toBe('2 new, 1 gone, 1 count changed')
    expect(changeWords({ added: 0, gone: 0, counts: 2 })).toBe('2 counts changed')
    expect(changeWords({ added: 0, gone: 0, counts: 0 })).toBe('')
  })
})

describe('verdictOf', () => {
  it('says steps and things', () => {
    expect(verdictOf(5, 23, '')).toBe('5 steps, 23 things')
    expect(verdictOf(1, 1, '')).toBe('1 step, 1 thing')
    expect(verdictOf(5, 23, '2 new, 1 gone')).toBe('5 steps, 23 things; 2 new, 1 gone')
  })
})

describe('checkSteps', () => {
  const lines: ListLine[] = [
    { id: 'bolt', group: 'buy', count: 4, name: 'Bolt', for: ['a'], from: [] },
    { id: 'a/glue', group: 'buy', count: 1, name: 'Glue', for: ['a'], from: [] }
  ]
  const ok: StepEntry[] = [{ title: 'One', places: ['a', 'b/lid'], uses: ['bolt', { line: 'a/glue', count: 1 }] }]

  it('numbers, defaults and takes the line count for a string use', () => {
    const got = checkSteps([...ok, { title: 'Two' }], lines, ['a', 'b'])
    expect(got.steps[0]).toEqual({ number: 1, title: 'One', words: '', places: ['a', 'b/lid'], uses: [{ line: 'bolt', count: 4 }, { line: 'a/glue', count: 1 }], lift: DEFAULT_LIFT })
    expect(got.steps[1]).toEqual({ number: 2, title: 'Two', words: '', places: [], uses: [], lift: DEFAULT_LIFT })
    expect(got.steps[0]!.lift).not.toBe(DEFAULT_LIFT)
  })

  it('keeps a camera, words and lift', () => {
    const cam = { position: [1, 2, 3], target: [0, 0, 0] } as const
    const got = checkSteps([{ title: 'T', words: 'W', camera: { position: [...cam.position], target: [...cam.target] }, lift: [1, 1, 1] }], [], [])
    expect(got.steps[0]).toMatchObject({ words: 'W', camera: cam, lift: [1, 1, 1] })
  })

  it('warns of a place that is not read, and leaves it out of the step', () => {
    const got = checkSteps([{ title: 'T', places: ['a', 'zzz/x', 'chasis'] }], [], ['a'])
    expect(got.problems).toContainEqual({ severity: 'warning', code: 'place', message: 'Step 1 places zzz/x, which this booklet does not read: it is left out of the step' })
    expect(got.problems).toContainEqual({ severity: 'warning', code: 'place', message: 'Step 1 places chasis, which this booklet does not read: it is left out of the step' })
    expect(got.steps[0]!.places).toEqual(['a'])
  })

  it('a typo in a place of one step does not stop the stage of the steps after it', () => {
    const got = checkSteps([{ title: 'One', places: ['chasis'] }, { title: 'Two', places: ['chassis'] }], [], ['chassis'])
    const items = (at: number) => stageFor(got.steps, at, []).items
    expect(items(0)).toEqual([])
    expect(items(1)).toEqual(['chassis'])
  })

  it('warns of a use of a missing line and drops it', () => {
    const got = checkSteps([{ title: 'T', places: ['a'], uses: ['nope', 'bolt'] }], lines, ['a'])
    expect(got.problems).toContainEqual({ severity: 'warning', code: 'use', message: 'Step 1 uses nope, which is not in the list' })
    expect(got.steps[0]!.uses).toEqual([{ line: 'bolt', count: 4 }])
  })

  it('warns of a read item with something to make that no step places, and informs of a line no step uses', () => {
    const made: ListLine[] = [...lines, { id: 'b/body', group: 'make', count: 1, name: 'Body', for: ['b'], from: [{ item: 'b', key: 'body', build: 1, count: 1 }] }]
    const got = checkSteps([{ title: 'T', places: ['a/lid'], uses: ['bolt', 'b/body'] }], made, ['a', 'b'])
    expect(got.problems).toEqual([
      { severity: 'warning', code: 'unplaced', message: 'No step places b' },
      { severity: 'info', code: 'unused', message: 'No step uses Glue' }
    ])
  })

  it('does not ask a step to place a read item that has nothing to make', () => {
    const got = checkSteps([{ title: 'T', places: ['a'], uses: ['bolt', 'a/glue'] }], lines, ['a', 'b'])
    expect(got.problems).toEqual([])
  })

  it('counts a make line of an item a step places whole as used, and a line of a ref it places', () => {
    const made: ListLine[] = [
      { id: 'mount/body', group: 'make', count: 1, name: 'Mount', for: ['mount'], from: [{ item: 'mount', key: 'body', build: 1, count: 1 }] },
      { id: 'cap/part', group: 'make', count: 1, name: 'Cap', for: ['cap'], from: [{ item: 'cap', key: 'part', build: 1, count: 1, ref: 'cap/top' }] }
    ]
    const got = checkSteps([{ title: 'T', places: ['mount', 'cap/top'] }], made, ['mount', 'cap'])
    expect(got.problems.filter((p) => p.code === 'unused')).toEqual([])
    const other = checkSteps([{ title: 'T', places: ['mount'] }], made, ['mount', 'cap'])
    expect(other.problems.filter((p) => p.code === 'unused')).toEqual([{ severity: 'info', code: 'unused', message: 'No step uses Cap' }])
  })

  it('says only that there are no steps when there are none', () => {
    const got = checkSteps([], lines, ['a'])
    expect(got.steps).toEqual([])
    expect(got.problems).toEqual([{ severity: 'info', code: 'steps', message: 'No steps yet' }])
  })

  it('has no problem for a whole booklet', () => {
    expect(checkSteps(ok, lines, ['a', 'b']).problems).toEqual([])
  })
})
