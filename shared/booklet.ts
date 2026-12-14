// booklet.json, the one source of a booklet item, read strictly: every problem names its place, none is zod's own words,
// and a file is refused only when it cannot be read whole.

import type { Vec3 } from '@molda/sdk'
import { z } from 'zod'
import type { Booklet } from './types'

export const MOST_READS = 16
export const MOST_LINES = 500
export const MOST_STEPS = 200
const MOST_PLACES = 50
const MOST_USES = 100

/** An item id, as a kind's folder is named. */
export const ITEM_ID = /^[a-z][a-z0-9-]{0,39}$/
/** The longest line key: a gathered line is `<item>/<key>`, 40 + 1 + 100, and a variant adds `#n`. */
export const MOST_KEY = 200
/** A line's key: printable ASCII with no space. */
export const LINE_KEY = new RegExp(`^[\\x21-\\x7e]{1,${MOST_KEY}}$`)
/** A place has no space and no control character, and no empty part after a slash: the host refuses either in a label. */
const PLACE = /^[a-z][a-z0-9-]{0,39}(\/[^\s\p{Cc}/]+)*$/u
const CONTROL = /\p{Cc}/u

/** A run of what ends a line: a newline, a return, and Unicode's line and paragraph separators. */
const LINE_BREAKS = /[\n\r\p{Zl}\p{Zp}]+/u
const oneLine = (value: string): string => value.split(LINE_BREAKS).join(' ')

const isText = (value: unknown): value is string => typeof value === 'string'
const isLine = (longest: number) => (value: unknown): boolean =>
  isText(value) && value.trim() !== '' && value.length <= longest && !LINE_BREAKS.test(value) && !CONTROL.test(value)
const isNumberWithin = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit
const isCount = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1e9
const isVec = (limit: number) => (value: unknown): boolean =>
  Array.isArray(value) && value.length === 3 && value.every((n) => isNumberWithin(n, limit))

/** A value that fits `rule`. Whatever is wrong with it, it is one problem, which says what it must be. */
const check = <T>(rule: (value: unknown) => boolean, must: string) => z.custom<T>(rule, { error: must })

const LINE_MUST = (longest: number) => `must be 1 to ${longest} characters on one line`
const COUNT_MUST = 'must be a number above 0 and at most 1e9'
const line = (longest: number) => check<string>(isLine(longest), LINE_MUST(longest))
const count = check<number>(isCount, COUNT_MUST)
const words = (longest: number) => check<string>((v) => isText(v) && v.length <= longest, `must be at most ${longest} characters`)
const lineKey = check<string>((v) => isText(v) && LINE_KEY.test(v), `must be 1 to ${MOST_KEY} printable characters with no space`)
const vec = (limit: string) => check<Vec3>(isVec(Number(limit)), `must be three numbers, none more than ${limit} from 0`)

const OBJECT_WITH = (what: string) => ({ error: `must be an object with ${what}` })

const supplier = z
  .object(
    {
      name: line(120),
      id: line(120).optional(),
      url: check<string>((v) => isText(v) && v.length <= 2000 && /^https?:\/\/\S+$/i.test(v), 'must be an http or https address of at most 2000 characters').optional()
    },
    OBJECT_WITH('a name')
  )
  .strict()

const lineEntry = z
  .object(
    {
      key: lineKey,
      group: check<'buy' | 'order' | 'make'>((v) => v === 'buy' || v === 'order' || v === 'make', 'must be buy, order or make').optional(),
      count: count.optional(),
      unit: line(20).optional(),
      name: line(120).optional(),
      words: words(2000).optional(),
      supplier: supplier.optional(),
      omit: check<true>((v) => v === true, 'must be true').optional()
    },
    OBJECT_WITH('a key')
  )
  .strict()

const useObject = z
  .object({ line: check<string>((v) => isText(v) && LINE_KEY.test(v), 'must be a line key'), count }, OBJECT_WITH('a line and a count'))
  .strict()

/** A line key, or an object with a line and a count: told apart by what it is, so that a problem of the object is its own. */
const use = z.custom<string | { line: string; count: number }>().superRefine((value, ctx) => {
  if (isText(value)) {
    if (!LINE_KEY.test(value)) ctx.addIssue({ code: 'custom', message: `must be 1 to ${MOST_KEY} printable characters with no space` })
  } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const read = useObject.safeParse(value)
    if (!read.success) {
      for (const issue of read.error.issues) {
        if (issue.code === 'unrecognized_keys') for (const key of issue.keys) ctx.addIssue({ code: 'custom', path: [...issue.path, key], message: 'is not known' })
        else ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message })
      }
    }
  } else {
    ctx.addIssue({ code: 'custom', message: 'must be a line key or an object with a line and a count' })
  }
})

const camera = z
  .object({ position: vec('1e9'), target: vec('1e9') }, OBJECT_WITH('a position and a target'))
  .strict()
  .refine((c) => c.position.some((n, i) => n !== c.target[i]), { error: 'must have a position and a target that are not the same point' })

const at = (most: number, what: string) => (list: unknown[], ctx: z.RefinementCtx) => {
  if (list.length > most) ctx.addIssue({ code: 'custom', message: `must ${what}` })
}

const stepEntry = z
  .object(
    {
      title: line(120),
      words: words(4000).optional(),
      places: z
        .array(
          check<string>((v) => isText(v) && v.length <= 200 && PLACE.test(v), 'must be an item id, or an item id and a part after a /, with no spaces, at most 200 characters'),
          { error: 'must be a list of places' }
        )
        .superRefine(at(MOST_PLACES, `name at most ${MOST_PLACES} places`))
        .optional(),
      uses: z.array(use, { error: 'must be a list of line keys' }).superRefine(at(MOST_USES, `name at most ${MOST_USES} lines`)).optional(),
      camera: camera.optional(),
      lift: vec('10000').optional()
    },
    OBJECT_WITH('a title')
  )
  .strict()

const schema = z
  .object(
    {
      format: z.literal(1, { error: 'must be 1' }).default(1),
      title: line(120),
      reads: z
        .array(check<string>((v) => isText(v) && ITEM_ID.test(v), 'must be an item id: small letters, digits or hyphens, a letter first, at most 40'), {
          error: 'must be a list of item ids'
        })
        .superRefine((ids, ctx) => {
          if (ids.length > MOST_READS) ctx.addIssue({ code: 'custom', message: `must name at most ${MOST_READS} items` })
          const twice = ids.find((id, i) => ids.indexOf(id) !== i)
          if (twice !== undefined) ctx.addIssue({ code: 'custom', message: `names "${oneLine(String(twice))}" twice` })
        }),
      lines: z
        .array(lineEntry, { error: 'must be a list of lines' })
        .superRefine((lines, ctx) => {
          if (lines.length > MOST_LINES) ctx.addIssue({ code: 'custom', message: `must have at most ${MOST_LINES} lines` })
          lines.forEach((entry, i) => {
            if (lines.findIndex((other) => other.key === entry.key) !== i) ctx.addIssue({ code: 'custom', path: [i, 'key'], message: `"${entry.key}" comes twice` })
          })
        })
        .default([]),
      steps: z
        .array(stepEntry, { error: 'must be a list of steps' })
        .superRefine(at(MOST_STEPS, `have at most ${MOST_STEPS} steps`))
        .default([])
    },
    OBJECT_WITH('a title, reads, lines and steps')
  )
  .strict()

/** `['steps', 2, 'uses', 0]` as `steps[2].uses[0]`. */
const where = (path: PropertyKey[]): string => path.map((key, i) => (typeof key === 'number' ? `[${key}]` : `${i ? '.' : ''}${oneLine(String(key))}`)).join('')

/** The text without the byte order mark an editor may have put first: JSON.parse refuses it. */
export const withoutBom = (text: string): string => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)

/** What a text of `booklet.json` comes to: the booklet, or every problem that stops it, one line each, each naming its place. */
export function readBooklet(text: string): { ok: true; booklet: Booklet } | { ok: false; problems: string[] } {
  let value: unknown
  try {
    value = JSON.parse(withoutBom(text))
  } catch (error) {
    return { ok: false, problems: [`booklet.json is not JSON: ${oneLine(error instanceof Error ? error.message : String(error))}`] }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ok: false, problems: ['booklet.json must be an object with a title, reads, lines and steps'] }
  }
  const read = schema.safeParse(value)
  if (read.success) return { ok: true, booklet: read.data as Booklet }
  const problems = read.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => `${where([...issue.path, key])} is not known`)
      : [issue.path.length ? `${where(issue.path)} ${oneLine(issue.message)}` : oneLine(issue.message)]
  )
  return { ok: false, problems }
}

/** The text of a `booklet.json`, as MOLDA writes it. */
export const bookletText = (booklet: unknown): string => JSON.stringify(booklet, null, 2) + '\n'

/** A booklet with nothing in it yet. */
export const NEW_BOOKLET: Booklet = { format: 1, title: 'Booklet', reads: [], lines: [], steps: [] }
