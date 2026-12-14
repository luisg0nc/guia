// The booklet's card on the Map: a lined first page and up to three numbered ones, as the mock draws it. A 320 by 200
// SVG that names nothing outside itself and follows the theme.

const MOST_PAGES = 3

/** Text for an XML attribute or element. */
function escapeXml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const STYLE = [
  '.bg{fill:#EEF0F1}',
  '.pg{fill:#F8F9F9;stroke:rgba(30,36,39,.26);stroke-width:1.5}',
  '.line{stroke:rgba(30,36,39,.26);stroke-width:1}',
  '.num,.more{fill:#3A4348;font-family:\'Barlow Semi Condensed\',sans-serif;font-weight:700}',
  '@media (prefers-color-scheme: dark){',
  '.bg{fill:#252B2F}',
  '.pg{fill:#2C3338;stroke:rgba(230,234,236,.22)}',
  '.line{stroke:rgba(230,234,236,.22)}',
  '.num,.more{fill:#C3CACE}',
  '}'
].join('')

/** The card of a booklet of `steps` steps. */
export function cardSvg(steps: number, title: string): string {
  const shown = Math.min(Math.max(steps, 0), MOST_PAGES)
  const more = steps - shown
  const pages = 1 + shown
  const left = 16
  const gap = 10
  const top = 16
  const height = more > 0 ? 148 : 168
  const width = (320 - 2 * left - gap * (pages - 1)) / pages
  const parts: string[] = []
  for (let i = 0; i < pages; i++) {
    const x = left + i * (width + gap)
    parts.push(`<rect class="pg" x="${x}" y="${top}" width="${width}" height="${height}" rx="6"/>`)
    if (i === 0) {
      for (let y = top + 14; y < top + height - 6; y += 12) parts.push(`<line class="line" x1="${x + 8}" y1="${y}" x2="${x + width - 8}" y2="${y}"/>`)
    } else {
      parts.push(`<text class="num" x="${x + width / 2}" y="${top + height / 2 + 14}" text-anchor="middle" font-size="40">${i}</text>`)
    }
  }
  if (more > 0) parts.push(`<text class="more" x="${320 - left}" y="186" text-anchor="end" font-size="18">+${more}</text>`)
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200" role="img" aria-label="${escapeXml(title)}">`,
    `<style>${STYLE}</style>`,
    '<rect class="bg" width="320" height="200"/>',
    ...parts,
    '</svg>',
    ''
  ].join('\n')
}
