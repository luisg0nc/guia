// The line guia adds to a prompt: when a booklet is out of date and what changed at its last build.

import { afterEach, describe, expect, test } from 'vitest'
import { registerPrompt } from './prompt'
import { type TestHost, testHost } from './testHost'

let t: TestHost
afterEach(() => t?.cleanup())

const ask = async (): Promise<string> => {
  const part = t.parts[0]!
  return part.promptContext!(t.project, 'hello')
}

function setup(): void {
  t = testHost()
  t.addItem('chassis')
  registerPrompt(t.host)
}

describe('promptContext', () => {
  test('it says nothing for no booklet, or booklets that are current and unchanged', async () => {
    setup()
    expect(await ask()).toBe('')
    t.addItem('guide', 'booklet', 'guia')
    t.addRecord('guide', { number: 1, data: { steps: 2, things: 3, change: '' } })
    expect(await ask()).toBe('')
  })

  test('a booklet that is behind says what was built since', async () => {
    setup()
    t.addItem('guide', 'booklet', 'guia')
    t.states.set('guide', { behind: ['chassis', 'motor'] })
    expect(await ask()).toBe('guide is out of date: chassis, motor built since. Its list changes when it is built again.')
  })

  test('a newest good build with a change says it, and a failed build after it does not hide it', async () => {
    setup()
    t.addItem('guide', 'booklet', 'guia')
    t.addRecord('guide', { number: 1, data: { steps: 2, things: 3, change: '1 new' } })
    t.addRecord('guide', { number: 2, data: { steps: 2, things: 4, change: '2 new, 1 gone' } })
    t.addRecord('guide', { number: 3, status: 'failed' })
    expect(await ask()).toBe('guide changed at its last build: 2 new, 1 gone.')
  })

  test('the change is told once for each build, and again for the next one', async () => {
    setup()
    t.addItem('guide', 'booklet', 'guia')
    t.states.set('guide', { behind: ['chassis'] })
    t.addRecord('guide', { number: 1, data: { steps: 1, things: 1, change: '1 new' } })
    const out = 'guide is out of date: chassis built since. Its list changes when it is built again.'
    expect(await ask()).toBe(`${out}\nguide changed at its last build: 1 new.`)
    expect(await ask()).toBe(out)
    t.addRecord('guide', { number: 2, data: { steps: 1, things: 2, change: '1 count changed' } })
    expect(await ask()).toBe(`${out}\nguide changed at its last build: 1 count changed.`)
    expect(await ask()).toBe(out)
  })

  test('both, for each booklet of guia in turn; other items and toolkits are passed over', async () => {
    setup()
    t.addItem('guide', 'booklet', 'guia')
    t.addItem('second', 'booklet', 'guia')
    t.addItem('foreign', 'booklet', 'other')
    t.addItem('note', 'note', 'example')
    t.states.set('guide', { behind: ['chassis'] })
    t.states.set('foreign', { behind: ['chassis'] })
    t.addRecord('guide', { number: 1, data: { steps: 1, things: 1, change: '1 new' } })
    t.addRecord('second', { number: 1, data: { steps: 1, things: 1, change: '1 count changed' } })
    expect((await ask()).split('\n')).toEqual([
      'guide is out of date: chassis built since. Its list changes when it is built again.',
      'guide changed at its last build: 1 new.',
      'second changed at its last build: 1 count changed.'
    ])
  })

  test('data that is not as written, or a state that throws, is passed over', async () => {
    setup()
    t.addItem('guide', 'booklet', 'guia')
    t.addRecord('guide', { number: 1, data: 'nonsense' })
    t.addItem('second', 'booklet', 'guia')
    t.addRecord('second', { number: 1, data: { change: 5 } })
    t.host.builds.state = () => {
      throw new Error('no state')
    }
    expect(await ask()).toBe('')
  })
})
