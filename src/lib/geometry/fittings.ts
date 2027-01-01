import type { Fitting, Floor, Mount, Point, Wall } from '../model/types'
import type { ConvexPolygon } from './vec'
import { sideSign, wallFrame, wallPoint } from './walls'

type WallMount = Extract<Mount, { kind: 'wall' }>

/** Half the width of wall a plug or a hand needs around a fitting. */
const ACCESS_HALF_WIDTH_MM = 60
/** Furniture this close in front of a fitting leaves no room for a plug. */
const ACCESS_DEPTH_MM = 50

const wallOf = (floor: Floor, mount: WallMount): Wall | undefined =>
  floor.walls.find((w) => w.id === mount.wallId)

/** A point on the wall face the fitting is on, pushed `out` mm into the room. */
function onFace(wall: Wall, mount: WallMount, along: number, out: number): Point {
  const across = sideSign(mount.side) * (wall.thickness / 2 + out)
  return wallPoint(wallFrame(wall), along, across)
}

/** Where a fitting is on the plan. A wall fitting whose wall is gone has no place. */
export function fittingPoint(floor: Floor, fitting: Fitting, out = 0): Point | undefined {
  const mount = fitting.mount
  if (mount.kind === 'ceiling') return mount.at
  const wall = wallOf(floor, mount)
  return wall && onFace(wall, mount, mount.offset, out)
}

export interface AccessZone {
  polygon: ConvexPolygon
  height: number
}

/** The space in front of a wall fitting that furniture must leave free to reach it. */
export function accessZone(floor: Floor, fitting: Fitting): AccessZone | undefined {
  const mount = fitting.mount
  if (mount.kind !== 'wall') return undefined
  const wall = wallOf(floor, mount)
  if (!wall) return undefined
  const from = mount.offset - ACCESS_HALF_WIDTH_MM
  const to = mount.offset + ACCESS_HALF_WIDTH_MM
  return {
    height: mount.height,
    polygon: [
      onFace(wall, mount, from, 0),
      onFace(wall, mount, to, 0),
      onFace(wall, mount, to, ACCESS_DEPTH_MM),
      onFace(wall, mount, from, ACCESS_DEPTH_MM),
    ],
  }
}
