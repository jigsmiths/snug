import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyPlan } from '../model/plan'
import type { Plan } from '../model/types'
import {
  Autosave,
  FIRST_RETRY_MS,
  LONGEST_RETRY_MS,
  SAVE_DELAY_MS,
  type SaveStatus,
} from './autosave'
import type { Saving } from './sync'

type Answer = Saving | 'unreachable'

class Server {
  answers: Answer[] = []
  received: string[] = []
  takesMs = 0

  save = async (plan: Plan): Promise<Saving> => {
    const answer = this.answers.shift() ?? 'saved'
    if (this.takesMs > 0) await new Promise((done) => setTimeout(done, this.takesMs))
    if (answer === 'unreachable') throw new Error('offline')
    this.received.push(plan.name)
    return answer
  }
}

function named(name: string): Plan {
  return { ...emptyPlan(), name }
}

function setUp(...answers: Answer[]) {
  const server = new Server()
  server.answers = answers
  const statuses: SaveStatus[] = []
  const autosave = new Autosave(server, (status) => statuses.push(status))
  return { server, statuses, autosave }
}

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('Autosave', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('saves a change once the delay has passed', async () => {
    const { server, statuses, autosave } = setUp()

    autosave.changed(named('Ours'))
    expect(statuses).toEqual(['saving'])
    await wait(SAVE_DELAY_MS - 1)
    expect(server.received).toEqual([])
    await wait(1)

    expect(server.received).toEqual(['Ours'])
    expect(statuses).toEqual(['saving', 'saved'])
  })

  it('saves only the last of several quick changes', async () => {
    const { server, autosave } = setUp()

    autosave.changed(named('One'))
    await wait(SAVE_DELAY_MS / 2)
    autosave.changed(named('Two'))
    await wait(SAVE_DELAY_MS)

    expect(server.received).toEqual(['Two'])
  })

  it('retries a failed save until it works', async () => {
    const { server, statuses, autosave } = setUp('unreachable', 'unreachable')

    autosave.changed(named('Ours'))
    await wait(SAVE_DELAY_MS)
    expect(statuses.at(-1)).toBe('retrying')
    await wait(FIRST_RETRY_MS)
    expect(statuses.at(-1)).toBe('retrying')
    await wait(FIRST_RETRY_MS * 2)

    expect(server.received).toEqual(['Ours'])
    expect(statuses.at(-1)).toBe('saved')
  })

  it('waits longer after each failure, up to a limit', async () => {
    const failures = 10
    const { server, autosave } = setUp(...Array<Answer>(failures).fill('unreachable'))
    const attempts = vi.spyOn(server, 'save')

    autosave.changed(named('Ours'))
    await wait(SAVE_DELAY_MS + FIRST_RETRY_MS + FIRST_RETRY_MS * 2)
    expect(attempts).toHaveBeenCalledTimes(3)
    await wait(LONGEST_RETRY_MS * failures)
    const settled = attempts.mock.calls.length
    await wait(LONGEST_RETRY_MS * 2)

    expect(server.received).toEqual(['Ours'])
    expect(attempts).toHaveBeenCalledTimes(settled)
  })

  it('never waits longer than the limit between retries', async () => {
    const { server, autosave } = setUp(...Array<Answer>(50).fill('unreachable'))
    const attempts = vi.spyOn(server, 'save')
    autosave.changed(named('Ours'))
    await wait(LONGEST_RETRY_MS * 20)
    const before = attempts.mock.calls.length

    await wait(LONGEST_RETRY_MS)

    expect(attempts.mock.calls.length).toBe(before + 1)
  })

  it('sends the newest plan when a change arrives while retrying', async () => {
    const { server, statuses, autosave } = setUp('unreachable')

    autosave.changed(named('Old'))
    await wait(SAVE_DELAY_MS)
    autosave.changed(named('New'))
    await wait(SAVE_DELAY_MS)

    expect(server.received).toEqual(['New'])
    expect(statuses.at(-1)).toBe('saved')
  })

  it('stops saving on a conflict until it is resolved', async () => {
    const { server, statuses, autosave } = setUp('conflict')

    autosave.changed(named('Mine'))
    await wait(SAVE_DELAY_MS)
    expect(statuses.at(-1)).toBe('conflict')
    autosave.changed(named('Mine, edited'))
    await wait(LONGEST_RETRY_MS)
    expect(server.received).toEqual(['Mine'])
    expect(statuses.at(-1)).toBe('conflict')

    autosave.conflictResolved(named('Mine, edited'))
    await wait(SAVE_DELAY_MS)

    expect(server.received).toEqual(['Mine', 'Mine, edited'])
    expect(statuses.at(-1)).toBe('saved')
  })

  it('stays on saving while a newer change waits behind a slow save', async () => {
    const { server, statuses, autosave } = setUp()
    server.takesMs = SAVE_DELAY_MS * 3

    autosave.changed(named('One'))
    await wait(SAVE_DELAY_MS)
    autosave.changed(named('Two'))
    await wait(server.takesMs)

    expect(server.received).toEqual(['One'])
    expect(statuses).toEqual(['saving'])

    await wait(SAVE_DELAY_MS)

    expect(server.received).toEqual(['One', 'Two'])
    expect(statuses).toEqual(['saving', 'saved'])
  })
})
