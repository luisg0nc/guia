// guia's tools for Claude: they only read, and refuse in words.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import type { ListFile, ListLine, Step } from '../shared/types'
import { writeTicks } from './files'
import { registerTools } from './tools'
import { type TestHost, testHost } from './testHost'

let t: TestHost
afterEach(() => t?.cleanup())

const need = (id: string, group: ListLine['group'], count: number, name: string, more: Partial<ListLine> = {}): ListLine => ({
  id,
  group,
  count,
  name,
  for: ['chassis'],
  from: [{ item: 'chassis', key: id, build: 1, count }],
  ...more
})

const LIST: ListFile = {
  format: 1,
  title: 'Lamp',
  lines: [
    need('own-screws', 'buy', 4, 'M3×8 screw', { for: ['chassis', 'motor-mount'], supplier: { name: 'LCSC', id: 'C50506' }, own: true }),
    need('bolt', 'buy', 4, 'M4 bolt'),
    need('pcb', 'order', 1, 'Main board'),
    need('PETG', 'buy', 400, 'PETG', { unit: 'g' }),
    need('chassis/body', 'make', 1, 'Chassis', { for: ['chassis'] })
  ],
  omitted: [need('washer', 'buy', 8, 'Washer'), need('glue', 'buy', 1, 'Glue')],
  reads: { chassis: 1, 'motor-mount': 1 }
}
const STEPS: Step[] = [
  { number: 1, title: 'Fit the base', words: 'Press it in.\nThen turn it.', places: ['chassis'], uses: [{ line: 'own-screws', count: 4 }, { line: 'bolt', count: 2 }], lift: [0, 0, 40] },
  { number: 2, title: 'Add the motor', words: '', places: ['motor-mount/body', 'chassis'], uses: [], lift: [0, 0, 40], camera: { position: [1, 2, 3], target: [0, 0, 0] } }
]

/** A host with a booklet item `guide` whose good build 3 has the fixture, and one failed build 4 after it. */
function setup(list: ListFile = LIST): void {
  t = testHost()
  t.addItem('chassis')
  t.addItem('guide', 'booklet', 'guia')
  t.addItem('other', 'note', 'example')
  const out = t.addRecord('guide', { number: 3 })
  t.addRecord('guide', { number: 4, status: 'failed' })
  writeFileSync(join(out, 'list.json'), JSON.stringify(list))
  writeFileSync(join(out, 'steps.json'), JSON.stringify({ format: 1, steps: STEPS }))
  registerTools(t.host)
}

const run = (name: string, input: unknown) => t.tool(name).run(input as never, { project: t.project, signal: new AbortController().signal })

describe('registration', () => {
  test('two tools, read only and not always loaded', () => {
    setup()
    expect(t.tools.map((tool) => tool.name)).toEqual(['list', 'step'])
    for (const tool of t.tools) expect(tool.alwaysLoad ?? false).toBe(false)
  })
})

describe('list', () => {
  test('it says the count of what is in hand, then each group with ticks, ids and what is left out', async () => {
    setup()
    await writeTicks(t.host, t.project, 'guide', { 'own-screws': { count: 4, at: 'x' }, bolt: { count: 2, at: 'x' }, gone: { count: 1, at: 'x' } })
    const reply = await run('list', { item: 'guide' })
    expect(reply.refused).toBeUndefined()
    expect(reply.text.split('\n')).toEqual([
      'Lamp, build #3: 1 of 5 in hand.',
      'To buy:',
      '- [x] 4 × M3×8 screw, LCSC C50506 (for chassis, motor-mount) [id own-screws]',
      '- [ ] 4 × M4 bolt (for chassis) (had 2, needs 4) [id bolt]',
      '- [ ] 400 g × PETG (for chassis) [id PETG]',
      'To order:',
      '- [ ] 1 × Main board (for chassis) [id pcb]',
      'To make:',
      '- [ ] 1 × Chassis (for chassis) [id chassis/body]',
      'Left out: Washer, Glue',
      'No step uses: PETG, Main board'
    ])
  })

  test('a line of its own with nothing it is for has no for', async () => {
    setup({ ...LIST, lines: [need('x', 'buy', 1, 'Tape', { for: [] })], omitted: [] })
    const reply = await run('list', { item: 'guide' })
    expect(reply.text).toContain('- [ ] 1 × Tape [id x]')
  })

  test('with no steps it does not say what no step uses', async () => {
    setup()
    writeFileSync(join(t.outs.get('guide#3')!, 'steps.json'), JSON.stringify({ format: 1, steps: [] }))
    expect((await run('list', { item: 'guide' })).text).not.toContain('No step uses')
  })

  test('a make line of an item a step places is used, and is not listed as unused', async () => {
    setup({ ...LIST, lines: [need('mount/body', 'make', 1, 'Mount', { for: ['mount'], from: [{ item: 'mount', key: 'body', build: 1, count: 1 }] }), need('bolt', 'buy', 1, 'Bolt')], omitted: [] })
    writeFileSync(join(t.outs.get('guide#3')!, 'steps.json'), JSON.stringify({ format: 1, steps: [{ ...STEPS[0], places: ['mount'], uses: [] }] }))
    const reply = await run('list', { item: 'guide' })
    expect(reply.text.split('\n').at(-1)).toBe('No step uses: Bolt')
  })

  test('a very long list is cut in words, with the tail sections whole', async () => {
    const long = (i: number): ListLine => need(`line-${i}`, 'buy', 1, `${'Part '.repeat(20)}${i}`, { for: ['chassis', 'motor-mount'] })
    const omitted = Array.from({ length: 200 }, (_, i) => need(`o${i}`, 'buy', 1, `Left ${i} ${'x'.repeat(20)}`))
    setup({ ...LIST, lines: Array.from({ length: 500 }, (_, i) => long(i)), omitted })
    const reply = await run('list', { item: 'guide' })
    expect(reply.text.length).toBeLessThan(7800)
    const lines = reply.text.split('\n')
    expect(lines[0]).toBe('Lamp, build #3: 0 of 500 in hand.')
    expect(lines.at(-2)).toMatch(/^Left out: .*…$/)
    expect(lines.at(-2)!.length).toBeLessThanOrEqual(1000)
    expect(lines.at(-1)).toMatch(/^No step uses: .*…$/)
    expect(lines.at(-1)!.length).toBeLessThanOrEqual(1000)
    const more = lines.find((l) => /^- and \d+ more lines$/.test(l))
    expect(more).toBeDefined()
    const shown = lines.filter((l) => l.startsWith('- [')).length
    expect(shown + Number(/\d+/.exec(more!)![0])).toBe(500)
    expect(lines.indexOf(more!)).toBe(lines.findLastIndex((l) => l.startsWith('- [')) + 1)
  })

  test('it refuses an item that is no booklet, one that is not there, and one with no good build', async () => {
    setup()
    t.addItem('empty', 'booklet', 'guia')
    t.addRecord('empty', { number: 1, status: 'failed' })
    for (const [item, words] of [['other', 'other is not a booklet'], ['chassis', 'chassis is not a booklet'], ['nope', 'nope is not a booklet'], ['empty', 'empty has no good build yet']] as const) {
      const reply = await run('list', { item })
      expect(reply.refused).toBe(true)
      expect(reply.text).toBe(words)
    }
  })

  test('it refuses a project that is not open', async () => {
    setup()
    const reply = await t.tool('list').run({ item: 'guide' } as never, { project: null as never, signal: new AbortController().signal })
    expect(reply.refused).toBe(true)
  })
})

describe('step', () => {
  test('its text, and one PNG picture asked of the staged Assembly with the step camera', async () => {
    setup()
    const reply = await run('step', { item: 'guide', step: 2 })
    expect(reply.refused).toBeUndefined()
    expect(reply.text).toBe('Step 2 of 2: Add the motor\nPlaces: motor-mount/body, chassis\nUses: nothing')
    expect(reply.images).toHaveLength(1)
    expect(reply.images![0]).toMatchObject({ mimeType: 'image/png' })
    expect(reply.images![0]!.data).toBe((t.lookAnswer as { data: Uint8Array }).data)
    expect(t.looks).toHaveLength(1)
    expect(t.looks[0]).toMatchObject({ view: 'assembly', camera: { position: [1, 2, 3], target: [0, 0, 0] }, size: { width: 800, height: 500 } })
    expect(t.looks[0]!.stage?.items).toEqual(['chassis', 'motor-mount'])
  })

  test('it gives the words, the places and what the step uses, by name', async () => {
    setup()
    const reply = await run('step', { item: 'guide', step: 1 })
    expect(reply.text).toBe('Step 1 of 2: Fit the base\nPress it in.\nThen turn it.\nPlaces: chassis\nUses: 4 × M3×8 screw, 2 × M4 bolt')
  })

  test('a picture that cannot be had ends the text with why, and no image', async () => {
    setup()
    t.lookAnswer = new Error('there is no window')
    const reply = await run('step', { item: 'guide', step: 1 })
    expect(reply.refused).toBeUndefined()
    expect(reply.images).toBeUndefined()
    expect(reply.text.endsWith('\nNo picture: there is no window')).toBe(true)
  })

  test('a step that is not there, an item that is no booklet and no good build are refused', async () => {
    setup()
    t.addItem('empty', 'booklet', 'guia')
    expect(await run('step', { item: 'guide', step: 3 })).toEqual({ text: 'guide has 2 steps, so there is no step 3', refused: true })
    expect(await run('step', { item: 'other', step: 1 })).toEqual({ text: 'other is not a booklet', refused: true })
    expect(await run('step', { item: 'empty', step: 1 })).toEqual({ text: 'empty has no good build yet', refused: true })
    expect(t.looks).toHaveLength(0)
  })

  test('a booklet with no steps says so', async () => {
    setup()
    writeFileSync(join(t.outs.get('guide#3')!, 'steps.json'), JSON.stringify({ format: 1, steps: [] }))
    expect(await run('step', { item: 'guide', step: 1 })).toEqual({ text: 'guide has no steps yet', refused: true })
  })

  test('the input is a whole number from 1', () => {
    setup()
    const shape = t.tool('step').input as unknown as Record<string, { safeParse(v: unknown): { success: boolean } }>
    expect(shape.step!.safeParse(0).success).toBe(false)
    expect(shape.step!.safeParse(1.5).success).toBe(false)
    expect(shape.step!.safeParse(1).success).toBe(true)
  })
})
