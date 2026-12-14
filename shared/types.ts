import type { StageCamera, Vec3 } from '@molda/sdk'
export type Group = 'buy' | 'order' | 'make'
export interface Supplier { name: string; id?: string; url?: string }
/** One entry of booklet.json's `lines`: an own line (group, count and name all given, key matching no gathered line) or a correction of a gathered line by its id. */
export interface LineEntry { key: string; group?: Group; count?: number; unit?: string; name?: string; words?: string; supplier?: Supplier; omit?: true }
export interface StepEntry { title: string; words?: string; places?: string[]; uses?: Array<string | { line: string; count: number }>; camera?: StageCamera; lift?: Vec3 }
export interface Booklet { format: 1; title: string; reads: string[]; lines: LineEntry[]; steps: StepEntry[] }
/** One line of the merged list. `id` is the gathered `same`, else `<item>/<key>`, else the own entry's key. */
export interface ListLine {
  id: string; group: Group; count: number; unit?: string; name: string; words?: string; supplier?: Supplier
  for: string[]                 // item ids it is for, in the order `reads` names them
  from: Array<{ item: string; key: string; build: number; count: number; ref?: string }>
  same?: string; own?: true; corrected?: Array<'group' | 'count' | 'unit' | 'name' | 'words' | 'supplier'>
}
export interface ListFile { format: 1; title: string; lines: ListLine[]; omitted: ListLine[]; reads: Record<string, number> }
export interface Step { number: number; title: string; words: string; places: string[]; uses: Array<{ line: string; count: number }>; camera?: StageCamera; lift: Vec3 }
export interface StepsFile { format: 1; steps: Step[] }
/** ticks.json: by line id, the count the line had when it was ticked. */
export type Ticks = Record<string, { count: number; at: string }>
export const DEFAULT_LIFT: Vec3 = [0, 0, 40]
/** What the page asks of the main side for one booklet item: the newest good build's list and steps, the ticks and the source. */
export interface PageData {
  title: string
  build: number | null
  list: ListFile | null
  steps: Step[]
  /** The steps were made of the bytes booklet.json has now, so a step may be changed by its number. */
  stepsAreFile: boolean
  ticks: Ticks
  source: { text: string; sha256: string } | { problem: string }
}
