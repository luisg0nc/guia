// The list column: "What you need", with its meter, its groups, ticks and the person's changes to lines. The steps view
// stands it down its left and the list view fills the page with it. All it does to the booklet it hands to `onEdit`,
// which the view calls the host with in the same press.

import type { Edit } from '../shared/edits'
import { countWords, inHand, tickOf, tickWords } from '../shared/ticks'
import type { Group, ListLine, PageData } from '../shared/types'
import { keepingFocus, make, press } from './dom'

export interface ListOpts {
  /** The ids of the lines the step on show is about. */
  lit: Set<string>
  onTick(id: string, on: boolean): void
  onEdit(edit: Edit): void
  /** The items the booklet reads whose builds are newer than the booklet's own. */
  behind?: string[]
  onRebuild?(): void
  /** False where the source cannot be changed: no edit, no leave out, no new line. */
  canEdit?: boolean
}

const GROUPS: Array<[Group, string]> = [
  ['buy', 'To buy'],
  ['order', 'To order'],
  ['make', 'To make']
]

/** What the column remembers between draws: the form that is open, what was typed in it, and what is folded. */
interface Memory {
  data: PageData
  opts: ListOpts
  editing: string | null
  adding: boolean
  leftOut: boolean
  problem: { at: string; words: string } | null
  typed: Record<string, string>
}

const memories = new WeakMap<HTMLElement, Memory>()

const qtyOf = (line: ListLine): string => (line.unit ? countWords(line) : `${line.count}×`)

/** A field that keeps what was typed in it across a redraw. */
function field(m: Memory, doc: Document, className: string, key: string, initial: string, label: string): HTMLInputElement {
  const input = make(doc, 'input', `molda-field ${className}`)
  input.value = m.typed[key] ?? initial
  input.setAttribute('aria-label', label)
  input.dataset.focus = key
  input.oninput = () => void (m.typed[key] = input.value)
  return input
}

/** What a line says under its name: what it is for, which build of what it makes, its words and its supplier. */
function forLine(doc: Document, line: ListLine): HTMLElement {
  const out = make(doc, 'span', 'guia-for')
  const parts: Array<Array<Node | string>> = []
  if (line.for.length > 0) parts.push([line.for.join(', ')])
  if (line.group === 'make' && line.from.length > 0) parts.push([make(doc, 'span', 'guia-mono', [...new Set(line.from.map((f) => `#${f.build}`))].join(' '))])
  if (line.words) parts.push([line.words])
  if (line.supplier) parts.push(line.supplier.id ? [`${line.supplier.name} `, make(doc, 'span', 'guia-mono', line.supplier.id)] : [line.supplier.name])
  parts.forEach((part, i) => out.append(...(i > 0 ? [' · '] : []), ...part))
  return out
}

function submitOnEnter(input: HTMLElement, save: () => void, cancel: () => void): void {
  input.onkeydown = (e) => {
    if (e.key === 'Enter') save()
    else if (e.key === 'Escape') cancel()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
}

function editForm(m: Memory, doc: Document, line: ListLine, redraw: () => void): HTMLElement {
  const form = make(doc, 'div', 'guia-form')
  const count = field(m, doc, 'guia-edit-count', 'edit-count', String(line.count), 'Count')
  const name = field(m, doc, 'guia-edit-name', 'edit-name', line.name, 'Name')
  const close = (): void => {
    m.editing = null
    m.problem = null
    m.typed = {}
    redraw()
  }
  const save = (): void => {
    const n = Number(count.value.trim().replace(',', '.'))
    const words = name.value.trim()
    if (!Number.isFinite(n) || n <= 0 || count.value.trim() === '') m.problem = { at: line.id, words: 'A count is a number above 0.' }
    else if (words === '') m.problem = { at: line.id, words: 'A line needs a name.' }
    else {
      const fields: { count?: number; name?: string } = {}
      if (n !== line.count) fields.count = n
      if (words !== line.name) fields.name = words
      if (Object.keys(fields).length > 0) m.opts.onEdit({ op: 'line', key: line.id, fields })
      return close()
    }
    redraw()
  }
  for (const input of [count, name]) submitOnEnter(input, save, close)
  const save1 = press(doc, 'Save', save, 'molda-button', 'molda-button-ink')
  form.append(count, name, save1, press(doc, 'Cancel', close, 'molda-button', 'molda-button-quiet'))
  if (m.problem?.at === line.id) form.append(make(doc, 'p', 'guia-problem', m.problem.words))
  return form
}

function rowOf(m: Memory, doc: Document, line: ListLine, redraw: () => void): HTMLElement {
  const { data, opts } = m
  const state = tickOf(line, data.ticks)
  const row = make(doc, 'div', 'guia-row')
  row.dataset.id = line.id
  if (opts.lit.has(line.id)) row.dataset.lit = ''

  const tick = make(doc, 'button', 'guia-tick')
  tick.type = 'button'
  tick.setAttribute('role', 'checkbox')
  tick.setAttribute('aria-checked', String(state.ticked))
  tick.setAttribute('aria-label', line.name)
  tick.dataset.focus = `tick:${line.id}`
  tick.onclick = () => opts.onTick(line.id, !state.ticked)

  const name = make(doc, 'div', 'guia-nm')
  name.append(make(doc, 'span', '', line.name), forLine(doc, line))
  const had = tickWords(line, state)
  if (had) name.append(make(doc, 'span', 'guia-had', had))
  row.append(tick, make(doc, 'span', 'guia-qty', qtyOf(line)), name)

  if (opts.canEdit === false) return row
  if (m.editing === line.id) {
    row.append(editForm(m, doc, line, redraw))
    return row
  }
  const actions = make(doc, 'div', 'guia-row-actions')
  const edit = press(doc, 'Edit', () => {
    m.editing = line.id
    m.problem = null
    m.typed = {}
    redraw()
  }, 'molda-button', 'molda-button-quiet')
  edit.dataset.focus = `edit:${line.id}`
  const leave = press(doc, 'Leave out', () => opts.onEdit({ op: 'omit', key: line.id, omit: true }), 'molda-button', 'molda-button-quiet')
  leave.dataset.focus = `leave:${line.id}`
  actions.append(edit, leave)
  row.append(actions)
  return row
}

function addForm(m: Memory, doc: Document, redraw: () => void): HTMLElement {
  const box = make(doc, 'div', 'guia-add')
  if (!m.adding) {
    const open = press(doc, 'Add a line', () => {
      m.adding = true
      m.problem = null
      m.typed = {}
      redraw()
    }, 'molda-button', 'molda-button-quiet')
    open.dataset.focus = 'add-open'
    box.append(open)
    return box
  }
  const form = make(doc, 'div', 'guia-form')
  const count = field(m, doc, 'guia-add-count', 'add-count', '1', 'Count')
  const name = field(m, doc, 'guia-add-name', 'add-name', '', 'Name')
  const group = make(doc, 'select', 'molda-field guia-add-group')
  group.setAttribute('aria-label', 'Group')
  for (const [id, words] of GROUPS) group.append(Object.assign(make(doc, 'option', '', words), { value: id }))
  group.value = m.typed['add-group'] ?? 'buy'
  group.dataset.focus = 'add-group'
  group.onchange = () => void (m.typed['add-group'] = group.value)
  const close = (): void => {
    m.adding = false
    m.problem = null
    m.typed = {}
    redraw()
  }
  const add = (): void => {
    const n = Number(count.value.trim().replace(',', '.'))
    const words = name.value.trim()
    if (!Number.isFinite(n) || n <= 0 || count.value.trim() === '' || words === '') {
      m.problem = { at: 'add', words: 'A line needs a count above 0 and a name.' }
      return redraw()
    }
    m.opts.onEdit({ op: 'own', group: group.value as Group, count: n, name: words })
    close()
  }
  for (const input of [count, name]) submitOnEnter(input, add, close)
  form.append(count, name, group, press(doc, 'Add', add, 'molda-button', 'molda-button-ink'), press(doc, 'Cancel', close, 'molda-button', 'molda-button-quiet'))
  if (m.problem?.at === 'add') form.append(make(doc, 'p', 'guia-problem', m.problem.words))
  box.append(form)
  return box
}

function leftOut(m: Memory, doc: Document, redraw: () => void): HTMLElement | null {
  const omitted = m.data.list?.omitted ?? []
  if (omitted.length === 0) return null
  const box = make(doc, 'div', 'guia-foldout')
  const toggle = press(doc, `Left out (${omitted.length})`, () => {
    m.leftOut = !m.leftOut
    redraw()
  }, 'molda-button', 'molda-button-quiet')
  toggle.setAttribute('aria-expanded', String(m.leftOut))
  toggle.dataset.focus = 'left-out'
  box.append(toggle)
  if (m.leftOut) {
    for (const line of omitted) {
      const row = make(doc, 'div', 'guia-row')
      row.dataset.id = line.id
      row.append(make(doc, 'span', 'guia-qty', qtyOf(line)), make(doc, 'div', 'guia-nm', line.name))
      if (m.opts.canEdit !== false) {
        const back = press(doc, 'Put back', () => m.opts.onEdit({ op: 'omit', key: line.id, omit: false }), 'molda-button', 'molda-button-quiet')
        back.dataset.focus = `back:${line.id}`
        row.append(back)
      }
      box.append(row)
    }
  }
  return box
}

function draw(el: HTMLElement, m: Memory): void {
  const doc = el.ownerDocument
  const redraw = (): void => renderList(el, m.data, m.opts)
  const lines = m.data.list?.lines ?? []
  const have = inHand(lines, m.data.ticks)
  const out: Node[] = []

  const behind = m.opts.behind ?? []
  if (behind.length > 0) {
    const late = make(doc, 'p', 'guia-late', `Out of date: ${behind.join(', ')} built since.`)
    if (m.opts.onRebuild) late.append(press(doc, 'Rebuild', () => m.opts.onRebuild!()))
    out.push(late)
  }

  const head = make(doc, 'div', 'guia-head')
  head.append(make(doc, 'b', '', 'What you need'), make(doc, 'span', 'guia-count', `${have.have} of ${have.of} in hand`))
  const meter = make(doc, 'div', 'guia-meter')
  const fill = make(doc, 'i')
  fill.style.width = `${have.of === 0 ? 0 : ((have.have / have.of) * 100).toFixed(1)}%`
  meter.append(fill)
  out.push(head, meter)

  if (lines.length === 0) out.push(make(doc, 'p', 'guia-empty', 'Nothing needed yet.'))
  for (const [group, words] of GROUPS) {
    const here = lines.filter((line) => line.group === group)
    if (here.length === 0) continue
    out.push(make(doc, 'h4', 'guia-grp', words), ...here.map((line) => rowOf(m, doc, line, redraw)))
  }
  const folded = leftOut(m, doc, redraw)
  if (folded) out.push(folded)
  if (m.opts.canEdit !== false) out.push(addForm(m, doc, redraw))
  el.replaceChildren(...out)
}

/** Draws the list column into `el`, whole. It keeps its open form, what was typed and what is folded for `el`, and the focus. */
export function renderList(el: HTMLElement, data: PageData, opts: ListOpts): void {
  const m = memories.get(el) ?? { data, opts, editing: null, adding: false, leftOut: false, problem: null, typed: {} }
  memories.set(el, m)
  m.data = data
  m.opts = opts
  keepingFocus(el, () => draw(el, m))
}
