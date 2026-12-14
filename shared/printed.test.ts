import { describe, expect, it } from 'vitest'
import { bookletHtml, listCsv } from './printed'
import { DEFAULT_LIFT } from './types'
import type { ListLine, Step, Ticks } from './types'

const line = (id: string, extra: Partial<ListLine> = {}): ListLine => ({ id, group: 'buy', count: 1, name: id, for: [], from: [], ...extra })
const step = (number: number, extra: Partial<Step> = {}): Step => ({ number, title: `Step ${number}`, words: '', places: [], uses: [], lift: DEFAULT_LIFT, ...extra })
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const FONTS = { 'barlow-latin-400-normal': new Uint8Array([1, 2, 3]), 'ibm-plex-mono-latin-400-normal': new Uint8Array([4, 5]) }

const html = (over: Partial<Parameters<typeof bookletHtml>[0]> = {}): string =>
  bookletHtml({ title: 'Lamp', lines: [], steps: [], ticks: {}, pictures: [], fonts: FONTS, ...over })

describe('bookletHtml', () => {
  const lines = [
    line('bolt', { count: 4, name: 'M4 bolt', for: ['chassis', 'motor'], supplier: { name: 'LCSC', id: 'C50506' } }),
    line('pcb', { group: 'order', name: 'Main board' }),
    line('petg', { count: 400, unit: 'g', name: 'PETG' }),
    line('body', { group: 'make', name: 'Body' })
  ]
  const steps = [step(1, { title: 'Fit the base', words: 'Press it in.\nThen turn it.', uses: [{ line: 'bolt', count: 2 }] }), step(2, { uses: [{ line: 'bolt', count: 2 }, { line: 'petg', count: 100 }] })]
  const pictures = [{ png: PNG }, { none: 'there is no window' }]

  it('is one page with no script and no address of its own', () => {
    const page = html({ lines, steps, pictures })
    expect(page).not.toMatch(/<script/i)
    expect(page.replace(/<a [^>]*>.*?<\/a>/gs, '')).not.toMatch(/https?:\/\//)
    expect(page).toMatch(/^<!doctype html>/i)
    expect(page).toContain('<title>Lamp</title>')
  })

  it('has a sheet to print: A4 landscape, a page break after each page', () => {
    const page = html({ lines, steps, pictures })
    expect(page).toContain('@page{size:A4 landscape;margin:12mm}')
    expect(page).toContain('break-after:page')
    expect(page.match(/<section class="page/g)).toHaveLength(3)
  })

  it('has the list page: title, steps, three groups with tick boxes, counts, for and supplier id', () => {
    const page = html({ lines, steps, pictures, ticks: { bolt: { count: 4, at: 'x' } } })
    expect(page).toContain('What you need')
    expect(page).toContain('2 steps')
    for (const heading of ['To buy', 'To order', 'To make']) expect(page).toContain(heading)
    expect(page).toContain('☑')
    expect(page).toContain('☐')
    expect(page).toContain('4×')
    expect(page).toContain('400 g')
    expect(page).toContain('chassis, motor')
    expect(page).toContain('C50506')
    expect(page).toMatch(/<span class="mono">C50506<\/span>/)
  })

  it('shows one step 1 step', () => {
    expect(html({ lines, steps: [steps[0]!], pictures })).toContain('1 step<')
  })

  it('a tick that fell behind its line is not ticked', () => {
    const ticks: Ticks = { bolt: { count: 2, at: 'x' } }
    expect(html({ lines: [lines[0]!], ticks })).not.toContain('☑')
  })

  it('embeds the picture as a data address and says why a step has none', () => {
    const page = html({ lines, steps, pictures })
    expect(page).toContain(`data:image/png;base64,${Buffer.from(PNG).toString('base64')}`)
    expect(page).toContain('there is no window')
  })

  it('has a step page: its uses in a box, the number, the title and the words', () => {
    const page = html({ lines, steps, pictures })
    expect(page).toContain('<b>2×</b>')
    expect(page).toContain('M4 bolt')
    expect(page).toContain('<b>100 g</b>')
    expect(page).toContain('Fit the base')
    expect(page).toContain('Press it in.\nThen turn it.')
    expect(page).toMatch(/<div class="num">2<\/div>/)
  })

  it('says in one line under a step what it places, and nothing for a step that places nothing', () => {
    const placing = [step(1, { title: 'Base', places: ['chassis'] }), step(2, { title: 'Lid', places: ['chassis/lid', 'motor-mount'] }), step(3, { title: 'Words only' })]
    const page = html({ lines, steps: placing, pictures: [{ png: PNG }, { png: PNG }, { png: PNG }] })
    expect(page).toContain('<p class="placed">Placed in this step: chassis</p>')
    expect(page).toContain('<p class="placed">Placed in this step: lid, motor-mount</p>')
    expect(page.match(/Placed in this step/g)).toHaveLength(2)
    expect(page).toContain('.placed{')
  })

  it('escapes the names of what a step places', () => {
    const page = html({ lines, steps: [step(1, { places: ['chassis/<b>"x"&'] })], pictures: [{ png: PNG }] })
    expect(page).toContain('Placed in this step: &lt;b&gt;&quot;x&quot;&amp;')
    expect(page).not.toContain('<b>"x"')
  })

  it('marks a use new only at the first step that lights its line', () => {
    const page = html({ lines, steps, pictures })
    const [, , first, second] = page.split('<section class="page')
    expect(first).toMatch(/class="use new"[^>]*>\s*<b>2×<\/b>\s*M4 bolt/)
    expect(second).toMatch(/class="use"[^>]*>\s*<b>2×<\/b>\s*M4 bolt/)
    expect(second).toMatch(/class="use new"[^>]*>\s*<b>100 g<\/b>\s*PETG/)
  })

  it('embeds the fonts it was given, by name', () => {
    const page = html({ lines, steps, pictures })
    expect(page).toContain(`data:font/woff2;base64,${Buffer.from([1, 2, 3]).toString('base64')}`)
    expect(page).toContain(`data:font/woff2;base64,${Buffer.from([4, 5]).toString('base64')}`)
    expect(page.match(/@font-face/g)).toHaveLength(2)
  })

  it('escapes every text', () => {
    const bad = '<b>&"\'x'
    const page = html({
      title: bad,
      lines: [line('l', { name: bad, for: [bad], supplier: { name: bad, id: bad } })],
      steps: [step(1, { title: bad, words: bad, uses: [{ line: 'l', count: 1 }, { line: bad, count: 1 }] })],
      pictures: [{ none: bad }]
    })
    expect(page).not.toContain('<b>&')
    expect(page).toContain('&lt;b&gt;&amp;&quot;&#39;x')
    expect(page).not.toMatch(/<b>&"/)
  })

  it('keeps a supplier link only for an http or https address, escaped', () => {
    const page = html({
      lines: [
        line('a', { supplier: { name: 'Shop', id: '1', url: 'https://shop.example/p?a=1&b="2"' } }),
        line('b', { supplier: { name: 'Bad', url: 'javascript:alert(1)' } }),
        line('c', { supplier: { name: 'Plain', url: 'http://shop.example/x' } })
      ]
    })
    expect(page).toContain('<a href="https://shop.example/p?a=1&amp;b=&quot;2&quot;" rel="noreferrer">')
    expect(page).toContain('<a href="http://shop.example/x" rel="noreferrer">')
    expect(page).not.toContain('javascript:')
    expect(page).toContain('Bad')
  })

  it('has a list page and no step page for a booklet with no steps', () => {
    const page = html({ lines })
    expect(page.match(/<section class="page/g)).toHaveLength(1)
    expect(page).toContain('0 steps')
  })
})

describe('listCsv', () => {
  const HEADER = 'group,count,unit,name,for,supplier,supplier id,link,in hand'

  it('has the header, CRLF ends and a row a line', () => {
    const csv = listCsv(
      [line('bolt', { count: 4, name: 'M4 bolt', for: ['a', 'b'], supplier: { name: 'LCSC', id: 'C1', url: 'https://x.example/c1' } }), line('petg', { group: 'make', unit: 'g', count: 400, name: 'PETG' })],
      { bolt: { count: 4, at: 'x' } }
    )
    expect(csv).toBe(`${HEADER}\r\nbuy,4,,M4 bolt,a; b,LCSC,C1,https://x.example/c1,yes\r\nmake,400,g,PETG,,,,,no\r\n`)
  })

  it('quotes a cell with a comma, a quote or a line break', () => {
    const csv = listCsv([line('a', { name: 'Bolt, "M3"' }), line('b', { name: 'two\nlines' }), line('c', { name: 'one\rtwo' })], {})
    expect(csv).toContain('"Bolt, ""M3"""')
    expect(csv).toContain('"two\nlines"')
    expect(csv).toContain('"one\rtwo"')
  })

  it('puts a quote before a cell that a sheet would run', () => {
    const row = (name: string): string => listCsv([line('a', { name })], {}).split('\r\n')[1]!
    expect(row('=SUM(A1)')).toBe("buy,1,,'=SUM(A1),,,,,no")
    expect(row('+1')).toContain(",'+1,")
    expect(row('-1')).toContain(",'-1,")
    expect(row('@x')).toContain(",'@x,")
    expect(row('\tx')).toContain(",'\tx,")
    expect(listCsv([line('a', { name: '\rx' })], {})).toContain(',"\'\rx",')
  })

  it('says a tick that fell behind is not in hand', () => {
    expect(listCsv([line('a', { count: 4 })], { a: { count: 2, at: 'x' } })).toContain(',no\r\n')
  })
})
