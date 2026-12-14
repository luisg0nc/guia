// The person's changes to the step on show: its title and words, and the menu that moves, adds after and removes it.
// Each is a press that hands an edit of the booklet to `act`, which asks the main side in that same press.

import type { Edit } from '../shared/edits'
import type { Step } from '../shared/types'
import { make, press } from './dom'

/** The form that replaces the step's title and words. `typed` keeps what was typed across a redraw. */
export function stepForm(doc: Document, step: Step, typed: Record<string, string>, frozen: boolean, save: (title: string, words: string) => void, cancel: () => void): HTMLElement {
  const form = make(doc, 'div', 'guia-step-form')
  const title = make(doc, 'input', 'molda-field guia-step-title')
  title.value = typed.title ?? step.title
  title.setAttribute('aria-label', 'Title')
  title.dataset.focus = 'step-title'
  title.oninput = () => void (typed.title = title.value)
  const words = make(doc, 'textarea', 'molda-field guia-step-words')
  words.value = typed.words ?? step.words
  words.setAttribute('aria-label', 'Words')
  words.dataset.focus = 'step-words'
  words.oninput = () => void (typed.words = words.value)
  const problem = make(doc, 'p', 'guia-problem')
  problem.hidden = true
  const submit = (): void => {
    if (title.value.trim() === '') {
      problem.textContent = 'A step needs a title.'
      problem.hidden = false
      return
    }
    save(title.value.trim(), words.value)
  }
  form.onkeydown = (e) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    cancel()
  }
  const buttons = make(doc, 'div', 'guia-form')
  const saving = press(doc, 'Save', submit, 'molda-button', 'molda-button-ink')
  saving.disabled = frozen
  buttons.append(saving, press(doc, 'Cancel', cancel, 'molda-button', 'molda-button-quiet'), problem)
  form.append(title, words, buttons)
  return form
}

export interface MenuOf {
  /** The step on show, 0-based, and the last. */
  i: number
  last: number
  number: number
  /** No change of a step can be asked now. */
  frozen: boolean
  form: { editing: boolean; menu: boolean; removing: boolean }
  redraw(): void
  act(edit: Edit, shown?: number): void
}

/** "More", with the moves, the new step after and the removal, which asks first. */
export function stepMenu(doc: Document, m: MenuOf): HTMLElement {
  const box = make(doc, 'div', 'guia-menu')
  if (m.form.removing) {
    const ask = make(doc, 'span', 'guia-ask', `Remove step ${m.number}? `)
    const remove = press(doc, 'Remove', () => m.act({ op: 'remove', index: m.i }), 'molda-button', 'molda-button-ink')
    remove.disabled = m.frozen
    ask.append(
      remove,
      press(doc, 'Keep', () => {
        m.form.removing = false
        m.redraw()
      }, 'molda-button', 'molda-button-quiet')
    )
    box.append(ask)
    return box
  }
  const more = press(doc, 'More', () => {
    m.form.menu = !m.form.menu
    m.redraw()
  }, 'molda-button', 'molda-button-quiet')
  more.setAttribute('aria-haspopup', 'menu')
  more.setAttribute('aria-expanded', String(m.form.menu))
  more.disabled = m.frozen
  more.dataset.focus = 'more'
  box.append(more)
  if (!m.form.menu) return box
  const list = make(doc, 'div', 'guia-menu-list')
  list.setAttribute('role', 'menu')
  const item = (text: string, act: () => void, off = false): void => {
    const one = press(doc, text, act, 'molda-button', 'molda-button-quiet')
    one.setAttribute('role', 'menuitem')
    one.disabled = off
    one.dataset.focus = `menu:${text}`
    list.append(one)
  }
  item('Move earlier', () => m.act({ op: 'move', index: m.i, to: m.i - 1 }, m.i - 1), m.i === 0)
  item('Move later', () => m.act({ op: 'move', index: m.i, to: m.i + 1 }, m.i + 1), m.i === m.last)
  item('Add a step after', () => m.act({ op: 'add', after: m.i, title: 'New step', words: '' }, m.i + 1))
  item('Remove step', () => {
    m.form.menu = false
    m.form.removing = true
    m.redraw()
  })
  box.append(list)
  return box
}
