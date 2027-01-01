import { describe, expect, it } from 'vitest'
import { emptyPlan } from '../model/plan'
import { convertOpening, newOpening, nextLabel } from '../model/openings'
import { wall } from './testing'
import {
  wallCoordinates,
  nearestWall,
  openingOffset,
  snapPoint,
  squareTo,
  axisAlignedSnapLines,
} from './walls'

const north = wall('north', 0, 0, 6000, 0)
const west = wall('west', 0, 0, 0, 4000)

describe('finding a wall under the pointer', () => {
  it('measures along the wall and to its right', () => {
    expect(wallCoordinates(north, { x: 1500, y: 80 })).toEqual({ along: 1500, across: 80 })
    expect(wallCoordinates(west, { x: 80, y: 1500 })).toEqual({ along: 1500, across: -80 })
  })

  it('picks the wall the point is on', () => {
    expect(nearestWall({ x: 3000, y: 50 }, [north, west], 100)?.id).toBe('north')
    expect(nearestWall({ x: -50, y: 3000 }, [north, west], 100)?.id).toBe('west')
  })

  it('reaches a little past the face but no further', () => {
    expect(nearestWall({ x: 3000, y: 190 }, [north], 100)?.id).toBe('north')
    expect(nearestWall({ x: 3000, y: 210 }, [north], 100)).toBeUndefined()
  })

  it('ignores a point past the end of the wall', () => {
    expect(nearestWall({ x: 6100, y: 0 }, [north], 100)).toBeUndefined()
  })

  it('prefers the closer centreline at a corner', () => {
    expect(nearestWall({ x: 90, y: 20 }, [north, west], 100)?.id).toBe('north')
  })
})

describe('placing an opening', () => {
  it('centres it on the click and rounds to the grid', () => {
    expect(openingOffset(north, 900, 3004, 10)).toBe(2550)
  })

  it('keeps it inside the wall at both ends', () => {
    expect(openingOffset(north, 900, 100, 10)).toBe(0)
    expect(openingOffset(north, 900, 5900, 10)).toBe(5100)
  })

  it('numbers a new door after the highest one on any floor', () => {
    const plan = emptyPlan()
    expect(nextLabel(plan, 'D')).toBe('D01')
    plan.floors[0].openings.push(newOpening('door', 'north', 0, 'D07'))
    plan.floors[0].openings.push(newOpening('window', 'north', 2000, 'W12'))
    expect(nextLabel(plan, 'D')).toBe('D08')
    expect(nextLabel(plan, 'W')).toBe('W13')
  })

  it('keeps place and width when a door becomes a window', () => {
    const door = { ...newOpening('door', 'north', 1200, 'D01'), width: 760 }
    const window = convertOpening(door, 'window')
    expect(window).toMatchObject({ id: door.id, kind: 'window', offset: 1200, width: 760 })
    expect(window).not.toHaveProperty('hinge')
  })
})

describe('drawing a wall', () => {
  const lines = axisAlignedSnapLines([north, west])

  it('snaps to a nearby wall face', () => {
    expect(snapPoint({ x: 2003, y: 112 }, lines, 30, 10)).toEqual({ x: 2000, y: 100 })
  })

  it('snaps to the end of a wall', () => {
    expect(snapPoint({ x: 5985, y: 1504 }, lines, 30, 10)).toEqual({ x: 6000, y: 1500 })
  })

  it('falls back to the grid away from any wall', () => {
    expect(snapPoint({ x: 2003, y: 1996 }, lines, 30, 10)).toEqual({ x: 2000, y: 2000 })
  })

  it('keeps the wall horizontal or vertical', () => {
    expect(squareTo({ x: 0, y: 0 }, { x: 3000, y: 400 })).toEqual({ x: 3000, y: 0 })
    expect(squareTo({ x: 0, y: 0 }, { x: 400, y: 3000 })).toEqual({ x: 0, y: 3000 })
  })
})
