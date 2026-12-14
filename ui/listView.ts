// The `list` view: "What you need" at the page's width, for buying. The list column and nothing else, with no step to light.

import type { UiHost, ViewDef } from '@molda/sdk/ui'
import { LIST_CSS, PAGE_CSS } from './css'
import { make, styleOf } from './dom'
import { renderList } from './list'
import { openSession } from './session'

export function listView(host: UiHost): ViewDef {
  return {
    mount(el, ctx) {
      const doc = el.ownerDocument
      const root = make(doc, 'div', 'guia-root guia-listview')
      const list = make(doc, 'div', 'guia-list')
      const cover = make(doc, 'div', 'guia-cover')
      const said = make(doc, 'p', 'guia-said')
      said.setAttribute('role', 'status')
      root.append(list, cover, said)
      el.replaceChildren(styleOf(doc, LIST_CSS + PAGE_CSS), root)

      const session = openSession(host, ctx.item.id, () => {
        const data = session.data
        const ready = data !== null && data.list !== null
        list.hidden = !ready
        cover.hidden = ready
        said.textContent = session.said
        if (!data || !data.list) {
          cover.textContent = data ? session.notBuilt : session.failed
          return
        }
        renderList(list, data, {
          lit: new Set(),
          onTick: (id, on) => session.tick(id, on),
          onEdit: (edit) => session.edit(edit),
          behind: session.behind,
          onRebuild: () => session.rebuild(),
          canEdit: session.canEdit
        })
      })
      return () => {
        session.stop()
        el.replaceChildren()
      }
    }
  }
}
