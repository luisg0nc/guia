// The `steps` view: Bancada. The list stands down the left; the work is the pegs of the steps, the step drawn by the app
// in 3D, and the step's words with Back and "Done, next step". Every change of the booklet is one press that asks the
// main side to write the source (`Session.edit`).

import type { Stage, StageCamera } from '@molda/sdk'
import type { StagedView, UiHost, ViewDef } from '@molda/sdk/ui'
import { litLines, stageFor } from '../shared/stage'
import type { Edit } from '../shared/edits'
import type { ListFile, Step } from '../shared/types'
import { LIST_CSS, PAGE_CSS } from './css'
import { keepingFocus, make, press, styleOf, typing, wordsOf } from './dom'
import { renderList } from './list'
import { openSession } from './session'
import { stepForm, stepMenu } from './stepEdit'

/** The step on show for each item, for the run: the window's, in no file. */
const shown = new Map<string, number>()

/** Forgets which step each item was on, for a test. */
export const resetShown = (): void => shown.clear()

const clamp = (at: number, steps: number): number => Math.max(0, Math.min(at, steps - 1))

export function stepsView(host: UiHost): ViewDef {
  return {
    mount(el, ctx) {
      const doc = el.ownerDocument
      const item = ctx.item.id
      const root = make(doc, 'div', 'guia-root guia-ban')
      const listEl = make(doc, 'div', 'guia-list')
      const work = make(doc, 'div', 'guia-work')
      const cover = make(doc, 'div', 'guia-cover')
      const stale = make(doc, 'p', 'guia-stale')
      const rail = make(doc, 'div', 'guia-rail')
      const view = make(doc, 'div', 'guia-view')
      const stageEl = make(doc, 'div', 'guia-stage')
      const words = make(doc, 'div', 'guia-view-words')
      const chip = make(doc, 'span', 'guia-chip', '3D · drag to turn')
      const keep = press(doc, 'Keep this angle', () => {}, 'molda-button', 'molda-button-quiet guia-keep')
      const foot = make(doc, 'div', 'guia-foot')
      const said = make(doc, 'p', 'guia-said')
      said.setAttribute('role', 'status')
      view.tabIndex = 0
      view.setAttribute('aria-label', 'The step in 3D')
      view.append(stageEl, words, chip, keep)
      work.append(stale, rail, view, foot, said)
      root.append(listEl, work, cover)
      el.replaceChildren(styleOf(doc, LIST_CSS + PAGE_CSS), root)

      let staged: StagedView | null = null
      /** What the staged view shows now: the build and the step. */
      let stagedAt = ''
      /** The step the staged view was last given. */
      let stagedStep = -1
      let viewProblem = ''
      const form = { editing: false, menu: false, removing: false, typed: {} as Record<string, string> }
      let stopped = false

      const session = openSession(host, item, () => redraw())

      const put = (at: number): void => {
        shown.set(item, at)
        Object.assign(form, { editing: false, menu: false, removing: false, typed: {} })
      }

      function stage(steps: Step[], i: number, lines: ListFile): void {
        const at = `${session.data!.build}:${i}`
        if (staged && at === stagedAt) return
        const next: Stage = stageFor(steps, i, lines.lines)
        const camera: StageCamera | undefined = steps[i]?.camera
        viewProblem = ''
        try {
          if (staged && (camera || stagedStep === i)) {
            // Another build of the same step, or a step with its own angle: the view stays and is handed the stage.
            staged.set(next)
            if (camera) staged.camera.set(camera)
          } else {
            // A first view, or a step that keeps no angle: a new view, so that the app frames what this step stages.
            staged?.dispose()
            staged = null
            staged = host.scene.stage!(stageEl, next, camera ? { camera } : undefined)
          }
          stagedAt = at
          stagedStep = i
        } catch (e) {
          viewProblem = wordsOf(e)
        }
      }

      /** Asks for the change in this press, and moves to the step it leaves on show only once it is made. */
      function run(edit: Edit, at?: number): void {
        void session.edit(edit).then((made) => {
          if (stopped) return
          if (made && at !== undefined) put(at)
          redraw()
        })
      }

      function redraw(): void {
        if (stopped) return
        keepingFocus(root, draw)
      }

      function draw(): void {
        const data = session.data
        const ready = data !== null && data.list !== null
        cover.hidden = ready
        listEl.hidden = !ready
        work.hidden = !ready
        if (!data || !data.list) {
          cover.textContent = data ? session.notBuilt : session.failed
          return
        }
        const list = data.list
        const steps = data.steps
        const i = clamp(shown.get(item) ?? 0, steps.length)
        const step: Step | undefined = steps[i]
        const canEdit = session.canEdit
        // A step is named by its number, which means what it says only against the file the steps were made from.
        const frozen = !canEdit || session.busy || !session.stepsAreFile
        stale.hidden = !(canEdit && !session.busy && !session.stepsAreFile && !session.ownWrite && data.build !== null)
        stale.textContent = stale.hidden ? '' : `These steps are from build #${data.build}. booklet.json has changed since, so they cannot be changed here until it is built again.`

        renderList(listEl, data, {
          lit: step ? litLines(step, list.lines) : new Set(),
          onTick: (id, on) => session.tick(id, on),
          onEdit: (edit) => session.edit(edit),
          behind: session.behind,
          onRebuild: () => session.rebuild(),
          canEdit
        })

        // The pegs.
        rail.hidden = steps.length === 0
        rail.replaceChildren(
          ...steps.flatMap((one, j) => {
            const peg = make(doc, 'button', 'guia-peg', String(one.number))
            peg.type = 'button'
            peg.setAttribute('aria-label', `Step ${one.number}: ${one.title}`)
            if (j === i) peg.setAttribute('aria-current', 'step')
            if (j < i) peg.dataset.before = ''
            peg.dataset.focus = `peg:${j}`
            peg.onclick = () => {
              put(j)
              redraw()
            }
            if (j === 0) return [peg]
            const wire = make(doc, 'span', 'guia-wire')
            if (j <= i) wire.dataset.before = ''
            return [wire, peg]
          })
        )

        // The view.
        const can3d = typeof host.scene.stage === 'function'
        const drawn = step !== undefined && can3d
        if (drawn) stage(steps, i, list)
        const plain = !drawn || staged === null
        view.toggleAttribute('data-plain', plain)
        chip.hidden = plain
        keep.hidden = plain
        keep.disabled = frozen
        keep.onclick = () => run({ op: 'camera', index: i, camera: staged!.camera.get() })
        words.hidden = !plain
        words.replaceChildren()
        if (steps.length === 0) {
          words.append(make(doc, 'p', '', 'No steps yet. Ask Claude to write them, or add one.'))
          const add = press(doc, 'Add a step', () => run({ op: 'add', after: -1, title: 'New step', words: '' }, 0), 'molda-button', 'molda-button-ink')
          add.disabled = frozen
          words.append(add)
        } else if (!can3d) words.append(make(doc, 'p', '', 'This MOLDA cannot show the steps in 3D.'))

        // The foot.
        if (!step) {
          foot.hidden = true
          foot.replaceChildren()
        } else {
          foot.hidden = false
          const act = (edit: Edit, at?: number): void => run(edit, at ?? i)
          const text = make(doc, 'div', 'guia-foot-text')
          if (form.editing) {
            text.append(stepForm(doc, step, form.typed, frozen, (title, text2) => act({ op: 'step', index: i, title, words: text2 }), () => {
              form.editing = false
              form.typed = {}
              redraw()
            }))
          } else {
            const head = make(doc, 'div', 'guia-foot-head')
            const edit = press(doc, 'Edit step', () => {
              form.editing = true
              form.menu = false
              redraw()
            }, 'molda-button', 'molda-button-quiet guia-edit-step')
            edit.disabled = frozen
            edit.dataset.focus = 'edit-step'
            head.append(make(doc, 'strong', 'guia-foot-title', `${step.number} · ${step.title}`), edit, stepMenu(doc, { i, last: steps.length - 1, number: step.number, frozen, form, redraw, act }))
            text.append(head, make(doc, 'p', 'guia-foot-words', step.words))
          }
          const back = press(doc, 'Back', () => {
            put(i - 1)
            redraw()
          }, 'guia-back')
          back.disabled = i === 0
          back.dataset.focus = 'back'
          const last = i === steps.length - 1
          const go = press(doc, last ? 'Last step' : 'Done, next step', () => {
            put(i + 1)
            redraw()
          }, 'guia-go')
          go.disabled = last
          go.dataset.focus = 'go'
          foot.replaceChildren(text, back, go)
        }
        said.textContent = session.said || viewProblem
      }

      root.addEventListener('keydown', (e) => {
        const data = session.data
        if (!data || data.steps.length === 0 || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
        const at = clamp(shown.get(item) ?? 0, data.steps.length)
        const to = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : null
        if (to === null) return
        e.preventDefault()
        if (to < 0 || to >= data.steps.length) return
        put(to)
        redraw()
      })
      root.addEventListener('pointerdown', (e) => {
        if (!form.menu || (e.target instanceof Node && root.querySelector('.guia-menu')?.contains(e.target))) return
        form.menu = false
        redraw()
      })

      // Narrow: the list above the work.
      const watch = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => root.classList.toggle('guia-narrow', (entries.at(-1)?.contentRect.width ?? Infinity) < 720)) : null
      watch?.observe(el)

      return () => {
        stopped = true
        session.stop()
        watch?.disconnect()
        staged?.dispose()
        el.replaceChildren()
      }
    }
  }
}
