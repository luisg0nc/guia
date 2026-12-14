// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { Edit } from '../shared/edits'
import { renderList } from './list'
import { line, pageData } from './testUi'

function drawn(data = pageData(), over: Partial<Parameters<typeof renderList>[2]> = {}) {
  const el = document.createElement('div')
  document.body.append(el)
  const ticks: Array<[string, boolean]> = []
  const edits: Edit[] = []
  const rebuilds: number[] = []
  const opts = { lit: new Set<string>(), onTick: (id: string, on: boolean) => ticks.push([id, on]), onEdit: (edit: Edit) => edits.push(edit), onRebuild: () => rebuilds.push(1), ...over }
  const draw = (next = data) => renderList(el, next, opts)
  draw()
  return { el, ticks, edits, rebuilds, draw }
}

const button = (el: ParentNode, name: string): HTMLButtonElement => {
  const found = [...el.querySelectorAll('button')].find((one) => one.textContent === name)
  if (!found) throw new Error(`No button ${name}`)
  return found
}
const row = (el: ParentNode, id: string): HTMLElement => el.querySelector(`.guia-row[data-id="${id}"]`)!
const type = (input: HTMLInputElement | HTMLSelectElement, value: string): void => void (input.value = value)

describe('the list column', () => {
  it('draws a count with its unit, the for line, a make line with its build, and a supplier id', () => {
    const data = pageData()
    data.list!.lines.push(line('petg', { count: 310, unit: 'g', name: 'PETG filament', for: ['chassis', 'body'] }))
    const { el } = drawn(data)
    expect(row(el, 'petg').querySelector('.guia-qty')!.textContent).toBe('310 g')
    expect(row(el, 'petg').querySelector('.guia-for')!.textContent).toBe('chassis, body')
    expect(row(el, 'chassis').querySelector('.guia-for')!.textContent).toContain('#12')
    expect(row(el, 'chassis').querySelector('.guia-for')!.textContent).toContain('print, 6 h')
    expect(row(el, 'screw').querySelector('.guia-for .guia-mono')!.textContent).toBe('C50506')
  })

  it('lights the rows asked, and no other', () => {
    const { el } = drawn(pageData(), { lit: new Set(['screw']) })
    expect([...el.querySelectorAll('.guia-row[data-lit]')].map((one) => (one as HTMLElement).dataset.id)).toEqual(['screw'])
  })

  it("sets the meter to what is in hand", () => {
    const { el } = drawn()
    expect((el.querySelector('.guia-meter > i') as HTMLElement).style.width).toBe(`${(100 / 3).toFixed(1)}%`)
  })

  it('says nothing is needed with no lines, and still offers a line to add', () => {
    const data = pageData()
    data.list!.lines = []
    const { el } = drawn(data)
    expect(el.textContent).toContain('Nothing needed yet.')
    expect(button(el, 'Add a line')).toBeTruthy()
  })

  it('leaves out a line, and puts one back from Left out', () => {
    const data = pageData()
    data.list!.omitted = [line('tape', { name: 'tape' })]
    const { el, edits, draw } = drawn(data)
    button(el, 'Leave out').click()
    expect(edits).toEqual([{ op: 'omit', key: 'motor', omit: true }])
    expect(el.textContent).not.toContain('Put back')
    button(el, 'Left out (1)').click()
    draw()
    expect(el.textContent).toContain('tape')
    button(el, 'Put back').click()
    expect(edits[1]).toEqual({ op: 'omit', key: 'tape', omit: false })
  })

  it('edits a count and a name, sending only what changed, and Cancel changes nothing', () => {
    const { el, edits } = drawn()
    button(row(el, 'screw'), 'Edit').click()
    const [count, name] = [row(el, 'screw').querySelector('input.guia-edit-count') as HTMLInputElement, row(el, 'screw').querySelector('input.guia-edit-name') as HTMLInputElement]
    expect([count.value, name.value]).toEqual(['4', 'M2×6 screw'])
    button(row(el, 'screw'), 'Cancel').click()
    expect(row(el, 'screw').querySelector('input')).toBeNull()
    expect(edits).toEqual([])
    button(row(el, 'screw'), 'Edit').click()
    type(row(el, 'screw').querySelector('input.guia-edit-count')!, '6')
    button(row(el, 'screw'), 'Save').click()
    expect(edits).toEqual([{ op: 'line', key: 'screw', fields: { count: 6 } }])
  })

  it('refuses a count that is not a number above 0, in words, and sends nothing', () => {
    const { el, edits } = drawn()
    button(row(el, 'screw'), 'Edit').click()
    type(row(el, 'screw').querySelector('input.guia-edit-count')!, 'many')
    button(row(el, 'screw'), 'Save').click()
    expect(edits).toEqual([])
    expect(row(el, 'screw').textContent).toContain('A count is a number above 0.')
  })

  it('adds a line of its own', () => {
    const { el, edits } = drawn()
    button(el, 'Add a line').click()
    type(el.querySelector('input.guia-add-count')!, '3')
    type(el.querySelector('input.guia-add-name')!, 'zip tie')
    type(el.querySelector('select.guia-add-group')!, 'order')
    button(el, 'Add').click()
    expect(edits).toEqual([{ op: 'own', group: 'order', count: 3, name: 'zip tie' }])
  })

  it('does not add a line with no name', () => {
    const { el, edits } = drawn()
    button(el, 'Add a line').click()
    type(el.querySelector('input.guia-add-count')!, '3')
    button(el, 'Add').click()
    expect(edits).toEqual([])
  })

  it('keeps an open form and the focus across a redraw', () => {
    const { el, draw } = drawn()
    button(row(el, 'screw'), 'Edit').click()
    draw()
    expect(row(el, 'screw').querySelector('input.guia-edit-count')).not.toBeNull()
    const tick = row(el, 'motor').querySelector('.guia-tick') as HTMLButtonElement
    tick.focus()
    draw()
    expect(document.activeElement).toBe(row(el, 'motor').querySelector('.guia-tick'))
  })

  it('offers no edit where the source cannot be changed', () => {
    const { el } = drawn(pageData(), { canEdit: false })
    expect(el.querySelector('.guia-row-actions')).toBeNull()
    expect([...el.querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Add a line')
  })

  it('presses a tick on a key too, and asks the opposite of what it shows', () => {
    const { el, ticks } = drawn()
    const tick = (id: string) => row(el, id).querySelector('.guia-tick') as HTMLButtonElement
    tick('screw').click()
    tick('motor').click()
    expect(ticks).toEqual([['screw', true], ['motor', false]])
  })
})
