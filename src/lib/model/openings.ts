import { newId } from './plan'
import type { Opening, Plan } from './types'

export type OpeningKind = Opening['kind']

export const OPENING_NAMES: Record<OpeningKind, string> = {
  door: 'Door',
  folding: 'Folding door',
  garage: 'Garage door',
  gap: 'Open doorway',
  window: 'Window',
}

const DEFAULT_WIDTH: Record<OpeningKind, number> = {
  door: 810,
  folding: 2400,
  garage: 2440,
  gap: 900,
  window: 900,
}

export const defaultWidth = (kind: OpeningKind): number => DEFAULT_WIDTH[kind]

interface Placed {
  id: string
  label: string
  wallId: string
  offset: number
  width: number
  locked: boolean
}

function withKind(base: Placed, kind: OpeningKind): Opening {
  switch (kind) {
    case 'door':
      return { ...base, kind, hinge: 'start', opensToward: 'right' }
    case 'folding':
      return { ...base, kind, panels: 3, stackAt: 'end', opensToward: 'right' }
    case 'window':
      return { ...base, kind, sill: 1000, head: 2100 }
    case 'garage':
    case 'gap':
      return { ...base, kind }
  }
}

export function newOpening(
  kind: OpeningKind,
  wallId: string,
  offset: number,
  label: string,
): Opening {
  const placed = { id: newId(), label, wallId, offset, width: DEFAULT_WIDTH[kind], locked: true }
  return withKind(placed, kind)
}

export function convertOpening(opening: Opening, kind: OpeningKind): Opening {
  const { id, label, wallId, offset, width, locked } = opening
  return withKind({ id, label, wallId, offset, width, locked }, kind)
}

export function nextLabel(plan: Plan, prefix: string): string {
  const numbers = plan.floors
    .flatMap((floor) => floor.openings)
    .map((opening) => opening.label)
    .filter((label) => label.startsWith(prefix) && /^\d+$/.test(label.slice(prefix.length)))
    .map((label) => Number(label.slice(prefix.length)))
  return prefix + String(Math.max(0, ...numbers) + 1).padStart(2, '0')
}

export const labelPrefix = (kind: OpeningKind): string => (kind === 'window' ? 'W' : 'D')
