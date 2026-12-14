import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['main/**/*.test.ts', 'ui/**/*.test.ts', 'shared/**/*.test.ts', 'test/**/*.test.mjs'],
    testTimeout: 10_000
  }
})
