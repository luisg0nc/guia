// The line guia adds to each prompt: a booklet that is out of date, and what changed at its last build.

import type { MainHost, ProjectRef } from '@molda/sdk'
import { newestGood } from './files'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** What the newest good build of an item says changed in its list; '' for none, or for data that is not as written. */
function changeOf(host: MainHost, project: ProjectRef, itemId: string): string {
  const good = newestGood(host, project, itemId)
  if (!good) return ''
  const record = host.builds.latest(project, itemId, 50).find((one) => one.number === good.number)
  const data = record?.data
  return isObject(data) && typeof data.change === 'string' ? data.change : ''
}

/** The lines for the project's booklets of this toolkit; '' for none. */
export function promptLines(host: MainHost, project: ProjectRef, told: Map<string, number> = new Map()): string {
  const lines: string[] = []
  for (const item of host.items.list(project)) {
    if (item.toolkit !== host.toolkit.id || item.kind !== 'booklet') continue
    // One thing that cannot be asked adds nothing; the rest does.
    try {
      const behind = host.builds.state(project, item.id).behind
      if (behind && behind.length > 0) lines.push(`${item.id} is out of date: ${behind.join(', ')} built since. Its list changes when it is built again.`)
    } catch (error) {
      host.log(`guia: the state of ${item.id} was not read for the prompt: ${error instanceof Error ? error.message : String(error)}`)
    }
    const good = newestGood(host, project, item.id)
    const change = changeOf(host, project, item.id)
    // A build's change is said once, not with every prompt until the next build.
    const key = `${project.id}/${item.id}`
    if (good !== null && change !== '' && told.get(key) !== good.number) {
      lines.push(`${item.id} changed at its last build: ${change}.`)
      told.set(key, good.number)
    }
  }
  return lines.join('\n')
}

/** Registers the line. */
export function registerPrompt(host: MainHost): void {
  // What was told, by project and item: the number of the build whose change it was. Kept in memory, for this run.
  const told = new Map<string, number>()
  host.session.contribute({ promptContext: (project) => promptLines(host, project, told) })
}
