import type { Floor, Point, RoomLabel, Stair, Wall } from '../model/types'
import { stairVoid } from './stairs'
import { boxOf, pointInPolygon, type Box } from './vec'
import { wallFrame, wallSlice } from './walls'

export type SquareMm = number

export type Measure =
  { kind: 'enclosed'; area: SquareMm } | { kind: 'open' } | { kind: 'inside-wall' }

export interface Space {
  id: string
  rooms: RoomLabel[]
  measure: Measure
}

export interface FloorAreas {
  spaces: Space[]
  footprint: SquareMm
  angledWallsLeftOut: number
}

const MM2_PER_M2 = 1_000_000
const OUTSIDE_RING_MM = 1000

export const squareMetres = (area: SquareMm): string => `${(area / MM2_PER_M2).toFixed(2)} m²`

export function areaByFirstRoom(areas: FloorAreas): Map<string, SquareMm> {
  const found = new Map<string, SquareMm>()
  for (const space of areas.spaces) {
    if (space.measure.kind === 'enclosed') found.set(space.rooms[0].id, space.measure.area)
  }
  return found
}

const isSquareToTheAxes = (wall: Wall): boolean => wall.a.x === wall.b.x || wall.a.y === wall.b.y

const holds = (box: Box, p: Point): boolean =>
  p.x > box.minX && p.x < box.maxX && p.y > box.minY && p.y < box.maxY

const wallBox = (wall: Wall): Box => boxOf(wallSlice(wall, 0, wallFrame(wall).length))

const samePoint = (p: Point, q: Point): boolean => p.x === q.x && p.y === q.y

function cornerSquares(walls: Wall[]): Box[] {
  const across = walls.filter((wall) => wall.a.y === wall.b.y)
  const down = walls.filter((wall) => wall.a.x === wall.b.x)
  const squares: Box[] = []
  for (const h of across) {
    for (const v of down) {
      for (const corner of [h.a, h.b]) {
        if (!samePoint(corner, v.a) && !samePoint(corner, v.b)) continue
        squares.push({
          minX: corner.x - v.thickness / 2,
          maxX: corner.x + v.thickness / 2,
          minY: corner.y - h.thickness / 2,
          maxY: corner.y + h.thickness / 2,
        })
      }
    }
  }
  return squares
}

function cutsWithOutsideRing(values: number[]): number[] {
  const cuts = [...new Set(values)].sort((a, b) => a - b)
  return [cuts[0] - OUTSIDE_RING_MM, ...cuts, cuts[cuts.length - 1] + OUTSIDE_RING_MM]
}

const FLOOR = 0
const WALL = 1
const STAIR_OPENING = 2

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
  #cells: Uint8Array
  #regionOf: Int32Array
  #filled = new Set<number>()
  regions: Region[] = []

  constructor(walls: Box[], stairOpenings: Point[][]) {
    const boxes = [...walls, ...stairOpenings.map(boxOf)]
    this.#xs = cutsWithOutsideRing(boxes.flatMap((b) => [b.minX, b.maxX]))
    this.#ys = cutsWithOutsideRing(boxes.flatMap((b) => [b.minY, b.maxY]))
    this.#columns = this.#xs.length - 1
    this.#rows = this.#ys.length - 1
    this.#cells = new Uint8Array(this.#columns * this.#rows)
    this.#regionOf = new Int32Array(this.#cells.length)
    for (let cell = 0; cell < this.#cells.length; cell++) {
      const centre = this.#centre(cell)
      if (walls.some((wall) => holds(wall, centre))) this.#cells[cell] = WALL
      else if (stairOpenings.some((opening) => pointInPolygon(centre, opening))) {
        this.#cells[cell] = STAIR_OPENING
      }
    }
    for (let cell = 0; cell < this.#cells.length; cell++) {
      if (this.#cells[cell] !== WALL && !this.#filled.has(cell)) this.#fillFrom(cell)
    }
  }

  get footprint(): SquareMm {
    let total = 0
    for (let cell = 0; cell < this.#cells.length; cell++) {
      const outside =
        this.#cells[cell] !== WALL && this.regions[this.#regionOf[cell]].reachesOutside
      if (!outside) total += this.#size(cell)
    }
    return total
  }

  place(p: Point): Place {
    const column = this.#xs.findIndex((x, i) => p.x >= x && p.x < this.#xs[i + 1])
    const row = this.#ys.findIndex((y, i) => p.y >= y && p.y < this.#ys[i + 1])
    if (column < 0 || row < 0) return { kind: 'off-grid' }
    const cell = row * this.#columns + column
    return this.#cells[cell] === WALL
      ? { kind: 'inside-wall' }
      : { kind: 'region', region: this.#regionOf[cell] }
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
      this.#filled.add(cell)
      this.#regionOf[cell] = index
      waiting.push(cell)
    }
    reach(start)
    for (let cell = waiting.pop(); cell !== undefined; cell = waiting.pop()) {
      if (this.#cells[cell] === FLOOR) region.area += this.#size(cell)
      if (this.#onEdge(cell)) region.reachesOutside = true
      for (const next of this.#neighbours(cell)) {
        if (this.#cells[next] !== WALL && !this.#filled.has(next)) reach(next)
      }
    }
  }
}

export function floorAreas(floor: Floor, stairs: Stair[]): FloorAreas {
  const houseWalls = floor.walls.filter((wall) => wall.role === 'house')
  const square = houseWalls.filter(isSquareToTheAxes)
  const angledWallsLeftOut = houseWalls.length - square.length
  const alone = (room: RoomLabel, measure: Measure): Space => ({
    id: room.id,
    rooms: [room],
    measure,
  })
  const open = (room: RoomLabel): Space => alone(room, { kind: 'open' })
  if (square.length === 0) {
    return { spaces: floor.rooms.map(open), footprint: 0, angledWallsLeftOut }
  }

  const grid = new Grid(
    [...square.map(wallBox), ...cornerSquares(square)],
    stairs.filter((stair) => stair.upperFloorId === floor.id).map(stairVoid),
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
  return { spaces, footprint: grid.footprint, angledWallsLeftOut }
}
