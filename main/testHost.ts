// A MainHost for the tests: it writes down what the toolkit registers, answers what the tests set, and keeps its
// storage in a temporary folder. It is no part of the toolkit's bundle.

import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BuildRecord, BuildState, ExportDef, ItemInfo, ItemNeeds, KindDef, MainHost, Picture, ProjectRef, SessionPart, ToolDef } from '@molda/sdk'

type Handler = Parameters<MainHost['ui']['handle']>[1]

export interface TestHost {
  host: MainHost
  project: ProjectRef
  /** The temporary folder everything of the host is under. */
  root: string
  kinds: KindDef[]
  handlers: Map<string, Handler>
  tools: ToolDef[]
  exports: Array<ExportDef<any>>
  parts: SessionPart[]
  /** The project's items, by id; `host.items.get` and `list` answer from here. */
  items: Map<string, ItemInfo>
  /** What `items.needs` answers for an item: its needs, null, or an Error to reject with. */
  needs: Map<string, ItemNeeds | null | Error>
  /** The records of an item, newest first, and the folder of each by number. */
  records: Map<string, BuildRecord[]>
  outs: Map<string, string>
  /** What `builds.state` answers for an item, over an idle state. */
  states: Map<string, Partial<BuildState>>
  /** The specs `scene.look` was asked, and what it answers: a picture, or an Error to reject with. */
  looks: Array<Parameters<MainHost['scene']['look']>[1]>
  lookAnswer: Picture | Error
  /** Makes an item's folder and lists it. */
  addItem(id: string, kind?: string, toolkit?: string): ItemInfo
  /** Records a build of an item with the folder it wrote to; returns the folder. */
  addRecord(itemId: string, record: Partial<BuildRecord> & { number: number }): string
  /** What `builds.request` was asked, `items.cardChanged` told, and `items.writeSource` was handed, in order. */
  requests: Array<{ item: string; note?: string }>
  cardChanges: string[]
  writes: Array<{ item: string; path: string; text: string; was: string }>
  /** Calls a handler of `ui.handle` as the window would, for the open project unless another is given (null for none). */
  call(op: string, body: unknown, project?: ProjectRef | null): Promise<unknown>
  /** Takes `items.needs` away, as an older app has none. */
  withoutNeeds(): void
  /** Takes `items.readSource` and `writeSource` away, as an app before 1.3 has none. */
  withoutSources(): void
  /** Takes `items.cardChanged` away. */
  withoutCardChanged(): void
  tool(name: string): ToolDef
  cleanup(): void
}

export function testHost(): TestHost {
  const root = mkdtempSync(join(tmpdir(), 'guia-test-'))
  const project: ProjectRef = { id: 'p1', dir: join(root, 'project'), name: 'lamp' }
  mkdirSync(project.dir, { recursive: true })
  const project0 = project
  const kinds: KindDef[] = []
  const handlers = new Map<string, Handler>()
  const tools: ToolDef[] = []
  const exported: Array<ExportDef<any>> = []
  const parts: SessionPart[] = []
  const items = new Map<string, ItemInfo>()
  const needs = new Map<string, ItemNeeds | null | Error>()
  const records = new Map<string, BuildRecord[]>()
  const outs = new Map<string, string>()
  const states = new Map<string, Partial<BuildState>>()
  const looks: TestHost['looks'] = []
  const picture: Picture = { data: new Uint8Array([137, 80, 78, 71]), mimeType: 'image/png', width: 800, height: 500 }
  const requests: TestHost['requests'] = []
  const cardChanges: string[] = []
  const writes: TestHost['writes'] = []
  const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
  const unused = (): never => {
    throw new Error('the test host does not answer this')
  }

  const host: MainHost = {
    toolkit: { id: 'guia', dir: join(root, 'toolkit'), version: '0.1.1' },
    items: {
      registerKind: (kind) => void kinds.push(kind),
      get: (_project, id) => items.get(id) ?? null,
      list: () => [...items.values()],
      place: unused,
      frame: unused,
      needs: async (_project, id, build) => {
        const answer = needs.get(id)
        if (answer instanceof Error) throw answer
        if (answer === undefined) throw new Error(`${id} is not an item of this project`)
        return answer === null ? null : { ...answer, build: build ?? answer.build }
      },
      cardChanged: (_project, id) => void cardChanges.push(id),
      // The sources are the item's files on disk, as the host reads them; a write replaces the file when `was` is its hash.
      readSource: async (_project, id, path) => {
        const item = items.get(id)
        if (!item) throw new Error(`${id} is not an item of this project`)
        const text = readFileSync(join(item.dir, path), 'utf8')
        return { text, sha256: sha(text) }
      },
      writeSource: async (_project, id, edit) => {
        const item = items.get(id)
        if (!item) throw new Error(`${id} is not an item of this project`)
        const now = readFileSync(join(item.dir, edit.path), 'utf8')
        if (sha(now) !== edit.was) throw new Error(`${edit.path} is not as it was read`)
        writes.push({ item: id, ...edit })
        writeFileSync(join(item.dir, edit.path), edit.text)
        return { sha256: sha(edit.text) }
      }
    },
    scene: {
      changed: unused,
      look: async (_project, spec) => {
        looks.push(spec)
        const answer = made.lookAnswer
        if (answer instanceof Error) throw answer
        return answer
      },
      show: unused
    },
    exports: { register: (def) => void exported.push(def) },
    shelf: { registerKind: () => {} },
    library: { register: () => {} },
    folders: { recognize: () => {} },
    ui: { handle: (op, fn) => void handlers.set(op, fn), send: () => {} },
    views: { captureOptions: () => {} },
    readiness: { register: () => {}, onAction: () => {} },
    builds: {
      latest: (_project, id, most = 1) => (records.get(id) ?? []).slice(0, most),
      request: (_project, id, opts) => void requests.push({ item: id, ...(opts?.note === undefined ? {} : { note: opts.note }) }),
      state: (_project, id) => ({ item: id, status: 'idle', number: null, stale: false, ...states.get(id) }),
      current: unused,
      out: (_project, id, number) => outs.get(`${id}#${number}`) ?? null,
      hold: unused
    },
    jobs: { run: unused, state: () => null },
    provide: () => {},
    use: () => null,
    tools: { register: (tool) => void tools.push(tool as unknown as ToolDef) },
    brief: { registerCheck: () => {}, list: () => [], checkAgain: () => {} },
    session: { contribute: (part) => void parts.push(part) },
    storage: {
      dir: async (_project, ...inside) => {
        const dir = join(root, 'storage', ...inside)
        mkdirSync(dir, { recursive: true })
        return dir
      }
    },
    cache: { dir: async (...inside) => join(root, 'cache', ...inside) },
    engine: { start: unused, python: unused, environment: unused, sync: unused, uv: unused },
    log: () => {}
  }

  const made: TestHost = {
    host,
    project,
    root,
    kinds,
    handlers,
    tools,
    exports: exported,
    parts,
    items,
    needs,
    records,
    outs,
    states,
    looks,
    lookAnswer: picture,
    requests,
    cardChanges,
    writes,
    call(op, body, project = project0) {
      const fn = handlers.get(op)
      if (!fn) throw new Error(`no handler ${op}`)
      return Promise.resolve(fn(body, { project }))
    },
    addItem(id, kind = 'part', toolkit = 'example') {
      const dir = join(project.dir, id)
      mkdirSync(dir, { recursive: true })
      const item: ItemInfo = { id, toolkit, kind, dir }
      items.set(id, item)
      return item
    },
    addRecord(itemId, record) {
      const out = join(root, 'builds', itemId, String(record.number))
      mkdirSync(out, { recursive: true })
      outs.set(`${itemId}#${record.number}`, out)
      const full: BuildRecord = {
        item: itemId,
        status: 'ok',
        startedAt: '2026-12-14T10:00:00.000Z',
        endedAt: '2026-12-14T10:00:01.000Z',
        verdict: '',
        problems: [],
        sources: {},
        kept: true,
        counts: { error: 0, warning: 0, info: 0 },
        ...record
      }
      records.set(itemId, [full, ...(records.get(itemId) ?? [])].sort((a, b) => b.number - a.number))
      return out
    },
    withoutNeeds() {
      delete host.items.needs
    },
    withoutSources() {
      delete host.items.readSource
      delete host.items.writeSource
    },
    withoutCardChanged() {
      delete host.items.cardChanged
    },
    tool(name) {
      const found = tools.find((tool) => tool.name === name)
      if (!found) throw new Error(`no tool ${name}`)
      return found
    },
    cleanup() {
      rmSync(root, { recursive: true, force: true })
    }
  }
  return made
}
