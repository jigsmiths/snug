import type { Plan } from '../model/types'
import type { Loaded, PlanStore, Revision } from './storage'

export type Saving = 'saved' | 'conflict'

export type TheirChanges =
  { kind: 'nothing-new' } | { kind: 'held-back-by-unsaved-work' } | { kind: 'plan'; data: unknown }

const NEVER_SAVED: Revision = 0

export class PlanSync {
  #store: PlanStore
  #seen: Revision = NEVER_SAVED
  #stored = ''
  #queue: Promise<unknown> = Promise.resolve()

  constructor(store: PlanStore) {
    this.#store = store
  }

  load(): Promise<Loaded> {
    return this.#inTurn(async () => this.#adopt(await this.#store.load()))
  }

  save(plan: Plan): Promise<Saving> {
    return this.#inTurn(() => this.#save(plan))
  }

  overwrite(plan: Plan): Promise<Saving> {
    return this.#inTurn(async () => {
      this.#seen = await this.#store.revision()
      this.#stored = ''
      return this.#save(plan)
    })
  }

  theirChanges(current: () => Plan): Promise<TheirChanges> {
    return this.#inTurn(async () => {
      if ((await this.#store.revision()) === this.#seen) return { kind: 'nothing-new' }
      const theirs = await this.#store.load()
      if (theirs.kind === 'none') return { kind: 'nothing-new' }
      if (JSON.stringify(current()) !== this.#stored) return { kind: 'held-back-by-unsaved-work' }
      this.#adopt(theirs)
      return { kind: 'plan', data: theirs.data }
    })
  }

  async #save(plan: Plan): Promise<Saving> {
    const json = JSON.stringify(plan)
    if (json === this.#stored) return 'saved'
    const result = await this.#store.saveIfAt(this.#seen, plan)
    if (result.kind === 'conflict') return 'conflict'
    this.#seen = result.revision
    this.#stored = json
    return 'saved'
  }

  #adopt(loaded: Loaded): Loaded {
    if (loaded.kind === 'plan') {
      this.#seen = loaded.revision
      this.#stored = JSON.stringify(loaded.data)
    }
    return loaded
  }

  #inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(work)
    this.#queue = result.catch(() => {})
    return result
  }
}
