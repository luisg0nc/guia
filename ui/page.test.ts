// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { stageFor } from '../shared/stage'
import { activate } from './index'
import { resetShown } from './page'
import { ITEM, pageData, SHA, uiRig, viewContext } from './testUi'

type Rig = ReturnType<typeof uiRig>
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(resetShown)

async function mounted(rig: Rig = uiRig(), view = 'booklet/steps') {
  activate(rig.host)
  const el = document.createElement('div')
  document.body.append(el)
  const unmount = rig.views.get(view)!.mount(el, viewContext())
  await vi.waitFor(() => expect(rig.of('booklet').length).toBeGreaterThan(0))
  await flush()
  return { el, rig, unmount }
}

const button = (el: ParentNode, name: string | RegExp): HTMLButtonElement => {
  const found = [...el.querySelectorAll('button')].find((one) => (typeof name === 'string' ? one.textContent === name : name.test(one.textContent ?? '')))
  if (!found) throw new Error(`No button ${String(name)}`)
  return found
}
const row = (el: ParentNode, id: string): HTMLElement => el.querySelector(`.guia-row[data-id="${id}"]`)!
const foot = (el: HTMLElement): string => el.querySelector('.guia-foot-title')!.textContent!
const status = (el: HTMLElement): string => el.querySelector('[role="status"]')!.textContent!

describe('the steps view', () => {
  it('says how much is in hand, with the lines grouped', async () => {
    const { el } = await mounted()
    expect(el.querySelector('.guia-head')!.textContent).toBe('What you need1 of 3 in hand')
    expect([...el.querySelectorAll('h4.guia-grp')].map((h) => h.textContent)).toEqual(['To buy', 'To make'])
    expect(row(el, 'motor').querySelector('.guia-tick')!.getAttribute('aria-checked')).toBe('true')
    expect(row(el, 'screw').querySelector('.guia-tick')!.getAttribute('aria-checked')).toBe('false')
    expect(row(el, 'motor').querySelector('.guia-qty')!.textContent).toBe('2×')
    expect(row(el, 'screw').textContent).toContain('C50506')
  })

  it("lights the step's lines, and others as the step changes", async () => {
    const { el } = await mounted()
    const lit = (): string[] => [...el.querySelectorAll('.guia-row[data-lit]')].map((one) => (one as HTMLElement).dataset.id!)
    expect(lit()).toEqual(['chassis'])
    button(el, 'Done, next step').click()
    expect(lit()).toEqual(['motor'])
  })

  it('shows the pegs, the one on show named, and goes to a step by its peg', async () => {
    const { el } = await mounted()
    const pegs = [...el.querySelectorAll('button.guia-peg')]
    expect(pegs.map((p) => p.getAttribute('aria-label'))).toEqual(['Step 1: Print the chassis', 'Step 2: Motors into the mounts'])
    expect(pegs[0]!.getAttribute('aria-current')).toBe('step')
    ;(pegs[1] as HTMLButtonElement).click()
    expect(foot(el)).toBe('2 · Motors into the mounts')
    expect(el.querySelectorAll('button.guia-peg')[1]!.getAttribute('aria-current')).toBe('step')
  })

  it('stages the first step, and sets the stage on the same view when the next step keeps a camera', async () => {
    const rig = uiRig()
    rig.data.steps[1]!.camera = { position: [1, 2, 3], target: [4, 5, 6] }
    const { el } = await mounted(rig)
    const data = pageData()
    expect(rig.staged).toHaveLength(1)
    expect(rig.staged[0]!.stage).toEqual(stageFor(data.steps, 0, data.list!.lines))
    button(el, 'Done, next step').click()
    expect(rig.staged).toHaveLength(1)
    expect(rig.staged[0]!.disposed).toBe(false)
    expect(rig.staged[0]!.sets.at(-1)).toEqual(stageFor(data.steps, 1, data.list!.lines))
    expect(rig.staged[0]!.cameras).toEqual([{ position: [1, 2, 3], target: [4, 5, 6] }])
    expect(foot(el)).toBe('2 · Motors into the mounts')
    expect(el.querySelector('.guia-foot-words')!.textContent).toBe('Shaft outward.')
  })

  it('makes a new view with no camera for a step that keeps none, so the app frames it', async () => {
    const { el, rig } = await mounted()
    const data = pageData()
    expect(rig.staged[0]!.options?.camera).toBeUndefined()
    button(el, 'Done, next step').click()
    expect(rig.staged).toHaveLength(2)
    expect(rig.staged[0]!.disposed).toBe(true)
    expect(rig.staged[1]!.disposed).toBe(false)
    expect(rig.staged[1]!.stage).toEqual(stageFor(data.steps, 1, data.list!.lines))
    expect(rig.staged[1]!.options?.camera).toBeUndefined()
    expect(rig.staged.filter((one) => !one.disposed)).toHaveLength(1)
    button(el, 'Back').click()
    expect(rig.staged).toHaveLength(3)
    expect(rig.staged.filter((one) => !one.disposed)).toHaveLength(1)
  })

  it('does not make a view again for a redraw of the same step', async () => {
    const { el, rig } = await mounted()
    ;(row(el, 'screw').querySelector('.guia-tick') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(el.querySelector('.guia-head')!.textContent).toContain('2 of 3 in hand'))
    expect(rig.staged).toHaveLength(1)
  })

  it('goes back and on with the arrow keys, but not from a field', async () => {
    const { el } = await mounted()
    const key = (target: Element, name: string) => target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
    key(el.querySelector('.guia-ban')!, 'ArrowRight')
    expect(foot(el)).toBe('2 · Motors into the mounts')
    key(el.querySelector('.guia-ban')!, 'ArrowLeft')
    expect(foot(el)).toBe('1 · Print the chassis')
    button(el, 'Edit step').click()
    const field = el.querySelector('input.guia-step-title')!
    key(field, 'ArrowRight')
    expect(el.querySelectorAll('button.guia-peg')[0]!.getAttribute('aria-current')).toBe('step')
  })

  it('keeps the step on show for the run, and clamps it to the steps', async () => {
    const first = await mounted()
    button(first.el, 'Done, next step').click()
    first.unmount()
    const again = await mounted(uiRig())
    expect(foot(again.el)).toBe('2 · Motors into the mounts')
    again.unmount()
    const short = uiRig()
    short.data.steps = short.data.steps.slice(0, 1)
    expect(foot((await mounted(short)).el)).toBe('1 · Print the chassis')
  })

  it('disables Back on the first step and reads Last step, disabled, on the last', async () => {
    const { el } = await mounted()
    expect(button(el, 'Back').disabled).toBe(true)
    button(el, 'Done, next step').click()
    expect(button(el, 'Back').disabled).toBe(false)
    expect(button(el, 'Last step').disabled).toBe(true)
    expect(el.textContent).not.toContain('Done, next step')
  })

  it('presses a tick, asks for it and draws what the main side answers', async () => {
    const { el, rig } = await mounted()
    ;(row(el, 'screw').querySelector('.guia-tick') as HTMLButtonElement).click()
    expect(rig.of('tick')).toEqual([{ item: ITEM, line: 'screw', on: true }])
    await vi.waitFor(() => expect(el.querySelector('.guia-head')!.textContent).toContain('2 of 3 in hand'))
    ;(row(el, 'motor').querySelector('.guia-tick') as HTMLButtonElement).click()
    expect(rig.of('tick')[1]).toEqual({ item: ITEM, line: 'motor', on: false })
  })

  it('says a tick that fell behind its line, unticked', async () => {
    const rig = uiRig()
    rig.data.list!.lines[0]!.count = 4
    const { el } = await mounted(rig)
    expect(row(el, 'motor').textContent).toContain('had 2, needs 4')
    expect(row(el, 'motor').querySelector('.guia-tick')!.getAttribute('aria-checked')).toBe('false')
    expect(el.querySelector('.guia-head')!.textContent).toContain('0 of 3 in hand')
  })

  it('says what is out of date, with Rebuild, which asks for one', async () => {
    const rig = uiRig()
    rig.state = { ...rig.state, behind: ['chassis', 'motor-mount'] }
    const { el } = await mounted(rig)
    await vi.waitFor(() => expect(el.textContent).toContain('Out of date: chassis, motor-mount built since.'))
    button(el, 'Rebuild').click()
    expect(rig.of('rebuild')).toEqual([{ item: ITEM }])
  })

  it('reads the page again when a new good build arrives, and not for the one it has', async () => {
    const rig = uiRig()
    const { el } = await mounted(rig)
    await flush()
    expect(rig.of('booklet')).toHaveLength(1)
    rig.stand({ status: 'building', number: 4 })
    expect(rig.of('booklet')).toHaveLength(1)
    rig.data = pageData({ build: 4, steps: [...pageData().steps, { ...pageData().steps[0]!, number: 3, title: 'Wheels' }] })
    rig.stand({ status: 'ok', number: 4 })
    await vi.waitFor(() => expect(el.querySelectorAll('button.guia-peg')).toHaveLength(3))
    expect(rig.of('booklet')).toHaveLength(2)
  })

  it('keeps the angle: an edit of the step with the camera the view gave', async () => {
    const { el, rig } = await mounted()
    button(el, 'Keep this angle').click()
    expect(rig.of('edit')).toEqual([{ item: ITEM, was: SHA, edit: { op: 'camera', index: 0, camera: rig.camera } }])
  })

  it('asks for an edit inside the press, with no wait before it', async () => {
    const { el, rig } = await mounted()
    button(el, 'More').click()
    button(el, 'Move later').click()
    expect(rig.of('edit')).toEqual([{ item: ITEM, was: SHA, edit: { op: 'move', index: 0, to: 1 } }])
  })

  it('shows the words of a refused edit, and reads the page again', async () => {
    const rig = uiRig()
    rig.handlers.edit = () => {
      throw new Error('booklet.json changed since the page read it. The page shows it again.')
    }
    const { el } = await mounted(rig)
    await flush()
    const before = rig.of('booklet').length
    button(el, 'Keep this angle').click()
    await vi.waitFor(() => expect(status(el)).toBe('booklet.json changed since the page read it. The page shows it again.'))
    await vi.waitFor(() => expect(rig.of('booklet').length).toBe(before + 1))
  })

  it('reads the page again after an edit that went through, and says nothing', async () => {
    const { el, rig } = await mounted()
    await flush()
    const before = rig.of('booklet').length
    button(el, 'Keep this angle').click()
    await vi.waitFor(() => expect(rig.of('booklet').length).toBe(before + 1))
    expect(status(el)).toBe('')
  })

  it('marks the foot\'s parts, so that the narrow foot can lay them out', async () => {
    const { el } = await mounted()
    const foot = el.querySelector('.guia-foot')!
    for (const part of ['.guia-foot-title', '.guia-foot-words', 'button.guia-edit-step', '.guia-menu', 'button.guia-back', 'button.guia-go']) expect(foot.querySelector(part), part).not.toBeNull()
    expect(button(foot, 'Edit step').classList.contains('guia-edit-step')).toBe(true)
    expect(el.querySelector('.guia-work')).not.toBeNull()
  })

  it('edits the title and words of a step, and leaves them alone on Cancel', async () => {
    const { el, rig } = await mounted()
    button(el, 'Edit step').click()
    const [title, words] = [el.querySelector('input.guia-step-title') as HTMLInputElement, el.querySelector('textarea.guia-step-words') as HTMLTextAreaElement]
    expect(title.value).toBe('Print the chassis')
    expect(words.value).toBe('Flat on the bed.')
    button(el, 'Cancel').click()
    expect(el.querySelector('input.guia-step-title')).toBeNull()
    button(el, 'Edit step').click()
    ;(el.querySelector('input.guia-step-title') as HTMLInputElement).value = 'Print the base'
    ;(el.querySelector('textarea.guia-step-words') as HTMLTextAreaElement).value = 'Face down.'
    button(el, 'Save').click()
    expect(rig.of('edit')).toEqual([{ item: ITEM, was: SHA, edit: { op: 'step', index: 0, title: 'Print the base', words: 'Face down.' } }])
  })

  it('moves, adds after and removes a step, the removal after a question', async () => {
    const { el, rig } = await mounted()
    button(el, 'More').click()
    expect(button(el, 'Move earlier').disabled).toBe(true)
    button(el, 'Add a step after').click()
    expect(rig.of('edit')[0].edit).toEqual({ op: 'add', after: 0, title: 'New step', words: '' })
    await flush()
    button(el, 'More').click()
    button(el, 'Remove step').click()
    expect(rig.of('edit')).toHaveLength(1)
    expect(el.textContent).toContain('Remove step 2? ')
    button(el, 'Keep').click()
    expect(el.textContent).not.toContain('Remove step 2? ')
    button(el, 'More').click()
    button(el, 'Remove step').click()
    button(el, 'Remove').click()
    expect(rig.of('edit')[1].edit).toEqual({ op: 'remove', index: 1 })
  })

  it('says there are no steps, and adds the first one', async () => {
    const rig = uiRig()
    rig.data.steps = []
    const { el } = await mounted(rig)
    expect(el.textContent).toContain('No steps yet. Ask Claude to write them, or add one.')
    expect(rig.staged).toHaveLength(0)
    button(el, 'Add a step').click()
    expect(rig.of('edit')).toEqual([{ item: ITEM, was: SHA, edit: { op: 'add', after: -1, title: 'New step', words: '' } }])
  })

  it('says Not built yet with no good build', async () => {
    const rig = uiRig()
    rig.data = pageData({ build: null, list: null, steps: [] })
    const { el } = await mounted(rig)
    expect(el.textContent).toContain('Not built yet.')
    expect(el.querySelector('.guia-row')).toBeNull()
    expect(el.querySelector('button.guia-peg')).toBeNull()
  })

  it("says in words why the booklet cannot be changed, and offers no change", async () => {
    const rig = uiRig()
    rig.data.source = { problem: 'Changing the booklet here needs a MOLDA whose SDK is 1.3 or later.' }
    const { el } = await mounted(rig)
    expect(status(el)).toBe('Changing the booklet here needs a MOLDA whose SDK is 1.3 or later.')
    expect(button(el, 'Keep this angle').disabled).toBe(true)
    expect(button(el, 'Edit step').disabled).toBe(true)
    button(el, 'Keep this angle').click()
    expect(rig.of('edit')).toEqual([])
  })

  it('holds edits of steps while a build runs, since the step numbers are not the file as it is now', async () => {
    const { el, rig } = await mounted()
    rig.stand({ status: 'pending', number: null })
    expect(button(el, 'Keep this angle').disabled).toBe(true)
    rig.stand({ status: 'ok', number: 3 })
    expect(button(el, 'Keep this angle').disabled).toBe(false)
  })

  const STALE = 'These steps are from build #3. booklet.json has changed since, so they cannot be changed here until it is built again.'

  it('says the steps are from an older build than the file, holds every change of a step and still allows a line', async () => {
    const rig = uiRig()
    rig.data.stepsAreFile = false
    const { el } = await mounted(rig)
    expect(el.querySelector('.guia-stale')!.textContent).toBe(STALE)
    expect((el.querySelector('.guia-stale') as HTMLElement).hidden).toBe(false)
    for (const name of ['Keep this angle', 'Edit step', 'More']) expect(button(el, name).disabled, name).toBe(true)
    button(el, 'Keep this angle').click()
    expect(rig.of('edit')).toEqual([])
    button(el, 'Leave out').click()
    expect(rig.of('edit')[0].edit).toEqual({ op: 'omit', key: 'motor', omit: true })
  })

  it('says nothing of it when the steps are of the file, or while a build is on its way', async () => {
    const rig = uiRig()
    const { el } = await mounted(rig)
    expect((el.querySelector('.guia-stale') as HTMLElement).hidden).toBe(true)
    rig.data = pageData({ stepsAreFile: false })
    rig.stand({ status: 'pending', number: null })
    expect((el.querySelector('.guia-stale') as HTMLElement).hidden).toBe(true)
  })

  it('holds the steps right after an edit of its own, since the build has not caught up', async () => {
    const { el, rig } = await mounted()
    // As the main side then answers: the file is the new one, the steps are of the build before.
    rig.handlers.edit = () => {
      rig.data = pageData({ stepsAreFile: false, source: { text: '{}', sha256: 'c'.repeat(64) } })
      return { sha256: 'c'.repeat(64) }
    }
    button(el, 'Keep this angle').click()
    await vi.waitFor(() => expect(button(el, 'Keep this angle').disabled).toBe(true))
    // The file is the page's own write, so the controls are held and nothing is said of it.
    expect((el.querySelector('.guia-stale') as HTMLElement).hidden).toBe(true)
  })

  it('holds the steps, with no note, right after a move, before the page is read again', async () => {
    const { el, rig } = await mounted()
    await flush()
    rig.handlers.booklet = () => new Promise(() => {}) as never
    button(el, 'More').click()
    button(el, 'Move later').click()
    await vi.waitFor(() => expect(button(el, 'Keep this angle').disabled).toBe(true))
    expect((el.querySelector('.guia-stale') as HTMLElement).hidden).toBe(true)
  })

  it('leaves the steps free right after a change of a line, with no note', async () => {
    const { el, rig } = await mounted()
    await flush()
    rig.handlers.booklet = () => new Promise(() => {}) as never
    button(el, 'Leave out').click()
    await vi.waitFor(() => expect(rig.of('edit')).toHaveLength(1))
    await flush()
    expect((el.querySelector('.guia-stale') as HTMLElement).hidden).toBe(true)
    expect(button(el, 'Keep this angle').disabled).toBe(false)
    expect(button(el, 'Edit step').disabled).toBe(false)
  })

  it('says it when the file was changed by someone else after the page\'s own write', async () => {
    const { el, rig } = await mounted()
    rig.handlers.edit = () => ({ sha256: 'c'.repeat(64) })
    button(el, 'Leave out').click()
    await flush()
    rig.data = pageData({ stepsAreFile: false, source: { text: '{}', sha256: 'd'.repeat(64) } })
    rig.stand({ status: 'ok', number: 3 })
    button(el, 'Leave out').click()
    await vi.waitFor(() => expect(el.querySelector('.guia-stale')!.textContent).toBe(STALE))
  })

  it('moves to another step only once the change is made, not when it is refused', async () => {
    const rig = uiRig()
    rig.handlers.edit = () => {
      throw new Error('There is no place 2 for step 1')
    }
    const { el } = await mounted(rig)
    button(el, 'More').click()
    button(el, 'Move later').click()
    await vi.waitFor(() => expect(status(el)).toBe('There is no place 2 for step 1'))
    expect(foot(el)).toBe('1 · Print the chassis')
    expect(el.querySelector('button.guia-peg[aria-current="step"]')!.textContent).toBe('1')
  })

  it('keeps the form open, with what was typed, when its save is refused', async () => {
    const rig = uiRig()
    rig.handlers.edit = () => {
      throw new Error('booklet.json changed since the page read it. The page shows it again.')
    }
    const { el } = await mounted(rig)
    button(el, 'Edit step').click()
    ;(el.querySelector('input.guia-step-title') as HTMLInputElement).value = 'Print the base'
    button(el, 'Save').click()
    await vi.waitFor(() => expect(status(el)).toContain('changed since the page read it'))
    expect(el.querySelector('input.guia-step-title')).not.toBeNull()
  })

  it('asks the second change with the sha the first one answered, before the page is read again', async () => {
    const rig = uiRig()
    const NEW = 'b'.repeat(64)
    rig.handlers.edit = () => ({ sha256: NEW })
    const { el } = await mounted(rig)
    await flush()
    let release!: () => void
    rig.handlers.booklet = () => new Promise((resolve) => (release = () => resolve(structuredClone(rig.data)))) as never
    button(el, 'Leave out').click()
    await vi.waitFor(() => expect(rig.of('booklet').length).toBe(2))
    button(el, 'Leave out').click()
    expect(rig.of('edit').map((call) => call.was)).toEqual([SHA, NEW])
    release()
  })

  it('freezes the open step form and the removal question when a build starts', async () => {
    const { el, rig } = await mounted()
    button(el, 'Edit step').click()
    expect(button(el, 'Save').disabled).toBe(false)
    rig.stand({ status: 'pending', number: null })
    expect(button(el, 'Save').disabled).toBe(true)
    rig.stand({ status: 'ok', number: 3 })
    button(el, 'Cancel').click()
    button(el, 'More').click()
    button(el, 'Remove step').click()
    expect(button(el, 'Remove').disabled).toBe(false)
    rig.stand({ status: 'building', number: 4 })
    expect(button(el, 'Remove').disabled).toBe(true)
  })

  it('says why there is nothing to show: a blocked state, a failed build, or nothing yet', async () => {
    const rig = uiRig()
    rig.data = pageData({ build: null, list: null, steps: [] })
    rig.state = { ...rig.state, status: 'idle', number: null, blocked: 'Not built: chassis has no good build yet' }
    const { el } = await mounted(rig)
    await vi.waitFor(() => expect(el.querySelector('.guia-cover')!.textContent).toBe('Not built yet: Not built: chassis has no good build yet'))
    rig.stand({ status: 'failed', number: 2, blocked: undefined, failed: { number: 2, verdict: 'booklet.json cannot be read: steps[0].title is missing' } })
    expect(el.querySelector('.guia-cover')!.textContent).toBe('Not built yet. Build #2 failed: booklet.json cannot be read: steps[0].title is missing')
    // The failure stays while the next build is on its way, and the words follow `failed`, not the status.
    rig.stand({ status: 'pending', number: 3 })
    expect(el.querySelector('.guia-cover')!.textContent).toBe('Not built yet. Build #2 failed: booklet.json cannot be read: steps[0].title is missing')
    rig.stand({ status: 'idle', number: null, failed: undefined })
    expect(el.querySelector('.guia-cover')!.textContent).toBe('Not built yet.')
    // A host that sends no `failed` for a failed status still gets a plain sentence.
    rig.stand({ status: 'failed', number: 2, failed: undefined })
    expect(el.querySelector('.guia-cover')!.textContent).toBe('Not built yet. The last build failed.')
    rig.stand({ status: 'idle', number: null })
    expect(el.querySelector('.guia-cover')!.textContent).toBe('Not built yet.')
  })

  it('says it cannot show the steps in 3D where the host has no staged view', async () => {
    const rig = uiRig()
    activate(rig.host)
    rig.withoutStage()
    const el = document.createElement('div')
    rig.views.get('booklet/steps')!.mount(el, viewContext())
    await vi.waitFor(() => expect(el.textContent).toContain('This MOLDA cannot show the steps in 3D.'))
    expect(foot(el)).toBe('1 · Print the chassis')
  })

  it('says why the page cannot be read', async () => {
    const rig = uiRig()
    rig.handlers.booklet = () => {
      throw new Error('booklet is not a booklet')
    }
    const { el } = await mounted(rig)
    await vi.waitFor(() => expect(el.textContent).toContain('booklet is not a booklet'))
  })

  it('goes narrow under 720 px', async () => {
    let observed: ((entries: Array<{ contentRect: { width: number } }>) => void) | undefined
    let disconnected = false
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(fn: typeof observed) {
          observed = fn
        }
        observe() {}
        disconnect() {
          disconnected = true
        }
      }
    )
    const { el, unmount } = await mounted()
    const ban = el.querySelector('.guia-ban')!
    observed!([{ contentRect: { width: 600 } }])
    expect(ban.classList.contains('guia-narrow')).toBe(true)
    observed!([{ contentRect: { width: 900 } }])
    expect(ban.classList.contains('guia-narrow')).toBe(false)
    unmount()
    expect(disconnected).toBe(true)
    vi.unstubAllGlobals()
  })

  it('disposes the staged view and stops listening at the unmount', async () => {
    const { rig, unmount, el } = await mounted()
    await vi.waitFor(() => expect(rig.listening()).toBe(1))
    expect(rig.staged[0]!.hearing).toBe(0)
    unmount()
    expect(rig.staged[0]!.disposed).toBe(true)
    expect(rig.listening()).toBe(0)
    expect(el.textContent).toBe('')
  })

  it('disposes exactly the live view at the unmount, after the view was made again', async () => {
    const { el, rig, unmount } = await mounted()
    button(el, 'Done, next step').click()
    unmount()
    expect(rig.staged.map((one) => one.disposed)).toEqual([true, true])
  })

  it('draws nothing after the unmount, for a call that was still on its way', async () => {
    const rig = uiRig()
    let answer!: (data: unknown) => void
    rig.handlers.booklet = () => new Promise((resolve) => (answer = resolve)) as never
    activate(rig.host)
    const el = document.createElement('div')
    const unmount = rig.views.get('booklet/steps')!.mount(el, viewContext())
    unmount()
    answer(pageData())
    await flush()
    expect(rig.staged).toHaveLength(0)
    expect(el.textContent).toBe('')
  })
})

describe('the list view', () => {
  it('draws the list alone, with no pegs, no stage and no lit rows', async () => {
    const { el, rig } = await mounted(uiRig(), 'booklet/list')
    expect(el.querySelector('.guia-head')!.textContent).toContain('1 of 3 in hand')
    expect(el.querySelector('.guia-peg')).toBeNull()
    expect(el.querySelector('.guia-row[data-lit]')).toBeNull()
    expect(rig.staged).toHaveLength(0)
    ;(row(el, 'screw').querySelector('.guia-tick') as HTMLButtonElement).click()
    expect(rig.of('tick')).toEqual([{ item: ITEM, line: 'screw', on: true }])
  })

  it('says Not built yet with no good build, and stops listening at the unmount', async () => {
    const rig = uiRig()
    rig.data = pageData({ build: null, list: null, steps: [] })
    const { el, unmount } = await mounted(rig, 'booklet/list')
    expect(el.textContent).toContain('Not built yet.')
    unmount()
    expect(rig.listening()).toBe(0)
  })
})

describe('the list view, its words', () => {
  it('shows the words of a refused change, as the steps view does', async () => {
    const rig = uiRig()
    rig.handlers.edit = () => {
      throw new Error('booklet.json changed since the page read it. The page shows it again.')
    }
    const { el } = await mounted(rig, 'booklet/list')
    button(el, 'Leave out').click()
    await vi.waitFor(() => expect(status(el)).toBe('booklet.json changed since the page read it. The page shows it again.'))
  })

  it('shows a refused tick too', async () => {
    const rig = uiRig()
    rig.handlers.tick = () => {
      throw new Error('There is no line screw in the booklet now')
    }
    const { el } = await mounted(rig, 'booklet/list')
    ;(row(el, 'screw').querySelector('.guia-tick') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(status(el)).toBe('There is no line screw in the booklet now'))
  })

  it('says why there is nothing to show', async () => {
    const rig = uiRig()
    rig.data = pageData({ build: null, list: null, steps: [] })
    rig.state = { ...rig.state, status: 'idle', number: null, blocked: 'Not built: chassis has no good build yet' }
    const { el } = await mounted(rig, 'booklet/list')
    await vi.waitFor(() => expect(el.querySelector('.guia-cover')!.textContent).toBe('Not built yet: Not built: chassis has no good build yet'))
  })
})

describe('the sheets', () => {
  it('use the SDK theme tokens and their own properties alone, with no colour of their own', async () => {
    const { THEME_TOKENS } = await import('@molda/sdk/ui')
    const { PAGE_CSS, LIST_CSS } = await import('./css')
    const css = LIST_CSS + PAGE_CSS
    for (const [, token] of css.matchAll(/var\((--[a-z0-9-]+)\)/g)) expect(THEME_TOKENS).toContain(token)
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
    expect(css).not.toContain('—')
    for (const [, name] of css.matchAll(/\.([a-z][\w-]*)/g)) expect(name).toMatch(/^(guia-|molda-)/)
  })

  it('set names in the condensed face the SDK promises, with no face of its own', async () => {
    const { THEME_TOKENS } = await import('@molda/sdk/ui')
    const { PAGE_CSS, LIST_CSS } = await import('./css')
    const css = LIST_CSS + PAGE_CSS
    expect(THEME_TOKENS).toContain('--font-name')
    expect(css).toMatch(/font: 700 15px var\(--font-name\)/)
    expect(css).not.toContain('--guia-name')
    expect(css).not.toContain('Barlow')
  })

  it('give the list an even gutter: the app draws no view tools over a kind that draws nothing', async () => {
    const { LIST_CSS } = await import('./css')
    expect(LIST_CSS).toMatch(/\.guia-list \{[^}]*padding: 14px 14px 20px;/)
    expect(LIST_CSS).not.toMatch(/60px/)
    expect(LIST_CSS).toMatch(/\.guia-list \{[^}]*background: var\(--surface\)/)
  })

  it('make the work column a container, and fold the foot under 560px, with no button wrapping its words', async () => {
    const { PAGE_CSS, LIST_CSS } = await import('./css')
    expect(PAGE_CSS).toMatch(/\.guia-work \{[^}]*container-type: inline-size;/)
    const folded = PAGE_CSS.match(/@container \(width < 560px\) \{([\s\S]*?)\n\}/)![1]!
    for (const part of ['.guia-foot', '.guia-foot-text', '.guia-foot-head', '.guia-edit-step', '.guia-menu', '.guia-back', '.guia-go']) expect(folded).toContain(part)
    expect(folded).toContain('display: contents')
    expect(LIST_CSS + PAGE_CSS).toMatch(/\.guia-root button \{[^}]*white-space: nowrap;/)
  })

  it('never use the accent as text or a line', async () => {
    const { PAGE_CSS, LIST_CSS } = await import('./css')
    for (const [, rule] of (LIST_CSS + PAGE_CSS).matchAll(/\{([^}]*)\}/g)) {
      expect(rule).not.toMatch(/(^|[;\s])color:\s*var\(--accent\)/)
      expect(rule).not.toMatch(/border[\w-]*:[^;]*var\(--accent\)/)
    }
  })
})
