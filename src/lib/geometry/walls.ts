import type { Opening, Point, Side, Wall } from '../model/types'
import { add, dot, length, scale, sub, unit } from './vec'

export interface WallFrame {
  origin: Point
  along: Point
  right: Point
  length: number
}

export function wallFrame(wall: Wall): WallFrame {
  const along = unit(sub(wall.b, wall.a))
  return {
    origin: wall.a,
    along,
    right: { x: -along.y, y: along.x },
    length: length(sub(wall.b, wall.a)),
  }
}

export const sideSign = (side: Side): number => (side === 'right' ? 1 : -1)

export function wallPoint(frame: WallFrame, along: number, across: number): Point {
  return add(frame.origin, add(scale(frame.along, along), scale(frame.right, across)))
}

export function wallSlice(wall: Wall, from: number, to: number, beyond = 0): Point[] {
  const frame = wallFrame(wall)
  const half = wall.thickness / 2 + beyond
  return [
    wallPoint(frame, from, -half),
    wallPoint(frame, to, -half),
    wallPoint(frame, to, half),
    wallPoint(frame, from, half),
  ]
}

const passesThrough = (opening: Opening): boolean => opening.kind !== 'window'

export function solidSpans(wall: Wall, openings: Opening[]): [number, number][] {
  const total = wallFrame(wall).length
  const gaps = openings
    .filter((o) => o.wallId === wall.id && passesThrough(o))
    .sort((p, q) => p.offset - q.offset)
  const spans: [number, number][] = []
  let cursor = 0
  for (const gap of gaps) {
    if (gap.offset > cursor) spans.push([cursor, gap.offset])
    cursor = Math.max(cursor, gap.offset + gap.width)
  }
  if (cursor < total) spans.push([cursor, total])
  return spans
}

export function wallCoordinates(wall: Wall, point: Point): { along: number; across: number } {
  const frame = wallFrame(wall)
  const offset = sub(point, frame.origin)
  return { along: dot(offset, frame.along), across: dot(offset, frame.right) }
}

export function nearestWall(point: Point, walls: Wall[], reach: number): Wall | undefined {
  let best: { wall: Wall; distance: number } | undefined
  for (const wall of walls) {
    const { along, across } = wallCoordinates(wall, point)
    const distance = Math.abs(across)
    if (along < 0 || along > wallFrame(wall).length || distance > wall.thickness / 2 + reach) {
      continue
    }
    if (!best || distance < best.distance) best = { wall, distance }
  }
  return best?.wall
}

export function openingOffset(wall: Wall, width: number, centre: number, grid: number): number {
  const room = wallFrame(wall).length - width
  const offset = Math.round((centre - width / 2) / grid) * grid
  return Math.max(0, Math.min(room, offset))
}

export interface SnapLines {
  xs: number[]
  ys: number[]
}

export function axisAlignedSnapLines(walls: Wall[]): SnapLines {
  const lines: SnapLines = { xs: [], ys: [] }
  for (const wall of walls) {
    const half = wall.thickness / 2
    if (wall.a.x === wall.b.x) {
      lines.xs.push(wall.a.x - half, wall.a.x, wall.a.x + half)
      lines.ys.push(wall.a.y, wall.b.y)
    } else if (wall.a.y === wall.b.y) {
      lines.ys.push(wall.a.y - half, wall.a.y, wall.a.y + half)
      lines.xs.push(wall.a.x, wall.b.x)
    }
  }
  return lines
}

function snapValue(value: number, lines: number[], threshold: number, grid: number): number {
  let best = Math.round(value / grid) * grid
  let distance = threshold
  for (const line of lines) {
    if (Math.abs(line - value) <= distance) {
      best = line
      distance = Math.abs(line - value)
    }
  }
  return best
}

export function snapPoint(point: Point, lines: SnapLines, threshold: number, grid: number): Point {
  return {
    x: snapValue(point.x, lines.xs, threshold, grid),
    y: snapValue(point.y, lines.ys, threshold, grid),
  }
}

export function squareTo(start: Point, end: Point): Point {
  return Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
    ? { x: end.x, y: start.y }
    : { x: start.x, y: end.y }
}

export function openingSlice(wall: Wall, opening: Opening, beyond = 0): Point[] {
  return wallSlice(wall, opening.offset, opening.offset + opening.width, beyond)
}
