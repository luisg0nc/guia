// guia's tools for Claude (`mcp__molda__guia_list`, `mcp__molda__guia_step`). They only read: ticks are the person's,
// and no tool sets one.

import type { MainHost, ProjectRef, ToolReply } from '@molda/sdk'
import { z } from 'zod'
import { stageFor } from '../shared/stage'
import { countWords, inHand, tickOf, tickWords } from '../shared/ticks'
import type { Group, ListFile, ListLine, Step } from '../shared/types'
import { newestGood, readList, readSteps, readTicks } from './files'
import { itemOf } from './page'

const GROUPS: Array<{ group: Group; heading: string }> = [
  { group: 'buy', heading: 'To buy:' },
  { group: 'order', heading: 'To order:' },
  { group: 'make', heading: 'To make:' }
]

const refusal = (text: string): ToolReply => ({ text, refused: true })
const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** A booklet's newest good build, read: its list and steps and its number; or a refusal in words. */
async function read(host: MainHost, item: string, project: ProjectRef, signal: AbortSignal): Promise<{ list: ListFile; steps: Step[]; number: number } | ToolReply> {
  let id: string
  try {
    id = itemOf(host, { item }, project).item.id
  } catch (error) {
    return refusal(wordsOf(error))
  }
  const good = newestGood(host, project, id)
  const list = good ? await readList(good.out, signal) : null
  if (!good || !list) return refusal(`${id} has no good build yet`)
  const steps = (await readSteps(good.out, signal))?.steps ?? []
  return { list, steps, number: good.number }
}

const isReply = (found: object): found is ToolReply => 'text' in found

/** `4 × M3×8 screw, LCSC C50506 (for chassis, motor-mount) (had 2, needs 4) [id own-screws]`, with its tick. */
function lineText(line: ListLine, ticks: Awaited<ReturnType<typeof readTicks>>): string {
  const tick = tickOf(line, ticks)
  const supplier = line.supplier?.id ? `, ${line.supplier.name} ${line.supplier.id}` : ''
  const parts = [`- [${tick.ticked ? 'x' : ' '}] ${countWords(line)} × ${line.name}${supplier}`]
  if (line.for.length > 0) parts.push(`(for ${line.for.join(', ')})`)
  const had = tickWords(line, tick)
  if (had !== '') parts.push(`(${had})`)
  parts.push(`[id ${line.id}]`)
  return parts.join(' ')
}

async function listText(host: MainHost, project: ProjectRef, itemId: string, found: { list: ListFile; steps: Step[]; number: number }): Promise<string> {
  const { list, steps, number } = found
  const ticks = await readTicks(host, project, itemId)
  const { have, of } = inHand(list.lines, ticks)
  const out = [`${list.title}, build #${number}: ${have} of ${of} in hand.`]
  for (const { group, heading } of GROUPS) {
    const lines = list.lines.filter((line) => line.group === group)
    if (lines.length === 0) continue
    out.push(heading, ...lines.map((line) => lineText(line, ticks)))
  }
  if (list.omitted.length > 0) out.push(`Left out: ${list.omitted.map((line) => line.name).join(', ')}`)
  // As the build's own problems say it: only a booklet that has steps can leave a line out of them.
  if (steps.length > 0) {
    const used = new Set(steps.flatMap((step) => step.uses.map((use) => use.line)))
    const unused = GROUPS.flatMap(({ group }) => list.lines.filter((line) => line.group === group && !used.has(line.id)))
    if (unused.length > 0) out.push(`No step uses: ${unused.map((line) => line.name).join(', ')}`)
  }
  return out.join('\n')
}

function stepText(step: Step, total: number, lines: ListLine[]): string {
  const byId = new Map(lines.map((line) => [line.id, line]))
  const out = [`Step ${step.number} of ${total}: ${step.title}`]
  if (step.words !== '') out.push(step.words)
  out.push(`Places: ${step.places.length > 0 ? step.places.join(', ') : 'nothing'}`)
  const uses = step.uses.map((use) => {
    const line = byId.get(use.line)
    return `${countWords({ count: use.count, unit: line?.unit })} × ${line?.name ?? use.line}`
  })
  out.push(`Uses: ${uses.length > 0 ? uses.join(', ') : 'nothing'}`)
  return out.join('\n')
}

/** Registers the two tools. The agent sees them as `mcp__molda__guia_list` and `mcp__molda__guia_step`. */
export function registerTools(host: MainHost): void {
  host.tools.register({
    name: 'list',
    description:
      "Reads a booklet's list: what to buy, order and make, each line with its count, what it is for, whether the person has ticked it, and its id. Also what is left out and what no step uses.",
    input: { item: z.string().describe('The booklet item id') },
    run: async ({ item }, { project, signal }) => {
      const found = await read(host, item, project, signal)
      if (isReply(found)) return found
      return { text: await listText(host, project, item, found) }
    }
  })

  host.tools.register({
    name: 'step',
    description: "Reads one step of a booklet: its words, what it places and uses, and a picture of the Assembly as that step leaves it.",
    input: { item: z.string().describe('The booklet item id'), step: z.number().int().min(1).describe('The step number, from 1') },
    run: async ({ item, step: number }, { project, signal }) => {
      const found = await read(host, item, project, signal)
      if (isReply(found)) return found
      const { list, steps } = found
      if (steps.length === 0) return refusal(`${item} has no steps yet`)
      const step = steps[number - 1]
      if (!step) return refusal(`${item} has ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}, so there is no step ${number}`)
      const text = stepText(step, steps.length, list.lines)
      try {
        const picture = await host.scene.look(project, {
          view: 'assembly',
          stage: stageFor(steps, number - 1, list.lines),
          ...(step.camera ? { camera: step.camera } : {}),
          size: { width: 800, height: 500 }
        })
        return { text, images: [{ data: picture.data, mimeType: 'image/png' }] }
      } catch (error) {
        return { text: `${text}\nNo picture: ${wordsOf(error)}` }
      }
    }
  })
}
