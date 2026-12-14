// Bundles the toolkit's two modules, each into one file with what it imports inside it: `dist/main.js`, which runs in
// the app's main process, and `dist/ui.js`, which runs in its window. Each has to be one file: when the app reloads a
// toolkit, only that file is read again. three.js stays out of the second: the window has the app's own copy. The
// fonts are copied to `dist/fonts/`, since the export reads them at run time and a packed toolkit holds only `dist/`.

import { cpSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const shared = {
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  bundle: true,
  format: 'esm',
  logLevel: 'warning'
}

await build({ ...shared, entryPoints: ['main/index.ts'], outfile: 'dist/main.js', platform: 'node', target: 'node22' })
await build({ ...shared, entryPoints: ['ui/index.ts'], outfile: 'dist/ui.js', platform: 'browser', target: 'es2023', external: ['three', 'three/addons/*'] })

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
rmSync(here('dist/fonts'), { recursive: true, force: true })
cpSync(here('fonts'), here('dist/fonts'), { recursive: true })
