// The booklet export: what it advises, and the two files it makes.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CheckBuild, ExportDef, ItemInfo } from '@molda/sdk'
import { afterEach, describe, expect, test } from 'vitest'
import type { ListFile, ListLine, Step } from '../shared/types'
import { writeTicks } from './files'
import { registerExport } from './export'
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
  lines: [need('bolt', 'buy', 4, 'M4 bolt, long'), need('pcb', 'order', 1, '=Main board')],
  omitted: [],
  reads: { chassis: 1 }
}
const STEPS: Step[] = [
  { number: 1, title: 'Fit the base', words: 'Press it in.', places: ['chassis'], uses: [{ line: 'bolt', count: 2 }], lift: [0, 0, 40] },
  { number: 2, title: 'Add the board', words: '', places: ['chassis/lid'], uses: [{ line: 'pcb', count: 1 }], lift: [0, 0, 40], camera: { position: [1, 2, 3], target: [0, 0, 0] } }
]

/** A host with a booklet item `guide`, its export registered, the fixture in a build folder, and two fonts. */
function setup(steps: Step[] = STEPS): { def: ExportDef<any>; item: ItemInfo; build: CheckBuild } {
  t = testHost()
  t.addItem('chassis')
  const item = t.addItem('guide', 'booklet', 'guia')
  const out = t.addRecord('guide', { number: 3 })
  writeFileSync(join(out, 'list.json'), JSON.stringify(LIST))
  writeFileSync(join(out, 'steps.json'), JSON.stringify({ format: 1, steps }))
  const fonts = join(t.host.toolkit.dir, 'dist', 'fonts')
  mkdirSync(fonts, { recursive: true })
  writeFileSync(join(fonts, 'barlow-latin-400-normal.woff2'), 'woff')
  registerExport(t.host)
  return { def: t.exports[0]!, item, build: { number: 3, out } }
}

const make = (def: ExportDef<any>, item: ItemInfo, build: CheckBuild, say: (line: string) => void = () => {}, signal = new AbortController().signal) => {
  const out = join(t.root, 'set')
  mkdirSync(out, { recursive: true })
  return def.make(item, {}, { project: t.project, build, out, signal, say, pieces: [] }).then((answer) => ({ answer, out }))
}

describe('registration', () => {
  test('one export of the booklet kind, with no options', () => {
    const { def } = setup()
    expect(t.exports).toHaveLength(1)
    expect(def).toMatchObject({ id: 'booklet', kind: 'booklet', name: 'Booklet', line: 'The booklet as a page to print, and the list as a CSV', options: {} })
  })
})

describe('advice', () => {
  test('suggests the booklet when the build has a step', async () => {
    const { def, item, build } = setup()
    expect(await def.advice!(item, { project: t.project, build, signal: new AbortController().signal })).toEqual({
      line: 'The booklet to print, with a picture of each step.',
      suggest: { options: {}, pieces: 'all' }
    })
  })

  test('says to add a step when it has none, and suggests nothing', async () => {
    const { def, item, build } = setup([])
    expect(await def.advice!(item, { project: t.project, build, signal: new AbortController().signal })).toEqual({ line: 'Add a step first: the booklet has none.' })
  })
})

describe('make', () => {
  test('writes both files, a picture a step, and says each step', async () => {
    const { def, item, build } = setup()
    const said: string[] = []
    const { answer, out } = await make(def, item, build, (line) => said.push(line))
    expect(answer).toEqual({ verdict: 'Wrote the booklet: 2 steps, 2 things.', files: ['booklet.html', 'list.csv'] })
    expect(said).toEqual(['Picturing step 1 of 2', 'Picturing step 2 of 2'])
    expect(t.looks).toHaveLength(2)
    expect(t.looks[0]).toMatchObject({ view: 'assembly', size: { width: 1600, height: 1000 }, stage: { items: ['chassis'] } })
    expect(t.looks[0]).not.toHaveProperty('camera')
    expect(t.looks[1]).toMatchObject({ camera: { position: [1, 2, 3], target: [0, 0, 0] } })
    const html = readFileSync(join(out, 'booklet.html'), 'utf8')
    expect(html).toContain('data:image/png;base64,')
    expect(html).toContain('Fit the base')
    expect(html).toContain('data:font/woff2;base64,')
    expect(readFileSync(join(out, 'list.csv'), 'utf8')).toBe(
      'group,count,unit,name,for,supplier,supplier id,link,in hand\r\nbuy,4,,"M4 bolt, long",chassis,,,,no\r\norder,1,,\'=Main board,chassis,,,,no\r\n'
    )
  })

  test('asks look for no labels, and for the step\'s own camera only when it keeps one', async () => {
    const { def, item, build } = setup()
    const { out } = await make(def, item, build)
    for (const look of t.looks) {
      expect(look.stage).toBeDefined()
      expect(look.stage).not.toHaveProperty('labels')
    }
    expect(t.looks[0]!.stage).toMatchObject({ items: ['chassis'], emphasis: ['chassis'] })
    expect(t.looks[0]).not.toHaveProperty('camera')
    expect(t.looks[1]!.camera).toEqual({ position: [1, 2, 3], target: [0, 0, 0] })
    const html = readFileSync(join(out, 'booklet.html'), 'utf8')
    expect(html).toContain('Placed in this step: chassis')
    expect(html).toContain('Placed in this step: lid')
  })

  test('says one step and one thing in the singular', async () => {
    const { def, item, build } = setup([STEPS[0]!])
    writeFileSync(join(build.out, 'list.json'), JSON.stringify({ ...LIST, lines: [LIST.lines[0]!] }))
    const { answer } = await make(def, item, build)
    expect(answer.verdict).toBe('Wrote the booklet: 1 step, 1 thing.')
  })

  test('reads the ticks as they are now', async () => {
    const { def, item, build } = setup()
    await writeTicks(t.host, t.project, 'guide', { bolt: { count: 4, at: 'x' } })
    const { out } = await make(def, item, build)
    expect(readFileSync(join(out, 'list.csv'), 'utf8')).toContain(',,,,yes\r\n')
    expect(readFileSync(join(out, 'booklet.html'), 'utf8')).toContain('☑')
  })

  test('a look that is refused leaves the files written and a warning for the step', async () => {
    const { def, item, build } = setup()
    t.lookAnswer = new Error('there is no window')
    const { answer, out } = await make(def, item, build)
    expect(answer.files).toEqual(['booklet.html', 'list.csv'])
    expect(answer.problems).toEqual([
      { severity: 'warning', code: 'picture', message: 'Step 1 has no picture: there is no window' },
      { severity: 'warning', code: 'picture', message: 'Step 2 has no picture: there is no window' }
    ])
    expect(readFileSync(join(out, 'booklet.html'), 'utf8')).toContain('there is no window')
  })

  test('with no font file it still writes the page', async () => {
    const { def, item, build } = setup()
    const { answer, out } = await make(def, item, { ...build })
    expect(answer.files).toHaveLength(2)
    expect(readFileSync(join(out, 'booklet.html'), 'utf8')).not.toContain('barlow-semi')
  })

  test('stops between steps when the signal aborts', async () => {
    const { def, item, build } = setup()
    const controller = new AbortController()
    let asked = 0
    t.host.scene.look = async () => {
      asked++
      controller.abort()
      return { data: new Uint8Array([1]), mimeType: 'image/png', width: 1, height: 1 }
    }
    await expect(make(def, item, build, () => {}, controller.signal)).rejects.toThrow(/stopped/i)
    expect(asked).toBe(1)
  })

  test('a build with no list or steps throws in words', async () => {
    const { def, item } = setup()
    const empty = join(t.root, 'empty')
    mkdirSync(empty)
    await expect(make(def, item, { number: 9, out: empty })).rejects.toThrow('This build has no list or steps to export.')
  })
})
