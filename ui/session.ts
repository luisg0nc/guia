// What the steps view and the list view share: one booklet item's page as the main side answers it, kept up to date as
// builds land, and the person's presses on it (a tick, a change of the source, a rebuild). A view draws from it and is
// told by `changed` when anything it shows has changed.

import type { BuildState } from '@molda/sdk'
import type { UiHost } from '@molda/sdk/ui'
import type { Edit } from '../shared/edits'
import type { PageData, Ticks } from '../shared/types'
import { wordsOf } from './dom'

export interface Session {
  /** The newest good build's page, null until it is read. */
  readonly data: PageData | null
  /** Why the page could not be read, when it could not. */
  readonly failed: string
  /** What to say under the page: the words of a refused change, or why the booklet cannot be changed. */
  readonly said: string
  /** The items the booklet reads that were built since it was. */
  readonly behind: string[]
  /** A build of the item is on its way or runs: the steps the page shows are not the file as it will be. */
  readonly busy: boolean
  /** The source can be changed from here. */
  readonly canEdit: boolean
  tick(line: string, on: boolean): void
  /** Asks for a change of the source. Call it in the press that means it, before any wait: the host honours a write there alone. */
  edit(edit: Edit): void
  rebuild(): void
  stop(): void
}

export function openSession(host: UiHost, item: string, changed: () => void): Session {
  let data: PageData | null = null
  let failed = ''
  let said = ''
  let state: BuildState | null = null
  let stopped = false
  let reading = 0
  let readsDone = 0
  /** The build number a read was last made for because it was newer, so that a build the page cannot read is not asked for for ever. */
  let askedFor: number | null = null

  const tell = (): void => {
    if (!stopped) changed()
  }

  const call = <T>(op: string, body: unknown): Promise<T> => {
    try {
      return host.call<T>(op, body)
    } catch (e) {
      return Promise.reject(e)
    }
  }

  function read(): void {
    const mine = ++reading
    call<PageData>('booklet', { item }).then(
      (page) => {
        if (stopped || mine !== reading) return
        data = page
        failed = ''
        readsDone = mine
        tell()
        catchUp()
      },
      (e: unknown) => {
        if (stopped || mine !== reading) return
        failed = wordsOf(e)
        readsDone = mine
        tell()
      }
    )
  }

  /** A good build newer than the page's: read the page again, once for each number. */
  function catchUp(): void {
    const latest = state?.status === 'ok' ? state.number : null
    if (latest === null || latest === askedFor || latest <= (data?.build ?? -1)) return
    if (readsDone !== reading) return
    askedFor = latest
    read()
  }

  read()
  const off = host.builds.on(item, (next) => {
    if (stopped) return
    state = next
    tell()
    catchUp()
  })

  return {
    get data() {
      return data
    },
    get failed() {
      return failed
    },
    get said() {
      if (said) return said
      return data !== null && 'problem' in data.source ? data.source.problem : ''
    },
    get behind() {
      return state?.behind ?? []
    },
    get busy() {
      return state?.status === 'pending' || state?.status === 'building'
    },
    get canEdit() {
      return data !== null && 'sha256' in data.source
    },
    tick(line, on) {
      call<Ticks>('tick', { item, line, on }).then(
        (ticks) => {
          if (stopped) return
          if (data) data = { ...data, ticks }
          said = ''
          tell()
        },
        (e: unknown) => {
          said = wordsOf(e)
          tell()
          if (!stopped) read()
        }
      )
    },
    edit(edit) {
      if (!data || !('sha256' in data.source)) return
      call('edit', { item, was: data.source.sha256, edit }).then(
        () => {
          said = ''
          if (!stopped) read()
        },
        (e: unknown) => {
          said = wordsOf(e)
          tell()
          if (!stopped) read()
        }
      )
    },
    rebuild() {
      call('rebuild', { item }).catch((e: unknown) => {
        said = wordsOf(e)
        tell()
      })
    },
    stop() {
      stopped = true
      off()
    }
  }
}
