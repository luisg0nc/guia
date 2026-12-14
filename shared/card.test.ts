import { describe, expect, it } from 'vitest'
import { cardSvg } from './card'

describe('cardSvg', () => {
  it('is self-contained and follows the theme', () => {
    const svg = cardSvg(5, 'Cart')
    expect(svg).toMatch(/^<svg /)
    expect(svg).toContain('width="320"')
    expect(svg).toContain('height="200"')
    // The namespace is the one address it needs to be an image; nothing else is named.
    expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toContain('http')
    expect(svg).not.toContain('<script')
    expect(svg).not.toContain('href')
    expect(svg).toContain('prefers-color-scheme: dark')
    for (const c of ['#F8F9F9', '#EEF0F1', '#2C3338', '#252B2F', '#3A4348', '#C3CACE']) expect(svg).toContain(c)
  })

  it('numbers up to three pages and says how many more', () => {
    const five = cardSvg(5, 'Cart')
    expect(five).toContain('+2')
    for (const n of ['>1<', '>2<', '>3<']) expect(five).toContain(n)
    expect(five).not.toContain('>4<')
    const two = cardSvg(2, 'Cart')
    expect(two).not.toContain('+')
    expect(two).toContain('>2<')
    expect(two).not.toContain('>3<')
    expect(cardSvg(3, 'Cart')).not.toContain('+')
  })

  it('draws only the lined page for no steps', () => {
    const none = cardSvg(0, 'Cart')
    expect(none).not.toContain('>1<')
    expect(none).toContain('class="line"')
  })

  it('escapes the title', () => {
    const svg = cardSvg(1, '<a> & "b" \'c\'\nd')
    expect(svg).toContain('aria-label="&lt;a&gt; &amp; &quot;b&quot; &apos;c&apos; d"')
    expect(svg).not.toContain('<a>')
  })
})
