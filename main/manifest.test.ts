// The manifest is one the SDK reads without a problem or a warning, and its version is the package's.

import { readFileSync } from 'node:fs'
import { parseManifest } from '@molda/sdk'
import { expect, test } from 'vitest'

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))

test('toolkit.json is read with no problem and no warning', () => {
  const result = parseManifest(read('../toolkit.json'))
  expect(result.ok).toBe(true)
  expect('warnings' in result ? result.warnings : undefined).toBeUndefined()
})

test("the manifest's version is the package's", () => {
  const manifest = read('../toolkit.json') as { version: string }
  const pkg = read('../package.json') as { version: string }
  expect(manifest.version).toBe(pkg.version)
})

test('it names the one kind and its two views', () => {
  const result = parseManifest(read('../toolkit.json'))
  if (!result.ok) throw new Error(result.problems.join('; '))
  expect(result.manifest.id).toBe('guia')
  expect(result.manifest.items.map((i) => i.kind)).toEqual(['booklet'])
  expect(result.manifest.views.map((v) => v.id)).toEqual(['steps', 'list'])
  expect(result.manifest.description.length).toBeLessThanOrEqual(140)
})

test('a new project starts with it switched off, until it comes out at 1.0', () => {
  const result = parseManifest(read('../toolkit.json'))
  if (!result.ok) throw new Error(result.problems.join('; '))
  expect(result.manifest.startsOff).toBe(true)
})
