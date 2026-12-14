// What guia keeps of a build in its folder (`list.json`, `steps.json`) and what it keeps of a project (`ticks.json`),
// read and written whole. A file that is not there or not as written here is none, never a throw.

import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MainHost, ProjectRef } from '@molda/sdk'
import type { ListFile, StepsFile, Ticks } from '../shared/types'

/** The newest good build of an item, its folder and the SHA-256 of each source it was made of, as the host keeps them; null when there is none. */
export function newestGood(host: MainHost, project: ProjectRef, itemId: string): { number: number; out: string; sources: Record<string, string> } | null {
  const good = host.builds.latest(project, itemId, 50).find((record) => record.status === 'ok')
  if (!good) return null
  const out = host.builds.out(project, itemId, good.number)
  return out === null ? null : { number: good.number, out, sources: good.sources ?? {} }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A file of a build's folder, as JSON; null when it is not there or is no JSON. */
async function readJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const text = await readFile(path, { encoding: 'utf8', signal }).catch(() => null)
  if (text === null) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

/** The merged list a build wrote; null for a folder with none. */
export async function readList(out: string, signal?: AbortSignal): Promise<ListFile | null> {
  const file = await readJson(join(out, 'list.json'), signal)
  if (!isObject(file) || file.format !== 1 || !Array.isArray(file.lines) || !Array.isArray(file.omitted)) return null
  return file as unknown as ListFile
}

/** The steps a build wrote; null for a folder with none. */
export async function readSteps(out: string, signal?: AbortSignal): Promise<StepsFile | null> {
  const file = await readJson(join(out, 'steps.json'), signal)
  if (!isObject(file) || file.format !== 1 || !Array.isArray(file.steps)) return null
  return file as unknown as StepsFile
}

/** The folder of an item's ticks: the project's, for this toolkit, under the item's id. */
export function ticksDir(host: MainHost, project: ProjectRef, itemId: string): Promise<string> {
  return host.storage.dir(project, itemId)
}

/** The ticks of an item; none for a file that is not there, no JSON or not as written here. A bad entry is left out. */
export async function readTicks(host: MainHost, project: ProjectRef, itemId: string): Promise<Ticks> {
  const dir = await ticksDir(host, project, itemId).catch(() => null)
  if (dir === null) return Object.create(null) as Ticks
  const file = await readJson(join(dir, 'ticks.json'))
  if (!isObject(file)) return Object.create(null) as Ticks
  // No prototype, so that a line keyed `__proto__` is a tick like any other, and `constructor` is none.
  const ticks: Ticks = Object.create(null) as Ticks
  for (const [id, tick] of Object.entries(file)) {
    if (isObject(tick) && typeof tick.count === 'number' && Number.isFinite(tick.count) && typeof tick.at === 'string') ticks[id] = { count: tick.count, at: tick.at }
  }
  return ticks
}

/** Writes the ticks beside a name of their own and renames it into place, so that a reader never sees half of them. */
export async function writeTicks(host: MainHost, project: ProjectRef, itemId: string, ticks: Ticks): Promise<void> {
  const dir = await ticksDir(host, project, itemId)
  await mkdir(dir, { recursive: true })
  const temporary = join(dir, `ticks.json.tmp-${randomBytes(6).toString('hex')}`)
  try {
    await writeFile(temporary, `${JSON.stringify(ticks, null, 2)}\n`)
    await rename(temporary, join(dir, 'ticks.json'))
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}
