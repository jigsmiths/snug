import { describe, expect, it } from 'vitest'
import type { Floor, RoomLabel, Stair, Wall } from '../model/types'
import { areaByFirstRoom, floorAreas, squareMetres, type Measure } from './areas'
import { floor, wall } from './testing'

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

const box = ring('box', 0, 0, 4000, 3000)
const INSIDE_BOX_MM2 = 3800 * 2800

describe('floorAreas', () => {
  it('measures a room between the inside faces of its walls', () => {
    const plan = withRooms(box, [room('Bedroom', 2000, 1500)])

    expect(measures(plan)).toEqual({ Bedroom: enclosed(INSIDE_BOX_MM2) })
  })

  it('measures rooms on either side of a shared wall separately', () => {
    const divider = wall('divider', 1000, 0, 1000, 3000)
    const plan = withRooms(
      [...box, divider],
      [room('Bath', 500, 1500), room('Bedroom', 2500, 1500)],
    )

    expect(measures(plan)).toEqual({
      Bath: enclosed(800 * 2800),
      Bedroom: enclosed(2800 * 2800),
    })
  })

  it('does not join rooms through a door', () => {
    const divider = wall('divider', 1000, 0, 1000, 3000)
    const plan: Floor = {
      ...withRooms([...box, divider], [room('Bath', 500, 1500)]),
      openings: [
        {
          id: 'door',
          label: 'D01',
          wallId: 'divider',
          offset: 1000,
          width: 800,
          kind: 'door',
          hinge: 'start',
          opensToward: 'left',
        },
      ],
    }

    expect(measures(plan)).toEqual({ Bath: enclosed(800 * 2800) })
  })

  it('measures an L-shaped room', () => {
    const walls = [
      wall('north', 0, 0, 4000, 0),
      wall('east', 4000, 0, 4000, 1500),
      wall('step south', 2000, 1500, 4000, 1500),
      wall('step east', 2000, 1500, 2000, 3000),
      wall('south', 0, 3000, 2000, 3000),
      wall('west', 0, 0, 0, 3000),
    ]
    const plan = withRooms(walls, [room('Lounge', 1000, 2000)])

    expect(measures(plan)).toEqual({ Lounge: enclosed(3800 * 1300 + 1800 * 1500) })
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
    const plan = withRooms(box, [room('Misplaced', 2000, 50)])

    expect(measures(plan)).toEqual({ Misplaced: { kind: 'inside-wall' } })
  })

  it('does not let a perimeter wall enclose a space', () => {
    const yard = ring('yard', 0, 0, 4000, 3000).map((w): Wall => ({ ...w, role: 'perimeter' }))

    expect(measures(withRooms(yard, [room('Yard', 2000, 1500)]))).toEqual({
      Yard: { kind: 'open' },
    })
  })

  it('takes the stair opening out of the upper floor only', () => {
    const stair: Stair = {
      id: 'stair',
      lowerFloorId: 'ground',
      upperFloorId: 'first',
      center: { x: 2000, y: 1500 },
      rotation: 0,
      run: 1000,
      width: 800,
      risers: 6,
      riserHeight: 180,
      voidBeyondFoot: 200,
    }
    const ground = withRooms(box, [room('Hall', 500, 500)])
    const first: Floor = { ...withRooms(box, [room('Landing', 500, 500)]), id: 'first' }

    expect(measures(ground, [stair])).toEqual({ Hall: enclosed(INSIDE_BOX_MM2) })
    expect(measures(first, [stair])).toEqual({ Landing: enclosed(INSIDE_BOX_MM2 - 1200 * 800) })
  })

  it('counts the walls, their corners and the rooms in the footprint', () => {
    expect(floorAreas(withRooms(box, []), []).footprint).toBe(4200 * 3200)
  })

  it('leaves angled walls out and says how many', () => {
    const angled = wall('angled', 0, 0, 4000, 3000)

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
    expect(squareMetres(INSIDE_BOX_MM2)).toBe('10.64 m²')
  })
})
