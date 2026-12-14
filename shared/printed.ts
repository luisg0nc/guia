// The export's two files, as text: the booklet as one page that needs no MOLDA (the Folheto look of the mock, on paper),
// and the list as a CSV. Pure: the main side reads the build and the ticks, takes the pictures and hands them in.
// The colours are the mock's light ones, written here: the page is no part of the app, so it has no app tokens.

import { plural } from './merge'
import { litLines, stageFor } from './stage'
import { countWords, tickOf } from './ticks'
import type { Group, ListLine, Step, Ticks } from './types'

export type PagePicture = { png: Uint8Array } | { none: string }

export interface BookletInput {
  title: string
  lines: ListLine[]
  steps: Step[]
  ticks: Ticks
  /** One for each step, in order; a step with none says so. */
  pictures: PagePicture[]
  /** The woff2 bytes by file name without its extension; one that is not here is left out and the page falls back. */
  fonts: Record<string, Uint8Array>
}

/** Every text that reaches the page goes through here. */
const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const base64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64')

const GROUPS: Array<{ group: Group; heading: string }> = [
  { group: 'buy', heading: 'To buy' },
  { group: 'order', heading: 'To order' },
  { group: 'make', heading: 'To make' }
]

const FONTS: Array<{ file: string; family: string; weight: number }> = [
  { file: 'barlow-latin-400-normal', family: 'Barlow', weight: 400 },
  { file: 'barlow-latin-600-normal', family: 'Barlow', weight: 600 },
  { file: 'barlow-semi-condensed-latin-700-normal', family: 'Barlow Semi Condensed', weight: 700 },
  { file: 'ibm-plex-mono-latin-400-normal', family: 'IBM Plex Mono', weight: 400 }
]

const CSS = `
:root{--ground:#DCE0E2;--surface:#EEF0F1;--raised:#F8F9F9;--ink:#1E2427;--ink-2:#3A4348;--muted:#515B61;--line:rgba(30,36,39,.14);--line-2:rgba(30,36,39,.26);--accent:#F5C400;--on-accent:#1E2427;--font-name:'Barlow Semi Condensed','Barlow',system-ui,sans-serif;--font-ui:'Barlow',system-ui,sans-serif;--font-mono:'IBM Plex Mono',ui-monospace,monospace}
*{box-sizing:border-box}
body{margin:0;padding:24px 0;background:var(--ground);color:var(--ink);font:15px/1.4 var(--font-ui);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{break-after:page;position:relative;display:flex;flex-direction:column;width:273mm;height:186mm;margin:0 auto 24px;padding:9mm 10mm;overflow:hidden;border-radius:20px;background:var(--raised);box-shadow:0 18px 30px -18px rgba(30,36,39,.45),0 3px 6px -2px rgba(30,36,39,.14)}
.page:last-of-type{break-after:auto}
h1{margin:0;font:700 34px/1.05 var(--font-name)}
.sub{margin:2px 0 10px;color:var(--muted)}
h2{margin:14px 0 4px;font:600 12px var(--font-ui);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
table{width:100%;border-collapse:collapse}
td{padding:4px 8px;border-top:1px solid var(--line);vertical-align:baseline}
td.tick{width:26px;font-size:18px;line-height:1}
td.qty{width:64px;font:700 15px var(--font-name);white-space:nowrap}
td.for{color:var(--muted);font-size:13px}
td.sup{font-size:13px;text-align:right;white-space:nowrap}
.words{display:block;color:var(--muted);font-size:13px;white-space:pre-line}
.mono{font-family:var(--font-mono);font-size:.86em}
.box{align-self:flex-start;display:flex;flex-wrap:wrap;gap:10px 18px;padding:10px 14px;border:2px solid var(--ink);border-radius:14px;background:var(--surface)}
.use{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:54px;padding:4px 8px;border-radius:10px;font-size:12px;color:var(--ink-2)}
.use b{font:700 16px var(--font-name);color:var(--ink)}
.use.new{background:var(--accent);color:var(--on-accent)}
.pic{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:6px 0}
.pic img{max-width:100%;max-height:100%;object-fit:contain}
.placed{margin:0;padding:2px 0 6px;color:var(--ink-2);font-size:14px}
.none{color:var(--muted);text-align:center}
.foot{display:flex;align-items:flex-end;justify-content:space-between;gap:24px}
.num{font:700 120px/1 var(--font-name);color:var(--ink)}
.say{max-width:110mm;text-align:right;color:var(--ink-2);white-space:pre-line}
.say strong{display:block;font:600 20px var(--font-name);color:var(--ink)}
@page{size:A4 landscape;margin:12mm}
@media print{body{padding:0;background:#fff}.page{margin:0;border-radius:0;box-shadow:none;width:auto;height:186mm}}
`

/** `4×`, or `400 g` for a line with a unit. */
const qty = (count: number, unit?: string): string => (unit ? countWords({ count, unit }) : `${count}×`)

/** A supplier address is a link only when it is http or https. */
const linkable = (url: string | undefined): url is string => url !== undefined && /^https?:\/\//i.test(url)

function supplierCell(line: ListLine): string {
  const supplier = line.supplier
  if (!supplier) return ''
  const text = `${esc(supplier.name)}${supplier.id ? ` <span class="mono">${esc(supplier.id)}</span>` : ''}`
  return linkable(supplier.url) ? `<a href="${esc(supplier.url)}" rel="noreferrer">${text}</a>` : text
}

function listPage(input: BookletInput): string {
  const groups = GROUPS.flatMap(({ group, heading }) => {
    const lines = input.lines.filter((line) => line.group === group)
    if (lines.length === 0) return []
    const rows = lines.map((line) => {
      const words = line.words ? `<span class="words">${esc(line.words)}</span>` : ''
      return `<tr><td class="tick">${tickOf(line, input.ticks).ticked ? '☑' : '☐'}</td><td class="qty">${esc(qty(line.count, line.unit))}</td><td>${esc(line.name)}${words}</td><td class="for">${esc(line.for.join(', '))}</td><td class="sup">${supplierCell(line)}</td></tr>`
    })
    return [`<h2>${heading}</h2><table>${rows.join('')}</table>`]
  })
  const n = input.steps.length
  return `<section class="page list"><h1>What you need</h1><div class="sub">${esc(input.title)} · ${plural(n, 'step')}</div>${groups.join('')}</section>`
}

function stepPage(input: BookletInput, index: number, before: Set<string>): string {
  const step = input.steps[index]!
  const byId = new Map(input.lines.map((line) => [line.id, line]))
  const fresh = litLines(step, input.lines)
  const box = step.uses.map((use) => {
    const line = byId.get(use.line)
    const isNew = fresh.has(use.line) && !before.has(use.line)
    return `<div class="use${isNew ? ' new' : ''}"><b>${esc(qty(use.count, line?.unit))}</b> ${esc(line?.name ?? use.line)}</div>`
  })
  const picture = input.pictures[index]
  const pic = picture && 'png' in picture ? `<img alt="${esc(`Step ${step.number}`)}" src="data:image/png;base64,${base64(picture.png)}">` : `<div class="none">${esc(picture?.none ?? 'No picture.')}</div>`
  // The picture has no labels (they would be a few pixels high on paper), so what the step places is said here.
  const placed = (stageFor(input.steps, index, input.lines).labels ?? []).map((label) => esc(label.text))
  const caption = placed.length > 0 ? `<p class="placed">Placed in this step: ${placed.join(', ')}</p>` : ''
  return `<section class="page step">${box.length > 0 ? `<div class="box">${box.join('')}</div>` : ''}<div class="pic">${pic}</div>${caption}<div class="foot"><div class="num">${step.number}</div><div class="say"><strong>${esc(step.title)}</strong>${esc(step.words)}</div></div></section>`
}

/** One self-contained page with no script: the list, then a page for each step, to read on screen or to print. */
export function bookletHtml(input: BookletInput): string {
  const faces = FONTS.filter(({ file }) => input.fonts[file] !== undefined).map(
    ({ file, family, weight }) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${base64(input.fonts[file]!)}) format('woff2')}`
  )
  const lit = new Set<string>()
  const steps = input.steps.map((step, index) => {
    const page = stepPage(input, index, new Set(lit))
    for (const id of litLines(step, input.lines)) lit.add(id)
    return page
  })
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${esc(input.title)}</title><style>${faces.join('')}${CSS}</style></head><body>${listPage(input)}${steps.join('')}</body></html>\n`
}

/** A cell for a sheet: a leading quote where it would be run as a formula, quoted where it holds a separator or a line break. */
function cell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[,"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** The list as a CSV with CRLF line ends, one row for a line. `in hand` follows the ticks. */
export function listCsv(lines: ListLine[], ticks: Ticks): string {
  const rows = lines.map((line) =>
    [line.group, String(line.count), line.unit ?? '', line.name, line.for.join('; '), line.supplier?.name ?? '', line.supplier?.id ?? '', line.supplier?.url ?? '', tickOf(line, ticks).ticked ? 'yes' : 'no'].map(cell).join(',')
  )
  return ['group,count,unit,name,for,supplier,supplier id,link,in hand', ...rows].map((row) => `${row}\r\n`).join('')
}
