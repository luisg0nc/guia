// What guia's page asks of the main side (`ui.handle`): the booklet of an item, a tick, a rebuild, and the person's
// changes to booklet.json. Each op names its item, and the item has to be a booklet of guia in the open project.

import type { ItemInfo, MainHost, ProjectRef } from '@molda/sdk'
import { bookletText, ITEM_ID, readBooklet, withoutBom } from '../shared/booklet'
import { applyEdit, readEdit } from '../shared/edits'
import type { Edit } from '../shared/edits'
import type { PageData, Ticks } from '../shared/types'
import { newestGood, readList, readSteps, readTicks, writeTicks } from './files'

export const NO_SOURCES = 'Changing the booklet here needs a MOLDA whose SDK is 1.3 or later.'
const FILE = 'booklet.json'
/** The edits that name a step by its number: they mean what they say only against the file the steps were made from. */
const BY_NUMBER = new Set<Edit['op']>(['step', 'move', 'remove', 'add', 'camera'])

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** The open project and the item a request names, which has to be a booklet of this toolkit. */
export function itemOf(host: MainHost, body: unknown, project: ProjectRef | null): { project: ProjectRef; item: ItemInfo } {
  if (project === null) throw new Error('No project is open')
  const id = isObject(body) ? body.item : undefined
  if (typeof id !== 'string' || !ITEM_ID.test(id)) throw new Error('That request cannot be read')
  const item = host.items.get(project, id)
  if (item === null || item.toolkit !== host.toolkit.id || item.kind !== 'booklet') throw new Error(`${id} is not a booklet`)
  return { project, item }
}

/** The writes to one item's ticks, one after another, so that two ticks pressed together both stay. */
const ticking = new Map<string, Promise<unknown>>()
function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (ticking.get(key) ?? Promise.resolve()).then(work, work)
  const tail = run.catch(() => {})
  ticking.set(key, tail)
  void tail.then(() => {
    if (ticking.get(key) === tail) ticking.delete(key)
  })
  return run
}

async function bookletPage(host: MainHost, body: unknown, project: ProjectRef | null): Promise<PageData> {
  const { project: open, item } = itemOf(host, body, project)
  const good = newestGood(host, open, item.id)
  const list = good ? await readList(good.out) : null
  const steps = good ? await readSteps(good.out) : null
  const read = host.items.readSource
  const source: PageData['source'] = read
    ? await read(open, item.id, FILE).catch((error: unknown) => ({ problem: wordsOf(error) }))
    : { problem: NO_SOURCES }
  return {
    title: list?.title ?? item.id,
    build: good?.number ?? null,
    list,
    steps: steps?.steps ?? [],
    // The steps are numbered against the bytes the build read: only while the file is those bytes may a step be changed by number.
    // `readSource`'s sha256 and the record's `sources` are the same hash of the bytes (the SDK says so), so they compare.
    stepsAreFile: good !== null && 'sha256' in source && good.sources[FILE] === source.sha256,
    ticks: await readTicks(host, open, item.id),
    source
  }
}

async function tick(host: MainHost, body: unknown, project: ProjectRef | null): Promise<Ticks> {
  const { project: open, item } = itemOf(host, body, project)
  const line = isObject(body) ? body.line : undefined
  const on = isObject(body) ? body.on : undefined
  if (typeof line !== 'string' || typeof on !== 'boolean') throw new Error('That request cannot be read')
  return inTurn(`${open.id}/${item.id}`, async () => {
    const ticks = await readTicks(host, open, item.id)
    if (on) {
      const good = newestGood(host, open, item.id)
      const found = good ? (await readList(good.out))?.lines.find((one) => one.id === line) : undefined
      if (!found) throw new Error(`There is no line ${line} in the booklet now`)
      ticks[line] = { count: found.count, at: new Date().toISOString() }
    } else {
      delete ticks[line]
    }
    await writeTicks(host, open, item.id, ticks)
    try {
      host.items.cardChanged?.(open, item.id)
    } catch (error) {
      host.log(`guia: the card of ${item.id} was not asked again: ${wordsOf(error)}`)
    }
    return ticks
  })
}

function rebuild(host: MainHost, body: unknown, project: ProjectRef | null): null {
  const { project: open, item } = itemOf(host, body, project)
  host.builds.request(open, item.id, { note: 'Rebuild from the booklet' })
  return null
}

/** The person's change to booklet.json: read as it is now, applied, checked, and written over the bytes the page read. */
async function edit(host: MainHost, body: unknown, project: ProjectRef | null): Promise<{ sha256: string }> {
  const { project: open, item } = itemOf(host, body, project)
  const { readSource, writeSource } = host.items
  // Both members are optional, from 1.3 on: an older app has neither.
  if (!readSource || !writeSource) throw new Error(NO_SOURCES)
  const was = isObject(body) ? body.was : undefined
  if (typeof was !== 'string') throw new Error('That change cannot be read')
  const change = readEdit(isObject(body) ? body.edit : undefined)
  return inTurn(`${open.id}/${item.id}`, async () => {
    const now = await readSource(open, item.id, FILE)
    if (now.sha256 !== was) throw new Error('booklet.json changed since the page read it. The page shows it again.')
    const before = readBooklet(now.text)
    if (!before.ok) throw new Error(`booklet.json cannot be read, so the page cannot change it: ${before.problems[0]}`)
    if (BY_NUMBER.has(change.op)) {
      const good = newestGood(host, open, item.id)
      if (good === null) throw new Error(`${FILE} has not been built yet, so its steps cannot be changed by number. Build it first.`)
      if (good.sources[FILE] !== now.sha256) throw new Error(`${FILE} has changed since build #${good.number}, so its steps cannot be changed by number. Build it again first.`)
    }
    // The parsed JSON is changed, not the booklet that was read from it, so that what guia does not know of stays.
    const after = applyEdit(JSON.parse(withoutBom(now.text)) as Record<string, unknown>, change)
    const checked = readBooklet(JSON.stringify(after))
    if (!checked.ok) throw new Error(checked.problems[0])
    return writeSource(open, item.id, { path: FILE, text: bookletText(after), was })
  })
}

/** Registers what the page asks of this side. */
export function registerPage(host: MainHost): void {
  host.ui.handle('booklet', (body, { project }) => bookletPage(host, body, project))
  host.ui.handle('tick', (body, { project }) => tick(host, body, project))
  host.ui.handle('edit', (body, { project }) => edit(host, body, project))
  host.ui.handle('rebuild', (body, { project }) => rebuild(host, body, project))
}
