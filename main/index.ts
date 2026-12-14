// guia's side in the app's main process. It imports the SDK's types only: all it reaches the app through is the host
// `activate` is handed. Nothing is registered yet.

import type { MainHost } from '@molda/sdk'

export function activate(host: MainHost): void {
  void host
}

export function deactivate(): void {}
