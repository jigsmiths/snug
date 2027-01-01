import type { Opening, Point, Wall } from '../model/types'
import { add, cross, rotateClockwise, sub } from './vec'
import { sideSign, wallFrame, wallPoint } from './walls'

const ARC_SEGMENTS = 8

export interface DoorSwing {
  hinge: Point
  closedTip: Point
  openTip: Point
  sector: Point[]
  svgSweepFlag: 0 | 1
}

type Door = Extract<Opening, { kind: 'door' }>
type Folding = Extract<Opening, { kind: 'folding' }>

export function doorSwing(wall: Wall, door: Door): DoorSwing {
  const frame = wallFrame(wall)
  const face = (sideSign(door.opensToward) * wall.thickness) / 2
  const hingeAt = door.hinge === 'start' ? door.offset : door.offset + door.width
  const latchAt = door.hinge === 'start' ? door.offset + door.width : door.offset
  const hinge = wallPoint(frame, hingeAt, face)
  const closedTip = wallPoint(frame, latchAt, face)
  const openTip = wallPoint(frame, hingeAt, face + sideSign(door.opensToward) * door.width)

  const closed = sub(closedTip, hinge)
  const clockwise = cross(closed, sub(openTip, hinge)) > 0
  const sector = [hinge]
  for (let i = 0; i <= ARC_SEGMENTS; i++) {
    const degrees = (clockwise ? 90 : -90) * (i / ARC_SEGMENTS)
    sector.push(add(hinge, rotateClockwise(closed, degrees)))
  }
  return { hinge, closedTip, openTip, sector, svgSweepFlag: clockwise ? 1 : 0 }
}

export function foldingZone(wall: Wall, door: Folding): Point[] {
  const frame = wallFrame(wall)
  const sign = sideSign(door.opensToward)
  const near = (sign * wall.thickness) / 2
  const far = near + (sign * door.width) / door.panels
  return [
    wallPoint(frame, door.offset, near),
    wallPoint(frame, door.offset + door.width, near),
    wallPoint(frame, door.offset + door.width, far),
    wallPoint(frame, door.offset, far),
  ]
}

export function foldingZigzag(wall: Wall, door: Folding): Point[] {
  const frame = wallFrame(wall)
  const sign = sideSign(door.opensToward)
  const near = (sign * wall.thickness) / 2
  const panel = door.width / door.panels
  const reach = near + sign * panel * 0.8
  const step = panel * 0.3
  const from = door.stackAt === 'start' ? door.offset : door.offset + door.width
  const direction = door.stackAt === 'start' ? 1 : -1
  const points: Point[] = []
  for (let i = 0; i <= door.panels; i++) {
    points.push(wallPoint(frame, from + direction * step * i, i % 2 === 0 ? near : reach))
  }
  return points
}
