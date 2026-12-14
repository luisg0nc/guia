// For the tests of guia's side of the window: a booklet's page as the main side answers it, and as much of the UI's host
// as the views ask for. Not part of the module.

import type { BuildState, Stage, StageCamera } from '@molda/sdk'
import type { UiHost, ViewContext, ViewDef } from '@molda/sdk/ui'
import type { ListLine, PageData, Step } from '../shared/types'

export const ITEM = 'booklet'
export const SHA = 'a'.repeat(64)

export const line = (id: string, over: Partial<ListLine> = {}): ListLine => ({
  id,
  group: 'buy',
  count: 1,
  name: id,
  for: [],
  from: [],
  ...over
})

export const step = (number: number, title: string, over: Partial<Step> = {}): Step => ({ number, title, words: '', places: [], uses: [], lift: [0, 0, 40], ...over })

/** Three lines (a motor in hand, screws that are not, a chassis to make) and two steps: the chassis, then the motors. */
export function pageData(over: Partial<PageData> = {}): PageData {
  return {
    title: 'RC car',
    build: 3,
    list: {
      format: 1,
      title: 'RC car',
      reads: { chassis: 12, 'motor-mount': 4 },
      omitted: [],
      lines: [
        line('motor', { group: 'buy', count: 2, name: 'N20 motor, 6 V', for: ['motor-mount'], from: [{ item: 'motor-mount', key: 'motor', build: 4, count: 2 }] }),
        line('screw', { group: 'buy', count: 4, name: 'M2×6 screw', for: ['chassis', 'motor-mount'], supplier: { name: 'LCSC', id: 'C50506' } }),
        line('chassis', { group: 'make', count: 1, name: 'chassis', for: ['chassis'], words: 'print, 6 h', from: [{ item: 'chassis', key: 'part', build: 12, count: 1 }] })
      ]
    },
    steps: [
      step(1, 'Print the chassis', { words: 'Flat on the bed.', places: ['chassis'] }),
      step(2, 'Motors into the mounts', { words: 'Shaft outward.', places: ['motor-mount'], uses: [{ line: 'motor', count: 2 }] })
    ],
    stepsAreFile: true,
    ticks: { motor: { count: 2, at: '2026-12-14T10:00:00.000Z' } },
    source: { text: '{}', sha256: SHA },
    ...over
  }
}

export interface FakeStaged {
  el: HTMLElement
  stage: Stage
  options: { camera?: StageCamera } | undefined
  /** Each stage `set` was handed, and each camera `camera.set` was. */
  sets: Stage[]
  cameras: StageCamera[]
  /** What `camera.get` answers. */
  camera: StageCamera
  disposed: boolean
  hearing: number
}

type Handler = (body: unknown) => unknown

export function uiRig() {
  const calls: Array<[string, any]> = []
  const staged: FakeStaged[] = []
  const views = new Map<string, ViewDef>()
  const building = new Set<{ item: string; fn: (state: BuildState) => void; on: boolean }>()
  const rig = {
    calls,
    staged,
    views,
    /** What each op answers, or throws; a test may replace one. */
    handlers: {
      booklet: () => structuredClone(rig.data),
      tick: (body: any) => {
        const ticks = structuredClone(rig.data.ticks)
        if (body.on) ticks[body.line] = { count: rig.data.list!.lines.find((one) => one.id === body.line)!.count, at: '2026-12-14T11:00:00.000Z' }
        else delete ticks[body.line]
        return ticks
      },
      edit: () => ({ sha256: SHA }),
      rebuild: () => null
    } as Record<string, Handler>,
    data: pageData(),
    /** The state `builds.on` first tells. */
    state: { item: ITEM, status: 'ok', number: 3, stale: false } as BuildState,
    /** The camera a staged view says it is at. */
    camera: { position: [10, 20, 30], target: [0, 0, 0] } as StageCamera,
    stand(over: Partial<BuildState>): void {
      rig.state = { ...rig.state, ...over }
      for (const one of [...building]) if (one.on) one.fn(structuredClone(rig.state))
    },
    listening: (): number => [...building].filter((one) => one.on).length,
    host: undefined as unknown as UiHost,
    withoutStage(): void {
      delete (rig.host.scene as { stage?: unknown }).stage
    },
    /** The calls of one op, their bodies. */
    of: (op: string): any[] => calls.filter(([name]) => name === op).map(([, body]) => body)
  }
  rig.host = {
    toolkit: { id: 'guia', version: '0.1.0' },
    call: (op: string, body?: unknown) => {
      calls.push([op, structuredClone(body)])
      const handler = rig.handlers[op]
      if (!handler) return Promise.reject(new Error(`No handler for ${op}`))
      try {
        return Promise.resolve(handler(body))
      } catch (e) {
        return Promise.reject(e)
      }
    },
    views: { register: (kind: string, id: string, view: ViewDef) => void views.set(`${kind}/${id}`, view) },
    builds: {
      on: (item: string, fn: (state: BuildState) => void) => {
        const one = { item, fn, on: true }
        building.add(one)
        queueMicrotask(() => one.on && fn(structuredClone(rig.state)))
        return () => void (one.on = false)
      }
    },
    scene: {
      stage: (el: HTMLElement, stage: Stage, options?: { camera?: StageCamera }) => {
        const view: FakeStaged = { el, stage, options, sets: [], cameras: [], camera: rig.camera, disposed: false, hearing: 0 }
        staged.push(view)
        return {
          set: (next: Stage) => {
            if (view.disposed) throw new Error('disposed')
            view.sets.push(structuredClone(next))
          },
          camera: {
            get: () => structuredClone(view.camera),
            set: (camera: StageCamera) => void view.cameras.push(structuredClone(camera)),
            on: () => (view.hearing++, () => void view.hearing--)
          },
          dispose: () => void (view.disposed = true)
        }
      }
    }
  } as unknown as UiHost
  return rig
}

export function viewContext(item = ITEM): ViewContext {
  return { project: { id: 'p1', dir: '/p', name: 'lamp' }, item: { id: item, toolkit: 'guia', kind: 'booklet' }, build: { number: 3 } } as unknown as ViewContext
}
