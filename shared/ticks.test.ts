import { describe, expect, it } from 'vitest'
import { cardLineOf, inHand, tickOf, tickWords } from './ticks'
import type { ListLine, Ticks } from './types'

const line = (id: string, count: number, unit?: string): ListLine => ({ id, group: 'buy', count, name: id, ...(unit ? { unit } : {}), for: [], from: [] })
const tick = (count: number) => ({ count, at: '2026-12-14T10:00:00.000Z' })

describe('tickOf', () => {
  it('is unticked with no tick', () => {
    expect(tickOf(line('a', 2), {})).toEqual({ ticked: false })
  })
  it('is ticked when the tick covers the count', () => {
    expect(tickOf(line('a', 4), { a: tick(4) })).toEqual({ ticked: true })
    expect(tickOf(line('a', 3), { a: tick(4) })).toEqual({ ticked: true })
  })
  it('is unticked, with what it had, when the count grew', () => {
    expect(tickOf(line('a', 4), { a: tick(2) })).toEqual({ ticked: false, had: 2 })
  })
})

describe('ticks of lines with names an object already has', () => {
  it('does not see a tick that is inherited', () => {
    expect(tickOf(line('constructor', 1), {})).toEqual({ ticked: false })
    expect(tickOf(line('toString', 1), {})).toEqual({ ticked: false })
    expect(inHand([line('__proto__', 1), line('hasOwnProperty', 1)], {})).toEqual({ have: 0, of: 2 })
  })
  it('sees a tick of an own line keyed __proto__, as it comes from JSON', () => {
    const ticks = JSON.parse(`{"__proto__": {"count": 1, "at": "x"}}`) as Ticks
    expect(tickOf(line('__proto__', 1), ticks)).toEqual({ ticked: true })
  })
})

describe('tickWords', () => {
  it('says what it had and what it needs', () => {
    expect(tickWords(line('a', 4), { ticked: false, had: 2 })).toBe('had 2, needs 4')
    expect(tickWords(line('a', 400, 'g'), { ticked: false, had: 200 })).toBe('had 200, needs 400 g')
  })
  it('says nothing for a line that has no tick or is ticked', () => {
    expect(tickWords(line('a', 4), { ticked: false })).toBe('')
    expect(tickWords(line('a', 4), { ticked: true })).toBe('')
  })
})

describe('inHand', () => {
  it('counts ticked lines, not the grown one nor a tick whose line has gone', () => {
    const lines = [line('a', 1), line('b', 4), line('c', 2)]
    const ticks: Ticks = { a: tick(1), b: tick(2), gone: tick(9) }
    expect(inHand(lines, ticks)).toEqual({ have: 1, of: 3 })
  })
  it('counts nothing for no lines', () => {
    expect(inHand([], { a: tick(1) })).toEqual({ have: 0, of: 0 })
  })
})

describe('cardLineOf', () => {
  it('says how many are in hand', () => {
    expect(cardLineOf({ have: 14, of: 23 })).toBe('14 of 23 in hand')
    expect(cardLineOf({ have: 0, of: 0 })).toBe('Nothing needed yet')
  })
})
