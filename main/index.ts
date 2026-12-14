// guia's side in the app's main process. It imports the SDK's types only: all it reaches the app through is the host
// `activate` is handed.

import type { MainHost } from '@molda/sdk'
import { registerBooklet } from './kind'
import { registerPage } from './page'

export function activate(host: MainHost): void {
  registerBooklet(host)
  registerPage(host)
}

export function deactivate(): void {}
