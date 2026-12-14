// What the page asks of the main side: the booklet, ticks, rebuild, and the person's changes to booklet.json.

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
const BOOKLET = JSON.stringify({ format: 1, title: 'Lamp', reads: ['a'], lines: [], steps: [{ title: 'Fit the base' }] })

/** A host with a booklet item `guide` that has a good build 1 with two lines, and the page registered. */
function setup(): ItemInfo {
  t = testHost()
  t.addItem('a')
  const item = t.addItem('guide', 'booklet', 'guia')
  writeFileSync(join(item.dir, 'booklet.json'), BOOKLET)
  const out = t.addRecord('guide', { number: 1 })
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
