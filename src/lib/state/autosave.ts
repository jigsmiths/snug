import type { Plan } from '../model/types'
import type { Saving } from './sync'

export const SAVE_DELAY_MS = 400
export const FIRST_RETRY_MS = 2_000
export const LONGEST_RETRY_MS = 30_000

export type SaveStatus = 'saved' | 'saving' | 'retrying' | 'conflict'

interface Saver {
  save(plan: Plan): Promise<Saving>
}

export class Autosave {
  #saver: Saver
  #report: (status: SaveStatus) => void
  #status: SaveStatus = 'saved'
  #newest: Plan | undefined
  #timer: ReturnType<typeof setTimeout> | undefined
  #retryDelay = FIRST_RETRY_MS

  constructor(saver: Saver, report: (status: SaveStatus) => void) {
    this.#saver = saver
    this.#report = report
  }

  changed(plan: Plan) {
    this.#newest = plan
    if (this.#status !== 'conflict') this.#saveSoon(plan)
  }

  conflictResolved(current: Plan) {
    this.#newest = current
    this.#saveSoon(current)
  }

  stop() {
    clearTimeout(this.#timer)
  }

  #saveSoon(plan: Plan) {
    this.#saveAfter(SAVE_DELAY_MS, plan)
    this.#retryDelay = FIRST_RETRY_MS
    this.#show('saving')
  }

  #saveAfter(delay: number, plan: Plan) {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => this.#save(plan), delay)
  }

  async #save(plan: Plan) {
    const outcome = await this.#saver.save(plan).catch((): 'failed' => 'failed')
    const overtaken = this.#newest !== plan
    if (outcome === 'conflict') {
      clearTimeout(this.#timer)
      this.#show('conflict')
    } else if (overtaken || this.#status === 'conflict') {
      return
    } else if (outcome === 'saved') {
      this.#show('saved')
    } else {
      this.#saveAfter(this.#retryDelay, plan)
      this.#retryDelay = Math.min(this.#retryDelay * 2, LONGEST_RETRY_MS)
      this.#show('retrying')
    }
  }

  #show(status: SaveStatus) {
    if (status === this.#status) return
    this.#status = status
    this.#report(status)
  }
}
