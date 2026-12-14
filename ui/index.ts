// guia's side in the app's window, in plain DOM: the booklet's page (Bancada) and its list. It imports the SDK's types only.

import type { UiHost } from '@molda/sdk/ui'
import { listView } from './listView'
import { stepsView } from './page'

export function activate(host: UiHost): void {
  host.views.register('booklet', 'steps', stepsView(host))
  host.views.register('booklet', 'list', listView(host))
}
