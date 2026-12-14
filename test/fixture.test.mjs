// The small project MOLDA's e2e opens with guia (`test/fixtures/rc/`, packed into `guia-<version>.test.tgz`): two notes
// of the example toolkit that need bolts, and a booklet that reads both. It has to be a project MOLDA can open and a
// booklet guia can read, with each step naming what the list has.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('./fixtures/rc/', import.meta.url))
const text = (path) => readFileSync(join(root, path), 'utf8')

describe('the rc fixture', () => {
  const project = () => JSON.parse(text('molda.json'))

  it('is a project of two example notes and a booklet that draws nothing', () => {
    const { format, toolkits, items, links } = project()
    expect(format).toBe(1)
    expect(toolkits).toEqual(['example', 'guia'])
    expect(links).toEqual([])
    expect(items.map((item) => [item.id, item.toolkit, item.kind, item.folder])).toEqual([
      ['chassis', 'example', 'note', 'chassis'],
      ['mount', 'example', 'note', 'mount'],
      ['booklet', 'guia', 'booklet', 'booklet']
    ])
    // A note stands in the Assembly only when it is placed; a booklet has no place.
    for (const item of items.filter((item) => item.kind === 'note')) {
      expect(item.frame.rotation).toEqual([0, 0, 0])
      expect(item.frame.position).toHaveLength(3)
    }
    expect(items[2].frame).toBeUndefined()
  })

  it('has a booklet.json that guia reads, naming the two notes', async () => {
    const { readBooklet } = await import('../shared/booklet.ts')
    const read = readBooklet(text('booklet/booklet.json'))
    expect(read.ok, read.ok ? '' : read.problems.join('\n')).toBe(true)
    if (!read.ok) return
    expect(read.booklet.reads).toEqual(['chassis', 'mount'])
    expect(read.booklet.steps).toHaveLength(2)
    const ids = new Set(project().items.map((item) => item.id))
    for (const step of read.booklet.steps) for (const place of step.places ?? []) expect(ids.has(place.split('/')[0])).toBe(true)
  })

  it('has notes whose needs the booklet counts and its steps use', async () => {
    const { readBooklet } = await import('../shared/booklet.ts')
    const need = (id) => [...text(`${id}/note.md`).matchAll(/^need:\s*(\d+)\s+(\S.*)$/gm)].map(([, count, name]) => [name.trim(), Number(count)])
    expect(need('chassis')).toEqual([['bolt', 4]])
    expect(need('mount')).toEqual([['bolt', 2], ['motor', 1]])
    const read = readBooklet(text('booklet/booklet.json'))
    if (!read.ok) throw new Error(read.problems.join('\n'))
    const used = read.booklet.steps.flatMap((step) => (step.uses ?? []).map((use) => (typeof use === 'string' ? use : use.line)))
    expect(new Set(used)).toEqual(new Set(['example:bolt', 'example:motor']))
  })
})
