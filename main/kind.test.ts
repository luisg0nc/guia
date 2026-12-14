// The booklet kind: what it registers, what it reads, and what its build writes and answers.

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BuildAnswer, BuildContext, ItemInfo, KindDef, Need } from '@molda/sdk'
import { afterEach, describe, expect, test } from 'vitest'
import { readBooklet } from '../shared/booklet'
import type { ListFile, StepsFile } from '../shared/types'
import { readList, readSteps, readTicks, writeTicks } from './files'
import { registerBooklet } from './kind'
import { type TestHost, testHost } from './testHost'

let t: TestHost
afterEach(() => t?.cleanup())

const bolt = (count: number, extra: Partial<Need> = {}): Need => ({ key: 'bolt', same: 'example:bolt', group: 'buy', count, name: 'M3 bolt', ...extra })

/** A host with two items read and a booklet item of its own, its kind registered. */
function setup(booklet: unknown = undefined): { kind: KindDef; item: ItemInfo } {
  t = testHost()
  t.addItem('a')
  t.addItem('b')
  const item = t.addItem('guide', 'booklet', 'guia')
  t.needs.set('a', { build: 1, needs: [bolt(2)] })
  t.needs.set('b', { build: 1, needs: [bolt(3)] })
  const file = booklet ?? { format: 1, title: 'Lamp', reads: ['a', 'b'], lines: [], steps: [{ title: 'Fit the base', places: ['a'], uses: ['example:bolt'] }] }
  writeFileSync(join(item.dir, 'booklet.json'), typeof file === 'string' ? file : JSON.stringify(file))
  registerBooklet(t.host)
  return { kind: t.kinds[0]!, item }
}

/** What the host hands a build of `item`, its folder the one a record of it has. */
function contextOf(number = 1, reads: BuildContext['reads'] = { a: { number: 1, out: '' }, b: { number: 1, out: '' } }): BuildContext {
  const out = t.addRecord('guide', { number })
  return { project: t.project, number, signal: new AbortController().signal, out, sources: {}, skipped: [], shared: {}, reads, progress: () => {} }
}

const build = (kind: KindDef, item: ItemInfo, ctx: BuildContext): Promise<BuildAnswer> => kind.build!(item, ctx)

describe('the kind', () => {
  test('it registers booklet as a kind that draws nothing, from booklet.json', () => {
    const { kind } = setup()
    expect(t.kinds).toHaveLength(1)
    expect(kind).toMatchObject({ kind: 'booklet', name: 'Booklet', drawsNothing: true, sources: ['booklet.json'] })
  })

  test('create writes a booklet.json that reads, titled by the item', async () => {
    const { kind, item } = setup()
    const files = (await kind.create!(item, { project: t.project, input: {} })) as Record<string, string>
    expect(Object.keys(files)).toEqual(['booklet.json'])
    const read = readBooklet(files['booklet.json']!)
    expect(read.ok && read.booklet.title).toBe('guide')
  })

  test('reads names the items of the file and waits', async () => {
    const { kind, item } = setup()
    expect(await kind.reads!(item, { project: t.project, signal: new AbortController().signal })).toEqual({ items: ['a', 'b'], onChange: 'wait' })
  })

  test('reads of a file that cannot be read names no item and waits, so that the build says every problem', async () => {
    for (const file of ['{"title": 3}', '{not json', undefined]) {
      const { kind, item } = setup(file ?? { format: 1, title: 'Lamp', reads: ['a', 'b'], lines: [], steps: [] })
      if (file === undefined) (await import('node:fs')).rmSync(join(item.dir, 'booklet.json'))
      expect(await kind.reads!(item, { project: t.project, signal: new AbortController().signal })).toEqual({ items: [], onChange: 'wait' })
      t.cleanup()
    }
  })

  test('as the host runs it, reads then build: an unreadable file shows every problem, not the first', async () => {
    const { kind, item } = setup({ format: 1, title: 3, reads: Array.from({ length: 17 }, (_, i) => `i${i}`), lines: [{ key: 'k', count: '2' }], bogus: true, steps: [{ title: 'x', uses: [1] }] })
    const asked = await kind.reads!(item, { project: t.project, signal: new AbortController().signal })
    // The host builds an item whose `reads` answered, handing it the good build of each item it named.
    const reads = Object.fromEntries(asked.items.map((id) => [id, { number: 1, out: '' }]))
    const answer = await build(kind, item, contextOf(1, reads))
    expect(answer.ok).toBe(false)
    const messages = answer.problems!.map((p) => p.message)
    expect(messages.length).toBeGreaterThanOrEqual(5)
    expect(messages.join('\n')).toMatch(/title must be/)
    expect(messages.join('\n')).toMatch(/reads must name at most 16 items/)
    expect(messages.join('\n')).toMatch(/lines\[0\]\.count must be/)
    expect(messages.join('\n')).toMatch(/bogus is not known/)
    expect(messages.join('\n')).toMatch(/steps\[0\]\.uses\[0\]/)
  })
})

describe('the build', () => {
  test('it writes the list, the steps and a card, and answers the count', async () => {
    const { kind, item } = setup()
    const ctx = contextOf()
    const answer = await build(kind, item, ctx)
    expect(answer.ok).toBe(true)
    expect(answer.verdict).toBe('1 step, 1 thing')
    expect(answer.card).toBe(join(ctx.out, 'card.svg'))
    expect(answer.data).toEqual({ steps: 1, things: 1, change: '' })
    expect(readdirSync(ctx.out).sort()).toEqual(['card.svg', 'list.json', 'steps.json'])
    expect(readFileSync(join(ctx.out, 'card.svg'), 'utf8')).toContain('<svg')

    const list = (await readList(ctx.out)) as ListFile
    expect(list.title).toBe('Lamp')
    expect(list.lines).toHaveLength(1)
    expect(list.lines[0]).toMatchObject({ id: 'example:bolt', count: 5, for: ['a', 'b'] })
    expect(list.reads).toEqual({ a: 1, b: 1 })
    const steps = (await readSteps(ctx.out)) as StepsFile
    expect(steps.steps).toHaveLength(1)
    expect(steps.steps[0]).toMatchObject({ number: 1, title: 'Fit the base', places: ['a'], uses: [{ line: 'example:bolt', count: 5 }] })
  })

  test('it asks for the needs of the build each item was read at, in the order of the file', async () => {
    const { kind, item } = setup({ format: 1, title: 'Lamp', reads: ['b', 'a'], lines: [], steps: [] })
    const asked: Array<[string, number | undefined]> = []
    const needs = t.host.items.needs!
    t.host.items.needs = async (project, id, build) => (asked.push([id, build]), needs(project, id, build))
    await build(kind, item, contextOf(1, { a: { number: 4, out: '' }, b: { number: 7, out: '' } }))
    expect(asked).toEqual([['b', 7], ['a', 4]])
  })

  test('a rejection of an item is one warning with its words, and the build still succeeds', async () => {
    const { kind, item } = setup()
    t.needs.set('b', new Error('b has no good build'))
    const answer = await build(kind, item, contextOf())
    expect(answer.ok).toBe(true)
    const warnings = (answer.problems ?? []).filter((p) => p.code === 'needs')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ severity: 'warning' })
    expect(warnings[0]!.message).toContain('b has no good build')
    const list = (await readList((answer.card as string).replace(/card\.svg$/, ''))) as ListFile
    expect(list.lines[0]!.count).toBe(2)
  })

  test('a kind that answers null says nothing', async () => {
    const { kind, item } = setup()
    t.needs.set('b', null)
    const answer = await build(kind, item, contextOf())
    expect(answer.ok).toBe(true)
    expect((answer.problems ?? []).filter((p) => p.code === 'needs')).toEqual([])
  })

  test('a read item with no good build is left out of the reads', async () => {
    const { kind, item } = setup()
    const ctx = contextOf(1, { a: { number: 1, out: '' } })
    expect((await build(kind, item, ctx)).ok).toBe(true)
    expect(((await readList(ctx.out)) as ListFile).reads).toEqual({ a: 1 })
  })

  test('a read item with no good build is one warning, among the warnings in the order of reads', async () => {
    const { kind, item } = setup({ format: 1, title: 'Lamp', reads: ['a', 'b', 'c'], lines: [], steps: [] })
    t.addItem('c')
    t.needs.set('a', new Error('a is slow'))
    const answer = await build(kind, item, contextOf(1, { a: { number: 1, out: '' } }))
    expect(answer.ok).toBe(true)
    const unbuilt = (answer.problems ?? []).filter((p) => p.code === 'unbuilt')
    expect(unbuilt).toEqual([
      { severity: 'warning', code: 'unbuilt', message: 'b has no good build yet, so nothing of it is listed' },
      { severity: 'warning', code: 'unbuilt', message: 'c has no good build yet, so nothing of it is listed' }
    ])
    const warnings = (answer.problems ?? []).filter((p) => p.severity === 'warning').map((p) => p.code)
    expect(warnings).toEqual(['needs', 'unbuilt', 'unbuilt'])
  })

  test('a file that cannot be read fails the build, every problem an error', async () => {
    const { kind, item } = setup({ format: 1, title: 3, reads: ['a', 'a'], lines: [], steps: [{ title: 'x', uses: [1] }] })
    const answer = await build(kind, item, contextOf())
    expect(answer.ok).toBe(false)
    expect(answer.verdict).toMatch(/^booklet\.json cannot be read: title /)
    expect(answer.problems!.length).toBeGreaterThan(1)
    expect(answer.problems!.every((p) => p.severity === 'error')).toBe(true)
    expect(answer.problems!.map((p) => p.message).join('\n')).toMatch(/steps\[0\]\.uses\[0\]/)
  })

  test('a file that is no JSON fails the build', async () => {
    const { kind, item } = setup('{not json')
    const answer = await build(kind, item, contextOf())
    expect(answer.ok).toBe(false)
    expect(answer.verdict).toMatch(/^booklet\.json cannot be read: booklet\.json is not JSON/)
  })

  test('a file that is not there fails the build, in words', async () => {
    const { kind, item } = setup()
    const { rmSync } = await import('node:fs')
    rmSync(join(item.dir, 'booklet.json'))
    const answer = await build(kind, item, contextOf())
    expect(answer.ok).toBe(false)
    expect(answer.verdict).toMatch(/^booklet\.json cannot be read: /)
  })

  test('problems come errors first, then warnings, then infos', async () => {
    const { kind, item } = setup({
      format: 1,
      title: 'Lamp',
      reads: ['a', 'b'],
      lines: [{ key: 'gone', count: 2 }],
      steps: [{ title: 'One', places: ['zzz'], uses: ['nope'] }]
    })
    t.needs.set('b', new Error('b is slow'))
    const answer = await build(kind, item, contextOf())
    const order = (answer.problems ?? []).map((p) => p.severity)
    expect(order.length).toBeGreaterThan(2)
    const rank = { error: 0, warning: 1, info: 2 } as const
    expect(order).toEqual([...order].sort((x, y) => rank[x!] - rank[y!]))
    expect(order).toContain('warning')
    expect(order).toContain('info')
  })

  test('against an earlier good build it says what changed', async () => {
    const { kind, item } = setup()
    const before = t.addRecord('guide', { number: 1 })
    const old: ListFile = {
      format: 1,
      title: 'Lamp',
      lines: [
        { id: 'x/one', group: 'buy', count: 1, name: 'One', for: ['a'], from: [] },
        { id: 'x/two', group: 'buy', count: 1, name: 'Two', for: ['a'], from: [] }
      ],
      omitted: [],
      reads: {}
    }
    writeFileSync(join(before, 'list.json'), JSON.stringify(old))
    const ctx = contextOf(2)
    const answer = await build(kind, item, ctx)
    expect(answer.verdict).toBe('1 step, 1 thing; 1 new, 2 gone')
    expect(answer.data).toEqual({ steps: 1, things: 1, change: '1 new, 2 gone' })
  })

  test('the first build says no change', async () => {
    const { kind, item } = setup()
    expect((await build(kind, item, contextOf())).data).toMatchObject({ change: '' })
  })

  test('without items.needs it fails in the words of the SDK it needs', async () => {
    const { kind, item } = setup()
    t.withoutNeeds()
    const answer = await build(kind, item, contextOf())
    expect(answer).toEqual({ ok: false, verdict: 'guia needs a MOLDA whose SDK is 1.4 or later.' })
  })
})

describe('the card line', () => {
  const ask = (kind: KindDef, item: ItemInfo) => kind.cardLine!(item, { project: t.project, signal: new AbortController().signal })

  test('there is none while no build is good', async () => {
    const { kind, item } = setup()
    expect(await ask(kind, item)).toBeNull()
  })

  test('it counts what is in hand, from the ticks', async () => {
    const { kind, item } = setup()
    await build(kind, item, contextOf())
    expect(await ask(kind, item)).toBe('0 of 1 in hand')
    await writeTicks(t.host, t.project, item.id, { 'example:bolt': { count: 5, at: '2026-12-14T10:00:00.000Z' } })
    expect(await ask(kind, item)).toBe('1 of 1 in hand')
  })
})

describe('the ticks file', () => {
  test('it is read as written, and none for a file that is missing or bad', async () => {
    setup()
    expect(await readTicks(t.host, t.project, 'guide')).toEqual({})
    await writeTicks(t.host, t.project, 'guide', { a: { count: 2, at: 'now' } })
    expect(await readTicks(t.host, t.project, 'guide')).toEqual({ a: { count: 2, at: 'now' } })
    const dir = await t.host.storage.dir(t.project, 'guide')
    expect(readdirSync(dir)).toEqual(['ticks.json'])
    writeFileSync(join(dir, 'ticks.json'), '{nope')
    expect(await readTicks(t.host, t.project, 'guide')).toEqual({})
    writeFileSync(join(dir, 'ticks.json'), JSON.stringify({ ok: { count: 1, at: 'x' }, bad: { count: 'one' }, worse: 3 }))
    expect(await readTicks(t.host, t.project, 'guide')).toEqual({ ok: { count: 1, at: 'x' } })
  })

  test('list and steps are none for a folder that has none', async () => {
    setup()
    const empty = join(t.root, 'empty')
    mkdirSync(empty)
    expect(await readList(empty)).toBeNull()
    expect(await readSteps(empty)).toBeNull()
  })
})
