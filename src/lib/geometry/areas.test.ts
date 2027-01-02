import { describe, expect, it } from 'vitest'
import type { Floor, RoomLabel, Stair, Wall } from '../model/types'
import { areaByFirstRoom, floorAreas, squareMetres, type Measure } from './areas'
import { floor, TEST_WALL_THICKNESS_MM as THICK, wall } from './testing'

const room = (name: string, x: number, y: number): RoomLabel => ({
  id: name,
  name,
  at: { x, y },
  note: '',
})

const ring = (name: string, x0: number, y0: number, x1: number, y1: number): Wall[] => [
  wall(`${name} north`, x0, y0, x1, y0),
  wall(`${name} east`, x1, y0, x1, y1),
  wall(`${name} south`, x0, y1, x1, y1),
  wall(`${name} west`, x0, y0, x0, y1),
]

const withRooms = (walls: Wall[], rooms: RoomLabel[]): Floor => ({ ...floor({ walls }), rooms })

const measures = (of: Floor, stairs: Stair[] = []): Record<string, Measure> =>
  Object.fromEntries(
    floorAreas(of, stairs).spaces.map((s) => [s.rooms.map((r) => r.name).join(' + '), s.measure]),
  )

const enclosed = (area: number): Measure => ({ kind: 'enclosed', area })

const BOX_WIDTH = 4000
const BOX_DEPTH = 3000
const box = ring('box', 0, 0, BOX_WIDTH, BOX_DEPTH)
const INSIDE_DEPTH = BOX_DEPTH - THICK
const INSIDE_BOX_MM2 = (BOX_WIDTH - THICK) * INSIDE_DEPTH

const DIVIDER_X = 1000
const divider = wall('divider', DIVIDER_X, 0, DIVIDER_X, BOX_DEPTH)
const WEST_OF_DIVIDER_MM2 = (DIVIDER_X - THICK) * INSIDE_DEPTH
const EAST_OF_DIVIDER_MM2 = (BOX_WIDTH - DIVIDER_X - THICK) * INSIDE_DEPTH

const stair = (rotation: number): Stair => ({
  id: 'stair',
  lowerFloorId: 'ground',
  upperFloorId: 'first',
  center: { x: 2000, y: 1500 },
  rotation,
  run: 1000,
  width: 800,
  risers: 6,
  riserHeight: 180,
  voidBeyondFoot: 200,
})
const STAIR_OPENING_MM2 = (1000 + 200) * 800

const firstFloor = (): Floor => ({ ...withRooms(box, [room('Landing', 500, 500)]), id: 'first' })

describe('floorAreas', () => {
  it('measures a room between the inside faces of its walls', () => {
    const plan = withRooms(box, [room('Bedroom', 2000, 1500)])

    expect(measures(plan)).toEqual({ Bedroom: enclosed(INSIDE_BOX_MM2) })
  })

  it('measures rooms on either side of a shared wall separately', () => {
    const plan = withRooms(
      [...box, divider],
      [room('Bath', 500, 1500), room('Bedroom', 2500, 1500)],
    )

    expect(measures(plan)).toEqual({
      Bath: enclosed(WEST_OF_DIVIDER_MM2),
      Bedroom: enclosed(EAST_OF_DIVIDER_MM2),
    })
  })

  it('lets a low wall divide rooms like a full-height one', () => {
    const low: Wall = { ...divider, height: { kind: 'low', height: 1000 } }
    const plan = withRooms([...box, low], [room('Bath', 500, 1500)])

    expect(measures(plan)).toEqual({ Bath: enclosed(WEST_OF_DIVIDER_MM2) })
  })

  it('does not join rooms through a door', () => {
    const plan: Floor = {
      ...withRooms([...box, divider], [room('Bath', 500, 1500)]),
      openings: [
        {
          id: 'door',
          label: 'D01',
          wallId: 'divider',
          offset: 1000,
          width: 800,
          locked: true,
          kind: 'door',
          hinge: 'start',
          opensToward: 'left',
        },
      ],
    }

    expect(measures(plan)).toEqual({ Bath: enclosed(WEST_OF_DIVIDER_MM2) })
  })

  it('measures an L-shaped room', () => {
    const stepX = 2000
    const stepY = 1500
    const walls = [
      wall('north', 0, 0, BOX_WIDTH, 0),
      wall('east', BOX_WIDTH, 0, BOX_WIDTH, stepY),
      wall('step south', stepX, stepY, BOX_WIDTH, stepY),
      wall('step east', stepX, stepY, stepX, BOX_DEPTH),
      wall('south', 0, BOX_DEPTH, stepX, BOX_DEPTH),
      wall('west', 0, 0, 0, BOX_DEPTH),
    ]
    const plan = withRooms(walls, [room('Lounge', 1000, 2000)])

    const acrossTheTop = (BOX_WIDTH - THICK) * (stepY - THICK)
    const downTheLeg = (stepX - THICK) * (BOX_DEPTH - stepY)
    expect(measures(plan)).toEqual({ Lounge: enclosed(acrossTheTop + downTheLeg) })
  })

  it('gives names in one space one shared area', () => {
    const plan = withRooms(box, [room('Living', 1000, 1500), room('Dining', 3000, 1500)])

    expect(measures(plan)).toEqual({ 'Living + Dining': enclosed(INSIDE_BOX_MM2) })
  })

  it('reports a space with a missing wall as open', () => {
    const threeSides = box.filter((w) => w.id !== 'box east')
    const plan = withRooms(threeSides, [room('Stoep', 2000, 1500)])

    expect(measures(plan)).toEqual({ Stoep: { kind: 'open' } })
  })

  it('reports every room as open on a floor with no walls', () => {
    expect(measures(withRooms([], [room('Yard', 0, 0)]))).toEqual({ Yard: { kind: 'open' } })
  })

  it('reports a name that sits inside a wall', () => {
    const plan = withRooms(box, [room('Misplaced', 2000, THICK / 4)])

    expect(measures(plan)).toEqual({ Misplaced: { kind: 'inside-wall' } })
  })

  it('does not let a perimeter wall enclose a space', () => {
    const yard = box.map((w): Wall => ({ ...w, role: 'perimeter' }))

    expect(measures(withRooms(yard, [room('Yard', 2000, 1500)]))).toEqual({
      Yard: { kind: 'open' },
    })
  })

  it('takes the stair opening out of the upper floor only', () => {
    const ground = withRooms(box, [room('Hall', 500, 500)])

    expect(measures(ground, [stair(0)])).toEqual({ Hall: enclosed(INSIDE_BOX_MM2) })
    expect(measures(firstFloor(), [stair(0)])).toEqual({
      Landing: enclosed(INSIDE_BOX_MM2 - STAIR_OPENING_MM2),
    })
  })

  it('leaves the opening of an angled stair in and says how many', () => {
    const areas = floorAreas(firstFloor(), [stair(30)])

    expect(areas.angledStairsLeftOut).toBe(1)
    expect(areas.spaces[0].measure).toEqual(enclosed(INSIDE_BOX_MM2))
  })

  it('counts the walls, their corners and the rooms in the footprint', () => {
    expect(floorAreas(withRooms(box, []), []).footprint).toBe(
      (BOX_WIDTH + THICK) * (BOX_DEPTH + THICK),
    )
  })

  it('leaves angled walls out and says how many', () => {
    const angled = wall('angled', 0, 0, BOX_WIDTH, BOX_DEPTH)

    const areas = floorAreas(withRooms([...box, angled], [room('Bedroom', 3000, 500)]), [])

    expect(areas.angledWallsLeftOut).toBe(1)
    expect(areas.spaces[0].measure).toEqual(enclosed(INSIDE_BOX_MM2))
  })
})

describe('areaByFirstRoom', () => {
  it('puts a shared area on the first name only and skips open spaces', () => {
    const open = ring('open', 6000, 0, 9000, 3000).filter((w) => w.id !== 'open east')
    const plan = withRooms(
      [...box, ...open],
      [room('Living', 1000, 1500), room('Dining', 3000, 1500), room('Stoep', 7500, 1500)],
    )

    expect([...areaByFirstRoom(floorAreas(plan, []))]).toEqual([['Living', INSIDE_BOX_MM2]])
  })
})

describe('squareMetres', () => {
  it('shows two decimals', () => {
    expect(squareMetres(10_640_000)).toBe('10.64 m²')
  })
})
