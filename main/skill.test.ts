// The skill Claude reads: it has its frontmatter, names the tools, and its example is a booklet guia reads.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { readBooklet } from '../shared/booklet'

const text = readFileSync(join(import.meta.dirname, '..', 'skill', 'guia-booklet', 'SKILL.md'), 'utf8')

describe('SKILL.md', () => {
  test('it has the frontmatter of a skill', () => {
    const front = /^---\nname: guia-booklet\ndescription: (.+)\n---\n/.exec(text)
    expect(front).not.toBeNull()
    for (const word of ['booklet', 'shopping list', 'parts list', 'building steps']) expect(front![1]).toContain(word)
  })

  test('it names the tools, the file and how an item is made', () => {
    for (const word of ['mcp__molda__guia_list', 'mcp__molda__guia_step', 'booklet.json', 'mcp__molda__item_new', '`toolkit` `guia`', '`kind` `booklet`']) expect(text).toContain(word)
  })

  test('the first json block is a booklet that is read with no problems, with what the brief lists', () => {
    const block = /```json\n([\s\S]*?)\n```/.exec(text)
    expect(block).not.toBeNull()
    const read = readBooklet(block![1]!)
    expect(read).toMatchObject({ ok: true })
    if (!read.ok) return
    const { booklet } = read
    expect(booklet.reads).toHaveLength(2)
    expect(booklet.lines.some((l) => l.omit)).toBe(true)
    expect(booklet.lines.some((l) => l.group !== undefined && l.count !== undefined && l.name !== undefined)).toBe(true)
    expect(booklet.lines.some((l) => !l.omit && l.group === undefined)).toBe(true)
    expect(booklet.steps).toHaveLength(3)
    expect(booklet.steps.every((s) => s.places && s.uses)).toBe(true)
    expect(booklet.steps.some((s) => s.lift)).toBe(true)
  })

  test('it is plain: no long dash', () => {
    expect(text).not.toContain('—')
    expect(text).not.toContain('–')
  })

  test('it says what is not Claude\'s to do', () => {
    expect(text).toMatch(/never tick/i)
    expect(text).toMatch(/no prices/i)
  })
})
