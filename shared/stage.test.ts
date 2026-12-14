import { describe, expect, it } from 'vitest'
import { litLines, stageFor } from './stage'
import { DEFAULT_LIFT } from './types'
import type { ListLine, Step } from './types'

const step = (number: number, places: string[], extra: Partial<Step> = {}): Step => ({ number, title: `S${number}`, words: '', places, uses: [], lift: DEFAULT_LIFT, ...extra })
const line = (id: string, extra: Partial<ListLine> = {}): ListLine => ({ id, group: 'buy', count: 1, name: id, for: [], from: [], ...extra })

describe('stageFor', () => {
  const steps = [step(1, ['chassis']), step(2, ['mount', 'chassis/lid']), step(3, ['motor'])]

  it('draws what the steps so far placed, in first-placed order', () => {
    expect(stageFor(steps, 1, []).items).toEqual(['chassis', 'mount'])
    expect(stageFor(steps, 0, []).items).toEqual(['chassis'])
    expect(stageFor(steps, 2, []).items).toEqual(['chassis', 'mount', 'motor'])
  })

  it('hides nothing a step so far placed', () => {
    expect(stageFor(steps, 1, []).hidden).toEqual([])
  })

  it('hides a ref a later step places, of an item drawn', () => {
    const later = [step(1, ['chassis']), step(2, ['mount']), step(3, ['chassis/lid', 'motor/shaft'])]
    expect(stageFor(later, 0, []).hidden).toEqual(['chassis/lid'])
    expect(stageFor(later, 1, []).hidden).toEqual(['chassis/lid'])
    expect(stageFor(later, 2, []).hidden).toEqual([])
  })

  it('lifts and emphasises the places of the step', () => {
    const got = stageFor([...steps.slice(0, 2)], 1, [])
    expect(got.moves).toEqual({ mount: [0, 0, 40], 'chassis/lid': [0, 0, 40] })
    expect(got.emphasis).toEqual(['mount', 'chassis/lid'])
  })

  it('uses the lift of the step', () => {
    expect(stageFor([step(1, ['a'], { lift: [5, 0, 0] })], 0, []).moves).toEqual({ a: [5, 0, 0] })
  })

  it('labels a place with the first make line of its item, else its last part', () => {
    const lines = [
      line('buy1', { from: [{ item: 'mount', key: 'k', build: 1, count: 1 }] }),
      line('make1', { group: 'make', name: 'Mount plate', from: [{ item: 'mount', key: 'k', build: 1, count: 1 }] }),
      line('make2', { group: 'make', name: 'Other', from: [{ item: 'mount', key: 'k2', build: 1, count: 1 }] })
    ]
    const got = stageFor(steps, 1, lines)
    expect(got.labels).toEqual([
      { ref: 'mount', text: 'Mount plate' },
      { ref: 'chassis/lid', text: 'lid' }
    ])
  })

  it('looks for the ref too when the place is a ref', () => {
    const lines = [
      line('m1', { group: 'make', name: 'Lid', from: [{ item: 'chassis', key: 'k', build: 1, count: 1, ref: 'chassis/lid' }] }),
      line('m2', { group: 'make', name: 'Wrong', from: [{ item: 'chassis', key: 'k2', build: 1, count: 1, ref: 'chassis/base' }] })
    ]
    expect(stageFor([step(1, ['chassis/lid'])], 0, lines).labels).toEqual([{ ref: 'chassis/lid', text: 'Lid' }])
  })

  it('cuts a label to 60 characters and keeps at most 50', () => {
    const long = line('m', { group: 'make', name: 'x'.repeat(100), from: [{ item: 'a', key: 'k', build: 1, count: 1 }] })
    expect(stageFor([step(1, ['a'])], 0, [long]).labels![0]!.text).toHaveLength(60)
    const many = Array.from({ length: 70 }, (_, i) => `i${i}`)
    expect(stageFor([step(1, many)], 0, []).labels).toHaveLength(50)
  })
})

describe('stageFor within the host\'s limits', () => {
  it('keeps the first 200 items, and of what names the others, only what stays', () => {
    const items = Array.from({ length: 230 }, (_, i) => `i${i}`)
    const got = stageFor([step(1, items.slice(0, 220)), step(2, [...items.slice(220), 'i0/x'])], 0, [])
    expect(got.items).toHaveLength(200)
    expect(got.items[0]).toBe('i0')
    expect(got.items.at(-1)).toBe('i199')
    const kept = new Set(got.items)
    expect(Object.keys(got.moves!).every((ref) => kept.has(ref.split('/')[0]!))).toBe(true)
    expect(got.emphasis!.every((ref) => kept.has(ref.split('/')[0]!))).toBe(true)
    expect(got.labels!.every((label) => kept.has(label.ref.split('/')[0]!))).toBe(true)
    expect(got.hidden!.every((ref) => kept.has(ref.split('/')[0]!))).toBe(true)
  })

  it('keeps the first 500 hidden refs', () => {
    const later = Array.from({ length: 600 }, (_, i) => `a/part-${i}`)
    const steps = [step(1, ['a']), ...Array.from({ length: 12 }, (_, k) => step(k + 2, later.slice(k * 50, k * 50 + 50)))]
    const got = stageFor(steps, 0, [])
    expect(got.hidden).toHaveLength(500)
    expect(got.hidden![0]).toBe('a/part-0')
  })

  it('writes a label on one line, whatever a name holds', () => {
    const odd = line('m', { group: 'make', name: 'a\tb\u0085c', from: [{ item: 'a', key: 'k', build: 1, count: 1 }] })
    expect(stageFor([step(1, ['a'])], 0, [odd]).labels).toEqual([{ ref: 'a', text: 'a b c' }])
  })
})

describe('litLines', () => {
  const lines = [
    line('used'),
    line('make-whole', { group: 'make', from: [{ item: 'mount', key: 'k', build: 1, count: 1 }] }),
    line('buy-whole', { from: [{ item: 'mount', key: 'k', build: 1, count: 1 }] }),
    line('buy-ref', { from: [{ item: 'chassis', key: 'k', build: 1, count: 1, ref: 'chassis/lid' }] }),
    line('other-ref', { from: [{ item: 'chassis', key: 'k', build: 1, count: 1, ref: 'chassis/base' }] }),
    line('make-elsewhere', { group: 'make', from: [{ item: 'motor', key: 'k', build: 1, count: 1 }] })
  ]
  it('lights uses, make lines of a whole item and lines of a ref placed', () => {
    const s = step(1, ['mount', 'chassis/lid'], { uses: [{ line: 'used', count: 1 }] })
    expect([...litLines(s, lines)].sort()).toEqual(['buy-ref', 'make-whole', 'used'])
  })
})
