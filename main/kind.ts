// The booklet kind (SDK 1.4): it draws nothing, reads other items, asks what each needs, and keeps the list and the
// steps of its own `booklet.json` as files of the build. It imports the SDK's types only.

import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BuildAnswer, BuildProblem, ItemInfo, KindDef, MainHost, Need, Reads } from '@molda/sdk'
import { bookletText, NEW_BOOKLET, readBooklet } from '../shared/booklet'
import { cardSvg } from '../shared/card'
import { changeWords, checkSteps, listChanges, mergeLines, verdictOf } from '../shared/merge'
import type { Gathered } from '../shared/merge'
import { cardLineOf, inHand } from '../shared/ticks'
import type { Booklet, ListFile, StepsFile } from '../shared/types'
import { newestGood, readList, readTicks } from './files'

const FILE = 'booklet.json'

type BuildOf = NonNullable<KindDef['build']>
type Context = Parameters<BuildOf>[1]

/** The booklet of an item, or why it cannot be read: every problem, one line each. */
async function bookletOf(item: ItemInfo, signal?: AbortSignal): Promise<{ ok: true; booklet: Booklet } | { ok: false; problems: string[] }> {
  const text = await readFile(join(item.dir, FILE), { encoding: 'utf8', signal }).catch(() => null)
  if (text === null) return { ok: false, problems: [`${FILE} is not there`] }
  return readBooklet(text)
}

const severityRank = { error: 0, warning: 1, info: 2 } as const
/** Errors, then warnings, then infos; each group keeps the order it was made in. */
const inOrder = (problems: BuildProblem[]): BuildProblem[] => {
  const rank = (p: BuildProblem): number => severityRank[p.severity ?? 'error']
  return problems.map((problem, index) => ({ problem, index })).sort((a, b) => rank(a.problem) - rank(b.problem) || a.index - b.index).map((one) => one.problem)
}

/** The list of the newest good build of an item that is not this one, if it has one. */
async function previousList(host: MainHost, { project, number, signal }: Context, itemId: string): Promise<ListFile | null> {
  const good = host.builds.latest(project, itemId, 50).find((record) => record.status === 'ok' && record.number !== number)
  if (!good) return null
  const out = host.builds.out(project, itemId, good.number)
  return out === null ? null : readList(out, signal)
}

/**
 * Builds a booklet: reads its file, asks what each item it reads needs, from the build the host handed it, merges the
 * needs with the file's lines, checks the steps, and writes the list, the steps and the card.
 */
async function buildBooklet(host: MainHost, item: ItemInfo, ctx: Context): Promise<BuildAnswer> {
  const { project, out, reads, signal } = ctx
  const needs = host.items.needs
  // The member is optional, from 1.4 on: an older app has none.
  if (!needs) return { ok: false, verdict: 'guia needs a MOLDA whose SDK is 1.4 or later.' }

  const read = await bookletOf(item, signal)
  if (!read.ok) {
    return {
      ok: false,
      verdict: `${FILE} cannot be read: ${read.problems[0]}`,
      problems: read.problems.map((message) => ({ severity: 'error', code: 'file', message }))
    }
  }
  const { booklet } = read

  const problems: BuildProblem[] = []
  const gathered: Gathered[] = []
  const readAt: Record<string, number> = {}
  for (const id of booklet.reads) {
    const built = reads[id]
    if (!built) {
      problems.push({ severity: 'warning', code: 'unbuilt', message: `${id} has no good build yet, so nothing of it is listed` })
      continue
    }
    readAt[id] = built.number
    const got = await needs(project, id, built.number).catch((error: unknown) => {
      problems.push({ severity: 'warning', code: 'needs', message: error instanceof Error ? error.message : String(error) })
      return null
    })
    if (got) gathered.push({ item: id, build: built.number, needs: got.needs as Need[] })
  }

  const merged = mergeLines(gathered, booklet.lines)
  const checked = checkSteps(booklet.steps, merged.lines, booklet.reads)
  const before = await previousList(host, ctx, item.id)
  const change = changeWords(listChanges(before === null ? null : before.lines, merged.lines))

  const list: ListFile = { format: 1, title: booklet.title, lines: merged.lines, omitted: merged.omitted, reads: readAt }
  const steps: StepsFile = { format: 1, steps: checked.steps }
  await writeFile(join(out, 'list.json'), `${JSON.stringify(list, null, 2)}\n`, { signal })
  await writeFile(join(out, 'steps.json'), `${JSON.stringify(steps, null, 2)}\n`, { signal })
  await writeFile(join(out, 'card.svg'), cardSvg(checked.steps.length, booklet.title), { signal })

  return {
    ok: true,
    verdict: verdictOf(checked.steps.length, merged.lines.length, change),
    card: join(out, 'card.svg'),
    problems: inOrder([...problems, ...merged.problems, ...checked.problems]),
    data: { steps: checked.steps.length, things: merged.lines.length, change }
  }
}

/** Registers the booklet kind. */
export function registerBooklet(host: MainHost): void {
  host.items.registerKind({
    kind: 'booklet',
    name: 'Booklet',
    drawsNothing: true,
    create: (item) => ({ [FILE]: bookletText({ ...NEW_BOOKLET, title: item.id }) }),
    sources: [FILE],
    // What it reads is built again only for a change of its own file or the person's Rebuild: a booklet is no hurry.
    reads: async (item, { signal }): Promise<Reads> => {
      const read = await bookletOf(item, signal)
      // A file that cannot be read names nothing: the host then builds it and the build says every problem. A `reads` that
      // throws fails the item with one message and no build runs (the guide says so). Once the file is fixed the host asks again.
      return { items: read.ok ? read.booklet.reads : [], onChange: 'wait' }
    },
    build: (item, ctx) => buildBooklet(host, item, ctx),
    // What the card says is pulled: the host asks after each build, and at the open of the project.
    cardLine: async (item, { project, signal }) => {
      const good = newestGood(host, project, item.id)
      if (!good) return null
      const list = await readList(good.out, signal)
      if (!list) return null
      return cardLineOf(inHand(list.lines, await readTicks(host, project, item.id)))
    }
  })
}
