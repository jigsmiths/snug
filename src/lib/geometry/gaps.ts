import type { Item, Point } from '../model/types'
import { TOUCH_TOLERANCE_MM } from './overlap'
import { itemParts } from './shapes'
import { rotateClockwise, type ConvexPolygon } from './vec'

export interface Obstacle {
  polygon: ConvexPolygon
  what: string
}

export interface Gap {
  distance: number
  from: Point
  to: Point
  what: string
}

interface AlongAcross {
  along: number
  across: number
}

const SAME_ACROSS = 1e-6
const SIDES: Point[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
]

const alongAndAcross = (polygon: ConvexPolygon, d: Point): AlongAcross[] =>
  polygon.map((p) => ({ along: p.x * d.x + p.y * d.y, across: d.x * p.y - d.y * p.x }))

function extent(polygon: AlongAcross[], across: number): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  const take = (along: number) => {
    min = Math.min(min, along)
    max = Math.max(max, along)
  }
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]
    if (across < Math.min(p.across, q.across) || across > Math.max(p.across, q.across)) return
    if (Math.abs(q.across - p.across) < SAME_ACROSS) {
      take(p.along)
      take(q.along)
    } else {
      take(p.along + ((across - p.across) / (q.across - p.across)) * (q.along - p.along))
    }
  })
  return { min, max }
}

function whereGapCanBeSmallest(
  a: AlongAcross[],
  b: AlongAcross[],
  lo: number,
  hi: number,
): number[] {
  const corners = [...a, ...b].map((p) => p.across).filter((c) => c > lo && c < hi)
  return [lo, hi, ...corners]
}

interface Reach {
  distance: number
  across: number
  start: number
}

function reach(a: AlongAcross[], b: AlongAcross[]): Reach | undefined {
  const lo = Math.max(...[a, b].map((poly) => Math.min(...poly.map((p) => p.across))))
  const hi = Math.min(...[a, b].map((poly) => Math.max(...poly.map((p) => p.across))))
  if (hi - lo <= TOUCH_TOLERANCE_MM) return undefined

  const samples = whereGapCanBeSmallest(a, b, lo, hi).map((across) => {
    const start = extent(a, across).max
    return { across, start, distance: extent(b, across).min - start }
  })
  const distance = Math.min(...samples.map((s) => s.distance))
  if (distance < -TOUCH_TOLERANCE_MM) return undefined

  const closest = samples.filter((s) => s.distance - distance < SAME_ACROSS)
  const across =
    (Math.min(...closest.map((s) => s.across)) + Math.max(...closest.map((s) => s.across))) / 2
  return { distance: Math.max(0, distance), across, start: extent(a, across).max }
}

export function clearances(item: Item, obstacles: Obstacle[]): Gap[] {
  const parts = itemParts(item)
  const gaps: Gap[] = []
  for (const side of SIDES) {
    const d = rotateClockwise(side, item.rotation)
    const mine = parts.map((part) => alongAndAcross(part, d))
    let best: (Reach & { what: string }) | undefined
    for (const obstacle of obstacles) {
      const theirs = alongAndAcross(obstacle.polygon, d)
      for (const part of mine) {
        const found = reach(part, theirs)
        if (found && (!best || found.distance < best.distance)) {
          best = { ...found, what: obstacle.what }
        }
      }
    }
    if (!best) continue
    const at = (along: number): Point => ({
      x: d.x * along - d.y * best.across,
      y: d.y * along + d.x * best.across,
    })
    gaps.push({
      distance: best.distance,
      from: at(best.start),
      to: at(best.start + best.distance),
      what: best.what,
    })
  }
  return gaps
}
