import { describe, expect, it } from 'vitest'
import { emptyPlan } from '../model/plan'
import type { Plan } from '../model/types'
import type { Loaded, PlanStore, SaveResult } from './storage'
import { PlanSync, type TheirChanges } from './sync'

class SharedStore implements PlanStore {
  plan: Plan | undefined
  saves = 0

  async load(): Promise<Loaded> {
    if (this.plan === undefined) return { kind: 'none' }
    return { kind: 'plan', data: structuredClone(this.plan), revision: this.saves }
  }

  async revision(): Promise<number> {
    return this.saves
  }

  async saveIfAt(expected: number, plan: Plan): Promise<SaveResult> {
    if (expected !== this.saves) return { kind: 'conflict' }
    this.plan = structuredClone(plan)
    this.saves++
    return { kind: 'saved', revision: this.saves }
  }
}

function named(name: string): Plan {
  return { ...emptyPlan(), name }
}

function nameOf(loaded: Loaded | TheirChanges): string {
  if (loaded.kind !== 'plan') throw new Error(`no plan: ${loaded.kind}`)
  return (loaded.data as Plan).name
}

describe('PlanSync', () => {
  it('saves a plan and loads it back from another browser', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)
    const theirs = new PlanSync(store)

    expect(await mine.save(named('Ours'))).toBe('saved')

    expect(nameOf(await theirs.load())).toBe('Ours')
  })

  it('does not write a plan that is already saved', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)
    const ours = named('Ours')
    await mine.save(ours)

    await mine.save(structuredClone(ours))

    expect(store.saves).toBe(1)
  })

  it('does not write back a plan it has just loaded', async () => {
    const store = new SharedStore()
    await new PlanSync(store).save(named('Ours'))
    const theirs = new PlanSync(store)
    const loaded = await theirs.load()

    await theirs.save(loaded.kind === 'plan' ? (loaded.data as Plan) : named('never'))

    expect(store.saves).toBe(1)
  })

  it('refuses to save over a change it has not seen', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)
    const theirs = new PlanSync(store)
    await mine.save(named('First'))
    await theirs.load()
    await theirs.save(named('Theirs'))

    expect(await mine.save(named('Mine'))).toBe('conflict')

    expect(store.plan?.name).toBe('Theirs')
  })

  it('keeps two quick saves from one browser in order', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)

    const results = await Promise.all([mine.save(named('One')), mine.save(named('Two'))])

    expect(results).toEqual(['saved', 'saved'])
    expect(store.plan?.name).toBe('Two')
  })

  it('overwrites their change when asked to keep mine', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)
    const theirs = new PlanSync(store)
    await mine.save(named('First'))
    await theirs.load()
    await theirs.save(named('Theirs'))

    expect(await mine.overwrite(named('Mine'))).toBe('saved')

    expect(store.plan?.name).toBe('Mine')
  })

  it('picks up their change when mine is saved', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)
    const theirs = new PlanSync(store)
    const first = named('First')
    await mine.save(first)
    await theirs.load()
    await theirs.save(named('Theirs'))

    expect(nameOf(await mine.theirChanges(() => first))).toBe('Theirs')
    expect(await mine.save(named('Mine after theirs'))).toBe('saved')
  })

  it('finds nothing new when nobody else has saved', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)
    const first = named('First')
    await mine.save(first)

    expect(await mine.theirChanges(() => first)).toEqual({ kind: 'nothing-new' })
  })

  it('leaves unsaved work alone when their change arrives', async () => {
    const store = new SharedStore()
    const mine = new PlanSync(store)
    const theirs = new PlanSync(store)
    await mine.save(named('First'))
    await theirs.load()
    await theirs.save(named('Theirs'))

    expect(await mine.theirChanges(() => named('Mine, unsaved'))).toEqual({
      kind: 'held-back-by-unsaved-work',
    })

    expect(await mine.save(named('Mine, unsaved'))).toBe('conflict')
  })
})
