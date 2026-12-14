// A MainHost for the tests: it writes down what the toolkit registers, answers what the tests set, and keeps its
// storage in a temporary folder. It is no part of the toolkit's bundle.

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BuildRecord, ExportDef, ItemInfo, ItemNeeds, KindDef, MainHost, ProjectRef, SessionPart, ToolDef } from '@molda/sdk'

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
  /** Makes an item's folder and lists it. */
  addItem(id: string, kind?: string, toolkit?: string): ItemInfo
  /** Records a build of an item with the folder it wrote to; returns the folder. */
  addRecord(itemId: string, record: Partial<BuildRecord> & { number: number }): string
  /** Takes `items.needs` away, as an older app has none. */
  withoutNeeds(): void
  tool(name: string): ToolDef
  cleanup(): void
}

export function testHost(): TestHost {
  const root = mkdtempSync(join(tmpdir(), 'guia-test-'))
  const project: ProjectRef = { id: 'p1', dir: join(root, 'project'), name: 'lamp' }
  mkdirSync(project.dir, { recursive: true })
  const kinds: KindDef[] = []
  const handlers = new Map<string, Handler>()
  const tools: ToolDef[] = []
  const exported: Array<ExportDef<any>> = []
  const parts: SessionPart[] = []
  const items = new Map<string, ItemInfo>()
  const needs = new Map<string, ItemNeeds | null | Error>()
  const records = new Map<string, BuildRecord[]>()
  const outs = new Map<string, string>()
  const unused = (): never => {
    throw new Error('the test host does not answer this')
  }

  const host: MainHost = {
    toolkit: { id: 'guia', dir: join(root, 'toolkit'), version: '0.1.0' },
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
      cardChanged: () => {}
    },
    scene: { changed: unused, look: unused, show: unused },
    exports: { register: (def) => void exported.push(def) },
    shelf: { registerKind: () => {} },
    library: { register: () => {} },
    folders: { recognize: () => {} },
    ui: { handle: (op, fn) => void handlers.set(op, fn), send: () => {} },
    views: { captureOptions: () => {} },
    readiness: { register: () => {}, onAction: () => {} },
    builds: {
      latest: (_project, id, most = 1) => (records.get(id) ?? []).slice(0, most),
      request: () => {},
      state: unused,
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

  return {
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
    tool(name) {
      const found = tools.find((tool) => tool.name === name)
      if (!found) throw new Error(`no tool ${name}`)
      return found
    },
    cleanup() {
      rmSync(root, { recursive: true, force: true })
    }
  }
}
