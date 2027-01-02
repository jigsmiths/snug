import { dropDeadLinks } from './switching'
import type { Floor, Plan, SiteFeature, SiteKind, Wall } from './types'

export const SITE_KIND_NAMES: Record<SiteKind, string> = {
  boundary: 'Erf boundary',
  'building-line': 'Building line',
  paving: 'Paving',
  pergola: 'Pergola',
  post: 'Post',
  service: 'Service point',
}

export const newId = (): string => crypto.randomUUID().slice(0, 8)

export function emptyFloor(name: string): Floor {
  return {
    id: newId(),
    name,
    ceilingHeight: 2400,
    walls: [],
    openings: [],
    items: [],
    rooms: [],
    overlays: [],
    fittings: [],
  }
}

export function emptyPlan(): Plan {
  return {
    version: 1,
    name: 'Untitled plan',
    floors: [emptyFloor('Ground floor')],
    stairs: [],
    site: [],
    switching: [],
  }
}

const FLOOR_LISTS = ['walls', 'openings', 'items', 'rooms', 'overlays'] as const

export function parsePlan(data: unknown): Plan {
  const plan = data as Partial<Plan>
  if (typeof plan !== 'object' || plan === null) throw new Error('Not a plan file')
  if (plan.version !== 1) throw new Error(`Unsupported plan version: ${String(plan.version)}`)
  if (typeof plan.name !== 'string') throw new Error('The plan has no name')
  if (!Array.isArray(plan.floors) || plan.floors.length === 0) {
    throw new Error('The plan has no floors')
  }
  if (!Array.isArray(plan.stairs)) throw new Error('The plan has no stairs list')
  for (const floor of plan.floors) {
    for (const list of FLOOR_LISTS) {
      if (!Array.isArray(floor[list])) throw new Error(`Floor "${floor.name}" has no ${list} list`)
    }
  }
  fillInWhatOlderFilesLack(plan as Plan)
  return plan as Plan
}

function fillInWhatOlderFilesLack(plan: Plan) {
  for (const floor of plan.floors) {
    floor.fittings ??= []
    for (const wall of floor.walls) wall.role ??= 'house'
    for (const fitting of floor.fittings) fitting.locked ??= true
    for (const opening of floor.openings) opening.locked ??= true
  }
  plan.site = withoutRetiredKinds(plan.site ?? [])
  plan.switching ??= []
  dropDeadLinks(plan)
}

const withoutRetiredKinds = (site: SiteFeature[]): SiteFeature[] =>
  site.filter((feature) => feature.kind in SITE_KIND_NAMES)

const onPerimeter = (floor: Floor) => new Set(floor.walls.filter(isPerimeter).map((w) => w.id))
const isPerimeter = (wall: Wall) => wall.role === 'perimeter'

export const hasSite = (plan: Plan): boolean =>
  plan.site.length > 0 || plan.floors.some((floor) => floor.walls.some(isPerimeter))

export function copySite(into: Plan, from: Plan) {
  into.site = from.site
  for (const floor of into.floors) {
    const old = onPerimeter(floor)
    floor.walls = floor.walls.filter((w) => !old.has(w.id))
    floor.openings = floor.openings.filter((o) => !old.has(o.wallId))
    floor.fittings = floor.fittings.filter(
      (f) => f.mount.kind !== 'wall' || !old.has(f.mount.wallId),
    )
    const source = from.floors.find((f) => f.id === floor.id)
    if (!source) continue
    const incoming = onPerimeter(source)
    floor.walls.push(...source.walls.filter(isPerimeter))
    floor.openings.push(...source.openings.filter((o) => incoming.has(o.wallId)))
  }
  dropDeadLinks(into)
}
