import { describe, expect, it } from 'vitest'
import { bookletText, ITEM_ID, LINE_KEY, MOST_LINES, MOST_READS, MOST_STEPS, NEW_BOOKLET, readBooklet } from './booklet'

const read = (value: unknown) => readBooklet(typeof value === 'string' ? value : JSON.stringify(value))

/** The problems of a file that cannot be read. */
function problems(value: unknown): string[] {
  const got = read(value)
  if (got.ok) throw new Error('the file was read')
  return got.problems
}

describe('readBooklet', () => {
  it('reads a whole file back equal', () => {
    const booklet = {
      format: 1,
      title: 'Cart',
      reads: ['chassis', 'wheel-kit'],
      lines: [
        { key: 'M5x20', count: 12, unit: 'pcs', words: 'Zinc.', supplier: { name: 'Shop', id: 'A-1', url: 'https://example.com/a' } },
        { key: 'glue', group: 'buy', count: 1, name: 'Glue' },
        { key: 'chassis/bolt', omit: true }
      ],
      steps: [
        { title: 'Frame', words: 'Join it.', places: ['chassis', 'wheel-kit/rim'], uses: ['M5x20', { line: 'glue', count: 1 }], camera: { position: [1, 2, 3], target: [0, 0, 0] }, lift: [0, 0, 40] }
      ]
    }
    const got = read(booklet)
    expect(got).toEqual({ ok: true, booklet })
  })

  it('fills the defaults and the format', () => {
    expect(read({ title: 'x', reads: [] })).toEqual({ ok: true, booklet: { format: 1, title: 'x', reads: [], lines: [], steps: [] } })
  })

  it('names the exact problem of each mistake', () => {
    expect(problems({ title: 'x', reads: ['a', 'a'] })).toEqual(['reads names "a" twice'])
    expect(problems({ title: 'x', reads: Array.from({ length: 17 }, (_, i) => `a${i}`) })).toEqual(['reads must name at most 16 items'])
    expect(problems({ title: 'x', reads: [], lines: [{ key: 'k', count: '2' }] })).toEqual(['lines[0].count must be a number above 0 and at most 1e9'])
    expect(problems({ title: 'x', reads: [], steps: [{ title: 's', colour: 'red' }] })).toEqual(['steps[0].colour is not known'])
    expect(problems({ title: 'x', reads: [], format: 2 })).toEqual(['format must be 1'])
    expect(problems({ title: 'x', reads: [], lines: [{ key: 'k' }, { key: 'k' }] })).toEqual(['lines[1].key "k" comes twice'])
    expect(problems({ title: 'x', reads: [], steps: [{ title: 's', camera: { position: [1, 2, 3], target: [1, 2, 3] } }] })).toEqual([
      'steps[0].camera must have a position and a target that are not the same point'
    ])
  })

  it('says a file that is not JSON, and one that is not an object', () => {
    const [one, ...rest] = problems('not json')
    expect(one).toMatch(/^booklet\.json is not JSON: ./)
    expect(rest).toEqual([])
    for (const value of ['[]', 'null', '3', '"x"']) {
      expect(problems(value)).toEqual(['booklet.json must be an object with a title, reads, lines and steps'])
    }
  })

  it('needs a title and reads', () => {
    expect(problems({ reads: [] })).toEqual(['title must be 1 to 120 characters on one line'])
    expect(problems({ title: 'x' })).toEqual(['reads must be a list of item ids'])
    expect(problems({ title: 'a\nb', reads: [] })).toEqual(['title must be 1 to 120 characters on one line'])
    expect(problems({ title: 'a\rb', reads: [] })).toEqual(['title must be 1 to 120 characters on one line'])
    expect(problems({ title: 'x'.repeat(121), reads: [] })).toEqual(['title must be 1 to 120 characters on one line'])
  })

  it('refuses a read that is no item id', () => {
    expect(problems({ title: 'x', reads: ['Chassis'] })).toHaveLength(1)
    expect(problems({ title: 'x', reads: ['Chassis'] })[0]).toMatch(/^reads\[0\] must be an item id/)
  })

  it('says every problem, each with its place', () => {
    const all = problems({
      title: '',
      reads: [],
      extra: 1,
      lines: [{ key: 'a b' }, { key: 'k', group: 'sell' }],
      steps: [{ title: 's' }, { title: 's' }, { title: 's', uses: [3] }]
    })
    expect(all).toContain('title must be 1 to 120 characters on one line')
    expect(all).toContain('extra is not known')
    expect(all.some((p) => p.startsWith('lines[0].key '))).toBe(true)
    expect(all).toContain('lines[1].group must be buy, order or make')
    expect(all.some((p) => p.startsWith('steps[2].uses[0] '))).toBe(true)
    expect(all.every((p) => !/zod|Invalid|expected/i.test(p))).toBe(true)
  })

  it('holds a line to its rules', () => {
    const bad = (line: unknown) => problems({ title: 'x', reads: [], lines: [line] })
    expect(bad({ key: '' })).toEqual(['lines[0].key must be 1 to 200 printable characters with no space'])
    expect(bad({ key: 'k', count: 0 })).toEqual(['lines[0].count must be a number above 0 and at most 1e9'])
    expect(bad({ key: 'k', count: 1e9 + 1 })).toEqual(['lines[0].count must be a number above 0 and at most 1e9'])
    expect(bad({ key: 'k', unit: '' })).toEqual(['lines[0].unit must be 1 to 20 characters on one line'])
    expect(bad({ key: 'k', unit: 'a\nb' })).toEqual(['lines[0].unit must be 1 to 20 characters on one line'])
    expect(bad({ key: 'k', name: 'a\nb' })).toEqual(['lines[0].name must be 1 to 120 characters on one line'])
    expect(bad({ key: 'k', words: 'x'.repeat(2001) })).toEqual(['lines[0].words must be at most 2000 characters'])
    expect(bad({ key: 'k', omit: false })).toEqual(['lines[0].omit must be true'])
    expect(bad({ key: 'k', supplier: { name: 'S', url: 'ftp://x' } })).toEqual(['lines[0].supplier.url must be an http or https address of at most 2000 characters'])
    expect(bad({ key: 'k', supplier: { id: 'x' } })).toEqual(['lines[0].supplier.name must be 1 to 120 characters on one line'])
    expect(bad({ key: 'k', supplier: { name: 'S', colour: 1 } })).toEqual(['lines[0].supplier.colour is not known'])
    expect(bad('k')).toEqual(['lines[0] must be an object with a key'])
  })

  it('refuses a tab or another control character in a name, a title or a place, which the host refuses in a label', () => {
    expect(problems({ title: 'x', reads: [], lines: [{ key: 'k', name: 'a\tb' }] })).toEqual(['lines[0].name must be 1 to 120 characters on one line'])
    expect(problems({ title: 'a\u0001', reads: [] })).toEqual(['title must be 1 to 120 characters on one line'])
    expect(problems({ title: 'x', reads: [], steps: [{ title: 's\u007f' }] })).toEqual(['steps[0].title must be 1 to 120 characters on one line'])
    expect(problems({ title: 'x', reads: [], steps: [{ title: 's', places: ['a/b\u0001'] }] })[0]).toMatch(/^steps\[0\]\.places\[0\] must be an item id/)
    expect(problems({ title: 'x', reads: [], steps: [{ title: 's', places: ['a/b\u0085c'] }] })[0]).toMatch(/^steps\[0\]\.places\[0\] must be an item id/)
  })

  it('refuses a place with an empty part, and reads one of several parts', () => {
    for (const place of ['a//', 'a/', 'a/b/', 'a//b']) expect(problems({ title: 'x', reads: [], steps: [{ title: 's', places: [place] }] })[0], place).toMatch(/^steps\[0\]\.places\[0\] must be an item id/)
    expect(read({ title: 'x', reads: [], steps: [{ title: 's', places: ['a/b/c'] }] }).ok).toBe(true)
  })

  it('takes a line key of up to 200 characters, as long as an item id, a slash and a long key can make', () => {
    const id = `${'a'.repeat(40)}/${'k'.repeat(100)}`
    expect(id).toHaveLength(141)
    expect(read({ title: 'x', reads: [], lines: [{ key: id, omit: true }], steps: [{ title: 's', uses: [id, { line: `${'s'.repeat(150)}#2`, count: 1 }] }] }).ok).toBe(true)
    expect(problems({ title: 'x', reads: [], lines: [{ key: 'k'.repeat(201) }] })).toEqual(['lines[0].key must be 1 to 200 printable characters with no space'])
    expect(problems({ title: 'x', reads: [], steps: [{ title: 's', uses: ['k'.repeat(201)] }] })).toEqual(['steps[0].uses[0] must be 1 to 200 printable characters with no space'])
  })

  it('reads a file that begins with a byte order mark', () => {
    const read = readBooklet(`\uFEFF${JSON.stringify({ format: 1, title: 'x', reads: [], lines: [], steps: [] })}`)
    expect(read.ok).toBe(true)
  })

  it('holds a step to its rules', () => {
    const bad = (step: unknown) => problems({ title: 'x', reads: [], steps: [step] })
    expect(bad({ title: '' })).toEqual(['steps[0].title must be 1 to 120 characters on one line'])
    expect(bad({ title: 's', words: 'x'.repeat(4001) })).toEqual(['steps[0].words must be at most 4000 characters'])
    expect(bad({ title: 's', places: ['a b'] })[0]).toMatch(/^steps\[0\]\.places\[0\] must be an item id/)
    expect(bad({ title: 's', places: Array.from({ length: 51 }, () => 'a') })).toEqual(['steps[0].places must name at most 50 places'])
    expect(bad({ title: 's', uses: Array.from({ length: 101 }, () => 'k') })).toEqual(['steps[0].uses must name at most 100 lines'])
    expect(bad({ title: 's', uses: [{ line: 'k', count: 'a' }] })).toEqual(['steps[0].uses[0].count must be a number above 0 and at most 1e9'])
    expect(bad({ title: 's', uses: [{ count: 1 }] })).toEqual(['steps[0].uses[0].line must be a line key'])
    expect(bad({ title: 's', uses: [{ line: 'k', count: 1, more: 2 }] })).toEqual(['steps[0].uses[0].more is not known'])
    expect(bad({ title: 's', uses: [4] })).toEqual(['steps[0].uses[0] must be a line key or an object with a line and a count'])
    expect(bad({ title: 's', lift: [0, 0] })).toEqual(['steps[0].lift must be three numbers, none more than 10000 from 0'])
    expect(bad({ title: 's', lift: [0, 0, 10001] })).toEqual(['steps[0].lift must be three numbers, none more than 10000 from 0'])
    expect(bad({ title: 's', camera: { position: [0, 0, 1e9 + 1], target: [0, 0, 0] } })).toEqual([
      'steps[0].camera.position must be three numbers, none more than 1e9 from 0'
    ])
    expect(bad({ title: 's', camera: { position: [0, 0, 1] } })).toEqual(['steps[0].camera.target must be three numbers, none more than 1e9 from 0'])
  })

  it('holds the counts', () => {
    expect(problems({ title: 'x', reads: [], lines: Array.from({ length: MOST_LINES + 1 }, (_, i) => ({ key: `k${i}` })) })).toEqual([
      `lines must have at most ${MOST_LINES} lines`
    ])
    expect(problems({ title: 'x', reads: [], steps: Array.from({ length: MOST_STEPS + 1 }, () => ({ title: 's' })) })).toEqual([
      `steps must have at most ${MOST_STEPS} steps`
    ])
    expect(MOST_READS).toBe(16)
  })

  it('keeps a problem to one line even when the key has line breaks', () => {
    const all = problems({ title: 'x', reads: [], 'a\nb': 1 })
    expect(all).toEqual(['a b is not known'])
  })
})

describe('the rest', () => {
  it('writes the text with two spaces and a closing newline', () => {
    expect(bookletText({ a: [1] })).toBe('{\n  "a": [\n    1\n  ]\n}\n')
  })

  it('has a new booklet that reads back', () => {
    expect(NEW_BOOKLET).toEqual({ format: 1, title: 'Booklet', reads: [], lines: [], steps: [] })
    expect(read(bookletText(NEW_BOOKLET))).toEqual({ ok: true, booklet: NEW_BOOKLET })
  })

  it('has the id and key rules', () => {
    expect(ITEM_ID.test('chassis-2')).toBe(true)
    expect(ITEM_ID.test('2chassis')).toBe(false)
    expect(ITEM_ID.test('a'.repeat(41))).toBe(false)
    expect(LINE_KEY.test('M5x20/a')).toBe(true)
    expect(LINE_KEY.test('a b')).toBe(false)
  })
})
