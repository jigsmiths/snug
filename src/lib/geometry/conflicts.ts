import type { Floor, Item, Plan, Point } from '../model/types'
import { FITTING_NAMES } from '../model/fittings'
import { accessZone } from './fittings'
import { clearances, type Obstacle } from './gaps'
import { anyOverlap, TOUCH_TOLERANCE_MM } from './overlap'
import { itemParts } from './shapes'
import { outsideBoundary, siteSolids } from './site'
import { stairTreads, stairVoid } from './stairs'
import { doorSwing, foldingZone } from './swing'
import { openingSlice, solidSpans, wallSlice } from './walls'

const DOOR_HEIGHT_MM = 2100
const WINDOW_REACH_MM = 300
export const TIGHT_FIT_MM = 50

export interface Solid {
  polygon: Point[]
  bottom: number
  top: number
  what: string
}

export interface Conflict {
  severity: 'blocked' | 'warning'
  message: string
}

const heightsOverlap = (a: { bottom: number; top: number }, b: { bottom: number; top: number }) =>
  a.bottom < b.top && b.bottom < a.top

export function structureSolids(plan: Plan, floor: Floor): Solid[] {
  const solids: Solid[] = []
  for (const wall of floor.walls) {
    const top = wall.height.kind === 'low' ? wall.height.height : floor.ceilingHeight
    const what = wall.role === 'perimeter' ? 'a boundary wall' : 'a wall'
    for (const [from, to] of solidSpans(wall, floor.openings)) {
      solids.push({ polygon: wallSlice(wall, from, to), bottom: 0, top, what })
    }
  }
  for (const stair of plan.stairs) {
    if (stair.lowerFloorId === floor.id) {
      for (const tread of stairTreads(stair)) {
        solids.push({
          polygon: tread.polygon,
          bottom: tread.clearBelow,
          top: floor.ceilingHeight,
          what: 'the stairs',
        })
      }
    }
    if (stair.upperFloorId === floor.id) {
      solids.push({
        polygon: stairVoid(stair),
        bottom: 0,
        top: floor.ceilingHeight,
        what: 'the stairwell',
      })
    }
  }
  for (const solid of siteSolids(plan, floor)) {
    solids.push({ ...solid, bottom: 0, top: floor.ceilingHeight })
  }
  return solids
}

function swingZones(floor: Floor): Solid[] {
  const zones: Solid[] = []
  for (const opening of floor.openings) {
    const wall = floor.walls.find((w) => w.id === opening.wallId)
    if (!wall) continue
    const what = `the swing of ${opening.label}`
    if (opening.kind === 'door') {
      zones.push({ polygon: doorSwing(wall, opening).sector, bottom: 0, top: DOOR_HEIGHT_MM, what })
    } else if (opening.kind === 'folding') {
      zones.push({ polygon: foldingZone(wall, opening), bottom: 0, top: DOOR_HEIGHT_MM, what })
    }
  }
  return zones
}

function windowZones(floor: Floor): Solid[] {
  const zones: Solid[] = []
  for (const opening of floor.openings) {
    const wall = floor.walls.find((w) => w.id === opening.wallId)
    if (!wall || opening.kind !== 'window') continue
    zones.push({
      polygon: openingSlice(wall, opening, WINDOW_REACH_MM),
      bottom: opening.sill,
      top: opening.head,
      what: `window ${opening.label}`,
    })
  }
  return zones
}

const takesUpSpace = (item: Item): boolean => item.category !== 'rug'

export function obstaclesFor(plan: Plan, floor: Floor, item: Item): Obstacle[] {
  const others = floor.items
    .filter((other) => other.id !== item.id && takesUpSpace(other))
    .flatMap((other) =>
      heightsOverlap(item, other)
        ? itemParts(other).map((polygon) => ({ polygon, what: other.name }))
        : [],
    )
  return [...structureSolids(plan, floor).filter((solid) => heightsOverlap(item, solid)), ...others]
}

export function findConflicts(plan: Plan, floor: Floor): Map<string, Conflict[]> {
  const structure = structureSolids(plan, floor)
  const swings = swingZones(floor)
  const windows = windowZones(floor)
  const solidItems = floor.items.filter(takesUpSpace)
  const parts = new Map(solidItems.map((item) => [item.id, itemParts(item)]))
  const result = new Map<string, Conflict[]>()

  for (const item of solidItems) {
    if (item.locked) continue
    const mine = parts.get(item.id)!
    const found = new Map<string, Conflict>()
    const hits = (solid: Solid) => heightsOverlap(item, solid) && anyOverlap(mine, [solid.polygon])

    for (const solid of structure) {
      if (hits(solid))
        found.set(solid.what, { severity: 'blocked', message: `Overlaps ${solid.what}` })
    }
    for (const other of solidItems) {
      if (other.id === item.id || !heightsOverlap(item, other)) continue
      if (anyOverlap(mine, parts.get(other.id)!)) {
        found.set(other.id, { severity: 'blocked', message: `Overlaps ${other.name}` })
      }
    }
    for (const zone of swings) {
      if (hits(zone)) found.set(zone.what, { severity: 'blocked', message: `In ${zone.what}` })
    }
    for (const zone of windows) {
      if (hits(zone)) found.set(zone.what, { severity: 'warning', message: `Covers ${zone.what}` })
    }
    for (const fitting of floor.fittings) {
      const zone = accessZone(floor, fitting)
      if (!zone || zone.height <= item.bottom || zone.height >= item.top) continue
      if (anyOverlap(mine, [zone.polygon])) {
        const name = FITTING_NAMES[fitting.kind].toLowerCase()
        found.set(fitting.id, { severity: 'warning', message: `Covers a ${name}` })
      }
    }
    for (const gap of clearances(item, obstaclesFor(plan, floor, item))) {
      if (gap.distance > TOUCH_TOLERANCE_MM && gap.distance < TIGHT_FIT_MM) {
        found.set(`near ${gap.what}`, {
          severity: 'warning',
          message: `Only ${Math.round(gap.distance)} mm from ${gap.what}`,
        })
      }
    }
    if (outsideBoundary(plan, mine.flat())) {
      found.set('boundary', { severity: 'blocked', message: 'Outside the erf boundary' })
    }
    if (item.top > floor.ceilingHeight) {
      found.set('ceiling', { severity: 'blocked', message: 'Taller than the ceiling' })
    }
    if (found.size > 0) result.set(item.id, [...found.values()])
  }
  return result
}
