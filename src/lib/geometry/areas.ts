import type { Degrees, Floor, Point, RoomLabel, Stair, Wall } from '../model/types'
import { stairVoid } from './stairs'
import { boxOf, type Box } from './vec'
import { wallFrame, wallSlice } from './walls'

export type SquareMm = number

export type Measure =
  { kind: 'enclosed'; area: SquareMm } | { kind: 'open' } | { kind: 'inside-wall' }

export interface Space {
  id: string
  rooms: [RoomLabel, ...RoomLabel[]]
  measure: Measure
}

export interface FloorAreas {
  spaces: Space[]
  footprint: SquareMm
  angledWallsLeftOut: number
  angledStairsLeftOut: number
}

const MM2_PER_M2 = 1_000_000
const OUTSIDE_RING_MM = 1000
const QUARTER_TURN: Degrees = 90

export const squareMetres = (area: SquareMm): string => `${(area / MM2_PER_M2).toFixed(2)} m²`

export function areaByFirstRoom(areas: FloorAreas): Map<string, SquareMm> {
  const found = new Map<string, SquareMm>()
  for (const space of areas.spaces) {
    if (space.measure.kind === 'enclosed') found.set(space.rooms[0].id, space.measure.area)
  }
  return found
}

const dividesRooms = (wall: Wall): boolean => wall.role === 'house'

const wallIsSquareToTheAxes = (wall: Wall): boolean =>
  wall.a.x === wall.b.x || wall.a.y === wall.b.y

const stairIsSquareToTheAxes = (stair: Stair): boolean => stair.rotation % QUARTER_TURN === 0

const strictlyInside = (box: Box, p: Point): boolean =>
  p.x > box.minX && p.x < box.maxX && p.y > box.minY && p.y < box.maxY

const wallBox = (wall: Wall): Box => boxOf(wallSlice(wall, 0, wallFrame(wall).length))

const samePoint = (p: Point, q: Point): boolean => p.x === q.x && p.y === q.y

function jointsWhereWallEndsMeet(walls: Wall[]): Box[] {
  const across = walls.filter((wall) => wall.a.y === wall.b.y)
  const down = walls.filter((wall) => wall.a.x === wall.b.x)
  const joints: Box[] = []
  for (const h of across) {
    for (const v of down) {
      for (const end of [h.a, h.b]) {
        if (!samePoint(end, v.a) && !samePoint(end, v.b)) continue
        joints.push({
          minX: end.x - v.thickness / 2,
          maxX: end.x + v.thickness / 2,
          minY: end.y - h.thickness / 2,
          maxY: end.y + h.thickness / 2,
        })
      }
    }
  }
  return joints
}

function cutsWithOutsideRing(values: number[]): number[] {
  const cuts = [...new Set(values)].sort((a, b) => a - b)
  return [cuts[0] - OUTSIDE_RING_MM, ...cuts, cuts[cuts.length - 1] + OUTSIDE_RING_MM]
}

type CellKind = 'floor' | 'wall' | 'stair-opening'

type Place = { kind: 'region'; region: number } | { kind: 'inside-wall' } | { kind: 'off-grid' }

interface Region {
  area: SquareMm
  reachesOutside: boolean
}

class Grid {
  #xs: number[]
  #ys: number[]
  #columns: number
  #rows: number
  #cells: CellKind[]
  #regionOfOpenCell = new Map<number, number>()
  regions: Region[] = []

  constructor(walls: Box[], stairOpenings: Box[]) {
    const boxes = [...walls, ...stairOpenings]
    this.#xs = cutsWithOutsideRing(boxes.flatMap((b) => [b.minX, b.maxX]))
    this.#ys = cutsWithOutsideRing(boxes.flatMap((b) => [b.minY, b.maxY]))
    this.#columns = this.#xs.length - 1
    this.#rows = this.#ys.length - 1
    this.#cells = Array.from({ length: this.#columns * this.#rows }, (_, cell): CellKind => {
      const centre = this.#centre(cell)
      if (walls.some((wall) => strictlyInside(wall, centre))) return 'wall'
      if (stairOpenings.some((opening) => strictlyInside(opening, centre))) return 'stair-opening'
      return 'floor'
    })
    this.#cells.forEach((kind, cell) => {
      if (kind !== 'wall' && !this.#regionOfOpenCell.has(cell)) this.#fillFrom(cell)
    })
  }

  get footprint(): SquareMm {
    let total = 0
    this.#cells.forEach((_, cell) => {
      const region = this.#regionOfOpenCell.get(cell)
      const outside = region !== undefined && this.regions[region].reachesOutside
      if (!outside) total += this.#size(cell)
    })
    return total
  }

  place(p: Point): Place {
    const column = this.#xs.findIndex((x, i) => p.x >= x && p.x < this.#xs[i + 1])
    const row = this.#ys.findIndex((y, i) => p.y >= y && p.y < this.#ys[i + 1])
    if (column < 0 || row < 0) return { kind: 'off-grid' }
    const region = this.#regionOfOpenCell.get(row * this.#columns + column)
    return region === undefined ? { kind: 'inside-wall' } : { kind: 'region', region }
  }

  #column = (cell: number): number => cell % this.#columns
  #row = (cell: number): number => Math.floor(cell / this.#columns)

  #centre(cell: number): Point {
    const column = this.#column(cell)
    const row = this.#row(cell)
    return {
      x: (this.#xs[column] + this.#xs[column + 1]) / 2,
      y: (this.#ys[row] + this.#ys[row + 1]) / 2,
    }
  }

  #size(cell: number): SquareMm {
    const column = this.#column(cell)
    const row = this.#row(cell)
    return (this.#xs[column + 1] - this.#xs[column]) * (this.#ys[row + 1] - this.#ys[row])
  }

  #neighbours(cell: number): number[] {
    const column = this.#column(cell)
    const row = this.#row(cell)
    const found: number[] = []
    if (column > 0) found.push(cell - 1)
    if (column < this.#columns - 1) found.push(cell + 1)
    if (row > 0) found.push(cell - this.#columns)
    if (row < this.#rows - 1) found.push(cell + this.#columns)
    return found
  }

  #onEdge(cell: number): boolean {
    const column = this.#column(cell)
    const row = this.#row(cell)
    return column === 0 || row === 0 || column === this.#columns - 1 || row === this.#rows - 1
  }

  #fillFrom(start: number) {
    const region: Region = { area: 0, reachesOutside: false }
    const index = this.regions.push(region) - 1
    const waiting: number[] = []
    const reach = (cell: number) => {
      this.#regionOfOpenCell.set(cell, index)
      waiting.push(cell)
    }
    reach(start)
    for (let cell = waiting.pop(); cell !== undefined; cell = waiting.pop()) {
      if (this.#cells[cell] === 'floor') region.area += this.#size(cell)
      if (this.#onEdge(cell)) region.reachesOutside = true
      for (const next of this.#neighbours(cell)) {
        if (this.#cells[next] !== 'wall' && !this.#regionOfOpenCell.has(next)) reach(next)
      }
    }
  }
}

export function floorAreas(floor: Floor, stairs: Stair[]): FloorAreas {
  const dividers = floor.walls.filter(dividesRooms)
  const walls = dividers.filter(wallIsSquareToTheAxes)
  const stairsUp = stairs.filter((stair) => stair.upperFloorId === floor.id)
  const openings = stairsUp.filter(stairIsSquareToTheAxes)
  const leftOut = {
    angledWallsLeftOut: dividers.length - walls.length,
    angledStairsLeftOut: stairsUp.length - openings.length,
  }
  const alone = (room: RoomLabel, measure: Measure): Space => ({
    id: room.id,
    rooms: [room],
    measure,
  })
  const open = (room: RoomLabel): Space => alone(room, { kind: 'open' })
  if (walls.length === 0) return { spaces: floor.rooms.map(open), footprint: 0, ...leftOut }

  const grid = new Grid(
    [...walls.map(wallBox), ...jointsWhereWallEndsMeet(walls)],
    openings.map((stair) => boxOf(stairVoid(stair))),
  )
  const spaces: Space[] = []
  const enclosed = new Map<number, Space>()
  for (const room of floor.rooms) {
    const place = grid.place(room.at)
    if (place.kind === 'inside-wall') {
      spaces.push(alone(room, { kind: 'inside-wall' }))
      continue
    }
    if (place.kind === 'off-grid' || grid.regions[place.region].reachesOutside) {
      spaces.push(open(room))
      continue
    }
    const shared = enclosed.get(place.region)
    if (shared) {
      shared.rooms.push(room)
      continue
    }
    const space = alone(room, { kind: 'enclosed', area: grid.regions[place.region].area })
    enclosed.set(place.region, space)
    spaces.push(space)
  }
  return { spaces, footprint: grid.footprint, ...leftOut }
}
