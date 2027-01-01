import type { Point } from '../model/types'
import { dot, sub, unit, type ConvexPolygon } from './vec'

export const TOUCH_TOLERANCE_MM = 1

function project(polygon: Point[], axis: Point): [number, number] {
  let min = Infinity
  let max = -Infinity
  for (const p of polygon) {
    const d = dot(p, axis)
    min = Math.min(min, d)
    max = Math.max(max, d)
  }
  return [min, max]
}

function separatedOnAnEdgeAxis(a: Point[], b: Point[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const edge = unit(sub(a[(i + 1) % a.length], a[i]))
    const axis = { x: -edge.y, y: edge.x }
    const [minA, maxA] = project(a, axis)
    const [minB, maxB] = project(b, axis)
    if (Math.min(maxA, maxB) - Math.max(minA, minB) <= TOUCH_TOLERANCE_MM) return true
  }
  return false
}

export function convexOverlap(a: ConvexPolygon, b: ConvexPolygon): boolean {
  return !separatedOnAnEdgeAxis(a, b) && !separatedOnAnEdgeAxis(b, a)
}

export function anyOverlap(a: ConvexPolygon[], b: ConvexPolygon[]): boolean {
  return a.some((pa) => b.some((pb) => convexOverlap(pa, pb)))
}
