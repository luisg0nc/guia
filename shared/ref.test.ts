import { describe, expect, it } from 'vitest'
import { itemOf } from './ref'

describe('itemOf', () => {
  it('is the item of a whole item and of a ref below it', () => {
    expect(itemOf('chassis')).toBe('chassis')
    expect(itemOf('chassis/lid')).toBe('chassis')
    expect(itemOf('chassis/lid/hinge')).toBe('chassis')
  })
})
