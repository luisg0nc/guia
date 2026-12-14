// The export: the booklet as a page to print and the list as a CSV. A set is made from the build's own files and the
// ticks as they are when it is made, never from the item's folder.

import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BuildProblem, MainHost, Stage } from '@molda/sdk'
import { verdictOf } from '../shared/merge'
import { bookletHtml, listCsv, type PagePicture } from '../shared/printed'
import { stageFor } from '../shared/stage'
import { readList, readSteps, readTicks } from './files'

const FONT_FILES = ['barlow-latin-400-normal', 'barlow-latin-600-normal', 'barlow-semi-condensed-latin-700-normal', 'ibm-plex-mono-latin-400-normal']

const withoutLabels = ({ labels: _labels, ...stage }: Stage): Stage => stage

const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** The fonts the toolkit ships, by name; one that cannot be read is left out and the page falls back to the system's. */
async function readFonts(dir: string, signal: AbortSignal): Promise<Record<string, Uint8Array>> {
  const fonts: Record<string, Uint8Array> = {}
  for (const name of FONT_FILES) {
    const bytes = await readFile(join(dir, `${name}.woff2`), { signal }).catch(() => null)
    if (bytes) fonts[name] = bytes
  }
  return fonts
}

export function registerExport(host: MainHost): void {
  host.exports.register({
    id: 'booklet',
    kind: 'booklet',
    name: 'Booklet',
    line: 'The booklet as a page to print, and the list as a CSV',
    options: {},
    advice: async (_item, { build, signal }) => {
      const steps = await readSteps(build.out, signal)
      if (steps && steps.steps.length > 0) return { line: 'The booklet to print, with a picture of each step.', suggest: { options: {}, pieces: 'all' } }
      return { line: 'Add a step first: the booklet has none.' }
    },
    make: async (item, _options, { project, build, out, signal, say }) => {
      const list = await readList(build.out, signal)
      const stepsFile = await readSteps(build.out, signal)
      if (!list || !stepsFile) throw new Error('This build has no list or steps to export.')
      const steps = stepsFile.steps
      const ticks = await readTicks(host, project, item.id)
      const fonts = await readFonts(join(host.toolkit.dir, 'dist', 'fonts'), signal)

      const pictures: PagePicture[] = []
      const problems: BuildProblem[] = []
      for (const [index, step] of steps.entries()) {
        if (signal.aborted) throw new Error('Stopped.')
        say(`Picturing step ${index + 1} of ${steps.length}`)
        try {
          const picture = await host.scene.look(project, {
            view: 'assembly',
            // No labels: on paper they are a few pixels high, so the page says what a step places in words.
            stage: withoutLabels(stageFor(steps, index, list.lines)),
            ...(step.camera ? { camera: step.camera } : {}),
            size: { width: 1600, height: 1000 }
          })
          pictures.push({ png: picture.data })
        } catch (error) {
          const words = wordsOf(error)
          pictures.push({ none: words })
          problems.push({ severity: 'warning', code: 'picture', message: `Step ${step.number} has no picture: ${words}` })
        }
      }
      if (signal.aborted) throw new Error('Stopped.')

      await writeFile(join(out, 'booklet.html'), bookletHtml({ title: list.title, lines: list.lines, steps, ticks, pictures, fonts }), { signal })
      await writeFile(join(out, 'list.csv'), listCsv(list.lines, ticks), { signal })
      return {
        verdict: `Wrote the booklet: ${verdictOf(steps.length, list.lines.length, '')}.`,
        files: ['booklet.html', 'list.csv'],
        ...(problems.length > 0 ? { problems } : {})
      }
    }
  })
}
