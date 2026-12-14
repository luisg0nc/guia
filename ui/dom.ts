// The few things the views do to the DOM, written once.

/** An element with a class and its text. */
export function make<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** A button of the app's kit, that does `act` when pressed. */
export function press(doc: Document, text: string, act: () => void, kit = 'molda-button', className = ''): HTMLButtonElement {
  const node = make(doc, 'button', [kit, className].filter(Boolean).join(' '), text)
  node.type = 'button'
  node.onclick = act
  return node
}

/** The words of whatever a call rejected with. */
export const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** `<style>` holding the sheet. */
export function styleOf(doc: Document, rules: string): HTMLStyleElement {
  return make(doc, 'style', '', rules)
}

/** Whether the key was pressed where the person is typing: a field, a menu's select or text being edited. */
export function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * Draws with `draw`, and puts the focus back on the control that had it, found by its `data-focus`: a redraw replaces
 * the elements, and a keyboard would lose its place with each press.
 */
export function keepingFocus(root: HTMLElement, draw: () => void): void {
  const active = root.ownerDocument.activeElement
  const key = active instanceof HTMLElement && root.contains(active) ? active.dataset.focus : undefined
  draw()
  if (key === undefined) return
  const again = [...root.querySelectorAll<HTMLElement>('[data-focus]')].find((one) => one.dataset.focus === key)
  again?.focus()
}
