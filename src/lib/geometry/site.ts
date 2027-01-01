import type { Floor, Plan, Point, SiteFeature, SiteKind, Wall } from '../model/types'
import { TOUCH_TOLERANCE_MM } from './overlap'
import {
  add,
  boxOf,
  dot,
  length,
  pointInPolygon,
  scale,
  sub,
  type Box,
  type ConvexPolygon,
} from './vec'
import { wallSlice } from './walls'

const SOLID_KINDS: Partial<Record<SiteKind, string>> = {
  post: 'a pergola post',
}

export function siteOn(plan: Plan, floor: Floor): SiteFeature[] {
  return plan.site.filter(
    (feature) => feature.floors.kind === 'all' || feature.floors.floorId === floor.id,
  )
}

export const featurePoints = (feature: SiteFeature): Point[] =>
  feature.geometry.kind === 'polygon' ? feature.geometry.points : [feature.geometry.at]

export interface SiteSolid {
  polygon: ConvexPolygon
  what: string
}

export function siteSolids(plan: Plan, floor: Floor): SiteSolid[] {
  return siteOn(plan, floor).flatMap((feature) => {
    const what = SOLID_KINDS[feature.kind]
    return what && feature.geometry.kind === 'polygon'
      ? [{ polygon: feature.geometry.points, what }]
      : []
  })
}

function distanceToEdge(p: Point, a: Point, b: Point): number {
  const edge = sub(b, a)
  const along = Math.max(0, Math.min(1, dot(sub(p, a), edge) / dot(edge, edge)))
  return length(sub(p, add(a, scale(edge, along))))
}

function within(p: Point, polygon: Point[]): boolean {
  if (pointInPolygon(p, polygon)) return true
  return polygon.some(
    (a, i) => distanceToEdge(p, a, polygon[(i + 1) % polygon.length]) <= TOUCH_TOLERANCE_MM,
  )
}

export function outsideBoundary(plan: Plan, outline: Point[]): boolean {
  const boundaries = plan.site.filter((feature) => feature.kind === 'boundary')
  if (boundaries.length === 0) return false
  return outline.some((corner) => !boundaries.some((b) => within(corner, featurePoints(b))))
}

export const EMPTY_PLAN_BOX: Box = { minX: 0, minY: 0, maxX: 8000, maxY: 6000 }

const wallCorners = (walls: Wall[]): Point[] =>
  walls.flatMap((wall) => wallSlice(wall, 0, length(sub(wall.b, wall.a))))

const boxAround = (corners: Point[]): Box | undefined =>
  corners.length > 0 ? boxOf(corners) : undefined

export function houseBox(plan: Plan): Box | undefined {
  return boxAround(
    plan.floors.flatMap((floor) => wallCorners(floor.walls.filter((w) => w.role === 'house'))),
  )
}

export function siteBox(plan: Plan): Box | undefined {
  return boxAround([
    ...plan.floors.flatMap((floor) => wallCorners(floor.walls)),
    ...plan.site.flatMap(featurePoints),
  ])
}

export function edgeLengths(feature: SiteFeature): number[] {
  const points = featurePoints(feature)
  if (points.length < 2) return []
  return points.map((from, i) => length(sub(points[(i + 1) % points.length], from)))
}
