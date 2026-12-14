// What the page asks of the main side: the booklet, ticks, rebuild, and the person's changes to booklet.json.

import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ItemInfo } from '@molda/sdk'
import { afterEach, describe, expect, test } from 'vitest'
import type { ListFile, ListLine, PageData, Ticks } from '../shared/types'
import { readTicks } from './files'
import { registerPage } from './page'
import { type TestHost, testHost } from './testHost'

let t: TestHost
afterEach(() => t?.cleanup())

const line = (id: string, count: number): ListLine => ({ id, group: 'buy', count, name: id, for: ['a'], from: [{ item: 'a', key: id, build: 1, count }] })
const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const BOOKLET = JSON.stringify({ format: 1, title: 'Lamp', reads: ['a'], lines: [], steps: [{ title: 'Fit the base' }] })

/** A host with a booklet item `guide` that has a good build 1 with two lines, and the page registered. */
function setup(): ItemInfo {
  t = testHost()
  t.addItem('a')
  const item = t.addItem('guide', 'booklet', 'guia')
  writeFileSync(join(item.dir, 'booklet.json'), BOOKLET)
  const out = t.addRecord('guide', { number: 1, sources: { 'booklet.json': sha(BOOKLET) } })
  const list: ListFile = { format: 1, title: 'Lamp', lines: [line('bolt', 4), line('nut', 2)], omitted: [], reads: { a: 1 } }
  writeFileSync(join(out, 'list.json'), JSON.stringify(list))
  writeFileSync(join(out, 'steps.json'), JSON.stringify({ format: 1, steps: [{ number: 1, title: 'Fit the base', words: '', places: [], uses: [], lift: [0, 0, 40] }] }))
  registerPage(t.host)
  return item
}

describe('booklet', () => {
  test('it answers the list, steps and ticks of the newest good build, and the source with its sha', async () => {
    const item = setup()
    t.addRecord('guide', { number: 2, status: 'failed' })
    await t.call('tick', { item: 'guide', line: 'bolt', on: true })
    const page = (await t.call('booklet', { item: 'guide' })) as PageData
    expect(page.title).toBe('Lamp')
    expect(page.build).toBe(1)
    expect(page.list?.lines.map((l) => l.id)).toEqual(['bolt', 'nut'])
    expect(page.steps).toHaveLength(1)
    expect(Object.keys(page.ticks)).toEqual(['bolt'])
    expect(page.source).toMatchObject({ text: BOOKLET })
    expect((page.source as { sha256: string }).sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(item.id).toBe('guide')
  })

  test('it says whether the steps are of the file as it is now: the build read the same bytes', async () => {
    setup()
    expect(((await t.call('booklet', { item: 'guide' })) as PageData).stepsAreFile).toBe(true)
    writeFileSync(join(t.project.dir, 'guide', 'booklet.json'), BOOKLET.replace('Lamp', 'Lamp 2'))
    expect(((await t.call('booklet', { item: 'guide' })) as PageData).stepsAreFile).toBe(false)
  })

  test('a source that cannot be read leaves the steps not of the file', async () => {
    setup()
    t.host.items.readSource = () => Promise.reject(new Error('no'))
    expect(((await t.call('booklet', { item: 'guide' })) as PageData).stepsAreFile).toBe(false)
  })

  test('with no good build it answers an empty page, and with no source member says why', async () => {
    t = testHost()
    const item = t.addItem('guide', 'booklet', 'guia')
    writeFileSync(join(item.dir, 'booklet.json'), BOOKLET)
    registerPage(t.host)
    t.withoutSources()
    expect(await t.call('booklet', { item: 'guide' })).toEqual({
      title: 'guide',
      build: null,
      list: null,
      steps: [],
      stepsAreFile: false,
      ticks: {},
      source: { problem: 'Changing the booklet here needs a MOLDA whose SDK is 1.3 or later.' }
    })
  })

  test('a source that cannot be read is a problem in the host words, not a throw', async () => {
    setup()
    t.host.items.readSource = () => Promise.reject(new Error('booklet.json is not a source'))
    const page = (await t.call('booklet', { item: 'guide' })) as PageData
    expect(page.source).toEqual({ problem: 'booklet.json is not a source' })
  })

  test('another toolkit\'s item, a missing item, a bad body and no project are refused in words', async () => {
    setup()
    await expect(t.call('booklet', { item: 'a' })).rejects.toThrow('a is not a booklet')
    await expect(t.call('booklet', { item: 'nope' })).rejects.toThrow('nope is not a booklet')
    await expect(t.call('booklet', { item: 3 })).rejects.toThrow('That request cannot be read')
    await expect(t.call('booklet', null)).rejects.toThrow('That request cannot be read')
    await expect(t.call('booklet', { item: 'guide' }, null)).rejects.toThrow('No project is open')
  })
})

describe('tick', () => {
  test('on writes the line\'s count and the time, tells the card once, and answers the ticks', async () => {
    const item = setup()
    const answer = (await t.call('tick', { item: 'guide', line: 'bolt', on: true })) as Ticks
    expect(answer.bolt).toMatchObject({ count: 4 })
    expect(Date.parse(answer.bolt!.at)).not.toBeNaN()
    expect(await readTicks(t.host, t.project, item.id)).toEqual(answer)
    expect(t.cardChanges).toEqual(['guide'])
  })

  test('off removes it and tells the card', async () => {
    setup()
    await t.call('tick', { item: 'guide', line: 'bolt', on: true })
    await t.call('tick', { item: 'guide', line: 'nut', on: true })
    const answer = await t.call('tick', { item: 'guide', line: 'bolt', on: false })
    expect(Object.keys(answer as Ticks)).toEqual(['nut'])
    expect(t.cardChanges).toHaveLength(3)
  })

  test('a line that is not in the newest good list, or is only omitted, is refused and nothing is written', async () => {
    const item = setup()
    await expect(t.call('tick', { item: 'guide', line: 'screw', on: true })).rejects.toThrow('There is no line screw in the booklet now')
    expect(await readTicks(t.host, t.project, item.id)).toEqual({})
    expect(t.cardChanges).toEqual([])
  })

  test('an omitted line is not tickable', async () => {
    setup()
    const out = t.outs.get('guide#1')!
    writeFileSync(join(out, 'list.json'), JSON.stringify({ format: 1, title: 'Lamp', lines: [line('bolt', 4)], omitted: [line('nut', 2)], reads: {} }))
    await expect(t.call('tick', { item: 'guide', line: 'nut', on: true })).rejects.toThrow('There is no line nut in the booklet now')
  })

  test('ticks pressed together both stay', async () => {
    setup()
    await Promise.all([t.call('tick', { item: 'guide', line: 'bolt', on: true }), t.call('tick', { item: 'guide', line: 'nut', on: true })])
    expect(Object.keys((await t.call('booklet', { item: 'guide' }) as PageData).ticks).sort()).toEqual(['bolt', 'nut'])
  })

  test('an own line keyed __proto__ keeps its tick, and a key an object has already is no tick', async () => {
    const item = setup()
    const out = t.outs.get('guide#1')!
    writeFileSync(join(out, 'list.json'), JSON.stringify({ format: 1, title: 'Lamp', lines: [line('bolt', 4)], omitted: [], reads: {} }).replace('"id":"bolt"', '"id":"__proto__"'))
    const answer = (await t.call('tick', { item: 'guide', line: '__proto__', on: true })) as Ticks
    expect(Object.hasOwn(answer, '__proto__')).toBe(true)
    const again = await readTicks(t.host, t.project, item.id)
    expect(Object.hasOwn(again, '__proto__')).toBe(true)
    expect(Object.keys(again)).toEqual(['__proto__'])
    expect(Object.hasOwn(((await t.call('booklet', { item: 'guide' })) as PageData).ticks, '__proto__')).toBe(true)
    const off = (await t.call('tick', { item: 'guide', line: '__proto__', on: false })) as Ticks
    expect(Object.keys(off)).toEqual([])
  })

  test('with no cardChanged it still ticks', async () => {
    setup()
    t.withoutCardChanged()
    expect(Object.keys((await t.call('tick', { item: 'guide', line: 'bolt', on: true })) as Ticks)).toEqual(['bolt'])
  })

  test('a body that is not a line and a switch is refused', async () => {
    setup()
    await expect(t.call('tick', { item: 'guide', line: 'bolt' })).rejects.toThrow('That request cannot be read')
  })
})

describe('rebuild', () => {
  test('it asks for a build with the note, and answers null', async () => {
    setup()
    expect(await t.call('rebuild', { item: 'guide' })).toBeNull()
    expect(t.requests).toEqual([{ item: 'guide', note: 'Rebuild from the booklet' }])
  })
})

describe('edit', () => {
  const read = async (): Promise<{ text: string; sha256: string }> => (await t.host.items.readSource!(t.project, 'guide', 'booklet.json'))
  const bookletFile = (): string => join(t.project.dir, 'guide', 'booklet.json')

  test('a valid edit calls writeSource once, with the new text over the sha it read, and answers the new sha', async () => {
    setup()
    const { sha256 } = await read()
    const answer = (await t.call('edit', { item: 'guide', was: sha256, edit: { op: 'add', after: 0, title: 'Wire it', words: 'Tight.' } })) as { sha256: string }
    expect(t.writes).toHaveLength(1)
    expect(t.writes[0]).toMatchObject({ item: 'guide', path: 'booklet.json', was: sha256 })
    expect(JSON.parse(t.writes[0]!.text).steps.map((s: { title: string }) => s.title)).toEqual(['Fit the base', 'Wire it'])
    expect(t.writes[0]!.text.endsWith('\n')).toBe(true)
    expect(answer.sha256).toBe((await read()).sha256)
  })

  describe('steps by number after the file changed since the build', () => {
    const CHANGED = (): string => JSON.stringify({ format: 1, title: 'Lamp', reads: ['a'], lines: [], steps: [{ title: 'New first' }, { title: 'Fit the base' }] })
    const refusal = 'booklet.json has changed since build #1, so its steps cannot be changed by number. Build it again first.'
    const ops = [
      { op: 'step', index: 0, title: 'X', words: '' },
      { op: 'move', index: 0, to: 1 },
      { op: 'remove', index: 0 },
      { op: 'add', after: 0, title: 'X', words: '' },
      { op: 'camera', index: 0, camera: { position: [1, 2, 3], target: [0, 0, 0] } }
    ]
    test.each(ops)('%j is refused in words and nothing is written', async (edit) => {
      setup()
      writeFileSync(bookletFile(), CHANGED())
      await expect(t.call('edit', { item: 'guide', was: (await read()).sha256, edit })).rejects.toThrow(refusal)
      expect(t.writes).toEqual([])
    })

    test('line edits, an omit and an own line go by key, so they are allowed', async () => {
      setup()
      writeFileSync(bookletFile(), CHANGED())
      await t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'line', key: 'a/bolt', fields: { count: 6 } } })
      await t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'omit', key: 'a/nut', omit: true } })
      await t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'own', group: 'buy', count: 1, name: 'Glue' } })
      expect(t.writes).toHaveLength(3)
    })

    test('right after the person\'s own edit the build has not caught up, so a second step edit is refused', async () => {
      setup()
      await t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'add', after: 0, title: 'Wire it', words: '' } })
      await expect(t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'remove', index: 0 } })).rejects.toThrow(refusal)
      expect(t.writes).toHaveLength(1)
    })

    test('with no good build there is nothing to number against, and it is said', async () => {
      t = testHost()
      const item = t.addItem('guide', 'booklet', 'guia')
      writeFileSync(join(item.dir, 'booklet.json'), BOOKLET)
      registerPage(t.host)
      await expect(t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'remove', index: 0 } })).rejects.toThrow('booklet.json has not been built yet, so its steps cannot be changed by number. Build it first.')
    })
  })

  test('a file that begins with a byte order mark is read and changed, and written without it', async () => {
    setup()
    writeFileSync(bookletFile(), `\uFEFF${BOOKLET}`)
    await t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'line', key: 'a/bolt', fields: { count: 6 } } })
    expect(t.writes[0]!.text.startsWith('{')).toBe(true)
    expect(JSON.parse(t.writes[0]!.text).lines).toEqual([{ key: 'a/bolt', count: 6 }])
  })

  test('what guia does not know of in the file stays', async () => {
    setup()
    writeFileSync(bookletFile(), JSON.stringify({ format: 1, title: 'Lamp', reads: [], lines: [{ key: 'a/bolt', count: 5, name: 'Bolt' }], steps: [{ title: 'One' }] }))
    await t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'line', key: 'a/bolt', fields: { count: 6 } } })
    expect(JSON.parse(t.writes[0]!.text).lines).toEqual([{ key: 'a/bolt', count: 6, name: 'Bolt' }])
  })

  test('a stale sha is refused before any write, in the main side\'s words', async () => {
    setup()
    const { sha256 } = await read()
    writeFileSync(bookletFile(), BOOKLET.replace('Lamp', 'Lamp 2'))
    await expect(t.call('edit', { item: 'guide', was: sha256, edit: { op: 'remove', index: 0 } })).rejects.toThrow('booklet.json changed since the page read it. The page shows it again.')
    expect(t.writes).toEqual([])
  })

  test('an older app with no writeSource is told so, and nothing is read or written', async () => {
    setup()
    const { sha256 } = await read()
    t.withoutSources()
    await expect(t.call('edit', { item: 'guide', was: sha256, edit: { op: 'remove', index: 0 } })).rejects.toThrow('Changing the booklet here needs a MOLDA whose SDK is 1.3 or later.')
  })

  test('a file that cannot be read is not changed, and the first problem is said', async () => {
    setup()
    writeFileSync(bookletFile(), '{"title": 3}')
    await expect(t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'remove', index: 0 } })).rejects.toThrow(/^booklet\.json cannot be read, so the page cannot change it: title must be/)
    expect(t.writes).toEqual([])
  })

  test('a result that does not read is refused with its problem, and nothing is written', async () => {
    setup()
    await expect(t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'step', index: 0, title: '', words: '' } })).rejects.toThrow(/^steps\[0\]\.title must be/)
    await expect(t.call('edit', { item: 'guide', was: (await read()).sha256, edit: { op: 'line', key: 'a/b', fields: { count: -1 } } })).rejects.toThrow(/^lines\[0\]\.count must be/)
    expect(t.writes).toEqual([])
  })

  test('an index out of range, an edit that cannot be read and a missing sha throw in words', async () => {
    setup()
    const was = (await read()).sha256
    await expect(t.call('edit', { item: 'guide', was, edit: { op: 'remove', index: 4 } })).rejects.toThrow('There is no step 5')
    await expect(t.call('edit', { item: 'guide', was, edit: { op: 'nope' } })).rejects.toThrow('That change cannot be read')
    await expect(t.call('edit', { item: 'guide', edit: { op: 'remove', index: 0 } })).rejects.toThrow('That change cannot be read')
    expect(t.writes).toEqual([])
  })

  test('a refusal of the host is passed on in its words', async () => {
    setup()
    const was = (await read()).sha256
    t.host.items.writeSource = () => Promise.reject(new Error('The agent is working on a turn'))
    await expect(t.call('edit', { item: 'guide', was, edit: { op: 'remove', index: 0 } })).rejects.toThrow('The agent is working on a turn')
  })

  test('another toolkit\'s item is refused', async () => {
    setup()
    await expect(t.call('edit', { item: 'a', was: 'x', edit: { op: 'remove', index: 0 } })).rejects.toThrow('a is not a booklet')
  })
})
