import type { Plan } from '../model/types'

export type Revision = number

export type Loaded = { kind: 'none' } | { kind: 'plan'; data: unknown; revision: Revision }

export type SaveResult = { kind: 'saved'; revision: Revision } | { kind: 'conflict' }

export interface PlanStore {
  load(): Promise<Loaded>
  revision(): Promise<Revision>
  saveIfAt(expected: Revision, plan: Plan): Promise<SaveResult>
}

const DATABASE = 'snug'
const STORE = 'plans'
const CURRENT = 'current'
const ONLY_BROWSER_REVISION: Revision = 0

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export function browserStore(): PlanStore {
  return {
    async load() {
      const db = await database()
      const data: unknown = await settled(db.transaction(STORE).objectStore(STORE).get(CURRENT))
      if (data === undefined) return { kind: 'none' }
      return { kind: 'plan', data, revision: ONLY_BROWSER_REVISION }
    },
    async revision() {
      return ONLY_BROWSER_REVISION
    },
    async saveIfAt(_expected, plan) {
      const db = await database()
      await settled(db.transaction(STORE, 'readwrite').objectStore(STORE).put(plan, CURRENT))
      return { kind: 'saved', revision: ONLY_BROWSER_REVISION }
    },
  }
}

const PLAN_URL = '/api/plan'
const REVISION_URL = '/api/plan/revision'
const NO_CONTENT = 204
const PRECONDITION_FAILED = 412

async function answer(response: Response): Promise<{ revision: Revision; plan?: unknown }> {
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  return response.json()
}

export function serverStore(): PlanStore {
  return {
    async load() {
      const response = await fetch(PLAN_URL)
      if (response.status === NO_CONTENT) return { kind: 'none' }
      const { revision, plan } = await answer(response)
      return { kind: 'plan', data: plan, revision }
    },
    async revision() {
      return (await answer(await fetch(REVISION_URL))).revision
    },
    async saveIfAt(expected, plan) {
      const response = await fetch(PLAN_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'If-Match': `"${expected}"` },
        body: JSON.stringify(plan),
      })
      if (response.status === PRECONDITION_FAILED) return { kind: 'conflict' }
      return { kind: 'saved', revision: (await answer(response)).revision }
    },
  }
}
