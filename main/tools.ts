// guia's tools for Claude (`mcp__molda__guia_list`, `mcp__molda__guia_step`). They only read: ticks are the person's,
// and no tool sets one.

import type { MainHost, ProjectRef, ToolReply } from '@molda/sdk'
import { z } from 'zod'
import { litLines, stageFor } from '../shared/stage'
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

/** The most characters of the list's text; the host passes on 8000 and cuts the rest without a word. */
const MOST_TEXT = 7800
const MOST_TAIL_LINE = 1000
const ROOM_FOR_MORE = 30

const cutTo = (text: string, most: number): string => (text.length <= most ? text : `${text.slice(0, most - 1)}…`)

async function listText(host: MainHost, project: ProjectRef, itemId: string, found: { list: ListFile; steps: Step[]; number: number }): Promise<string> {
  const { list, steps, number } = found
  const ticks = await readTicks(host, project, itemId)
  const { have, of } = inHand(list.lines, ticks)
  const head = `${list.title}, build #${number}: ${have} of ${of} in hand.`
  const tail: string[] = []
  if (list.omitted.length > 0) tail.push(cutTo(`Left out: ${list.omitted.map((line) => line.name).join(', ')}`, MOST_TAIL_LINE))
  // As the build's own problems say it: only a booklet that has steps can leave a line out of them, and a line is used
  // when any step lights it.
  if (steps.length > 0) {
    const lit = new Set(steps.flatMap((step) => [...litLines(step, list.lines)]))
    const unused = GROUPS.flatMap(({ group }) => list.lines.filter((line) => line.group === group && !lit.has(line.id)))
    if (unused.length > 0) tail.push(cutTo(`No step uses: ${unused.map((line) => line.name).join(', ')}`, MOST_TAIL_LINE))
  }

  // The groups take what the first line and the tail leave; past it they stop, and say how many lines are not shown.
  let room = MOST_TEXT - ROOM_FOR_MORE - head.length - 1 - tail.reduce((sum, line) => sum + line.length + 1, 0)
  const body: string[] = []
  let left = 0
  for (const { group, heading } of GROUPS) {
    const lines = list.lines.filter((line) => line.group === group)
    let titled = false
    for (const line of lines) {
      const text = lineText(line, ticks)
      const cost = text.length + 1 + (titled ? 0 : heading.length + 1)
      if (left > 0 || cost > room) {
        left++
        continue
      }
      if (!titled) body.push(heading)
      titled = true
      body.push(text)
      room -= cost
    }
  }
  if (left > 0) body.push(`- and ${left} more lines`)
  return [head, ...body, ...tail].join('\n')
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
