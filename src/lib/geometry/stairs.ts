import type { Point, Stair } from '../model/types'
import { place } from './shapes'
import { rectPolygon } from './vec'

const STRUCTURE_BELOW_TREAD_MM = 250

export interface Tread {
  polygon: Point[]
  clearBelow: number
}

const placement = (stair: Stair) => ({
  center: stair.center,
  rotation: stair.rotation,
  flipped: false,
})

const placed = (stair: Stair, local: Point[]): Point[] =>
  local.map((p) => place(placement(stair), p))

export const stairGoings = (stair: Stair): number => stair.risers - 1

export function stairFootprint(stair: Stair): Point[] {
  return placed(
    stair,
    rectPolygon(-stair.run / 2, -stair.width / 2, stair.run / 2, stair.width / 2),
  )
}

export function stairTreads(stair: Stair): Tread[] {
  const goings = stairGoings(stair)
  const going = stair.run / goings
  return Array.from({ length: goings }, (_, i) => {
    const from = -stair.run / 2 + i * going
    return {
      polygon: placed(stair, rectPolygon(from, -stair.width / 2, from + going, stair.width / 2)),
      clearBelow: Math.max(0, (i + 1) * stair.riserHeight - STRUCTURE_BELOW_TREAD_MM),
    }
  })
}

export function stairVoid(stair: Stair): Point[] {
  return placed(
    stair,
    rectPolygon(
      -stair.run / 2 - stair.voidBeyondFoot,
      -stair.width / 2,
      stair.run / 2,
      stair.width / 2,
    ),
  )
}

export function stairArrow(stair: Stair): [Point, Point] {
  const [foot, top] = placed(stair, [
    { x: -stair.run / 2, y: 0 },
    { x: stair.run / 2, y: 0 },
  ])
  return [foot, top]
}
