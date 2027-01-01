import { describe, expect, it } from 'vitest'
import { findConflicts } from './conflicts'
import { clearances, type Obstacle } from './gaps'
import { floor, item, plan } from './testing'
import { rectPolygon } from './vec'

const box = (what: string, x0: number, y0: number, x1: number, y1: number): Obstacle => ({
  what,
  polygon: rectPolygon(x0, y0, x1, y1),
})

const table = (overrides = {}) =>
  item({ kind: 'rect', width: 1000, depth: 600 }, { id: 'table', name: 'Table', ...overrides })

const distances = (gaps: ReturnType<typeof clearances>) =>
  Object.fromEntries(gaps.map((gap) => [gap.what, Math.round(gap.distance)]))

describe('clearances', () => {
  it('measures straight out from each side', () => {
    const gaps = clearances(table(), [
      box('east', 800, -1000, 1000, 1000),
      box('south', -1000, 700, 1000, 900),
      box('west', -1500, -1000, -1250, 1000),
      box('north', -1000, -2000, 1000, -1300),
    ])
    expect(distances(gaps)).toEqual({ east: 300, south: 400, west: 750, north: 1000 })
  })

  it('leaves out a side with nothing in front of it', () => {
    expect(clearances(table(), [box('east', 800, -100, 1000, 100)])).toHaveLength(1)
  })

  it('ignores something that is beside the item, not in front of it', () => {
    expect(clearances(table(), [box('corner', 800, 300, 1000, 900)])).toEqual([])
  })

  it('picks the nearest of several things on one side', () => {
    const gaps = clearances(table(), [
      box('far', 900, -100, 1000, 100),
      box('near', 620, -100, 700, 100),
    ])
    expect(distances(gaps)).toEqual({ near: 120 })
  })

  it('reports nothing for an obstacle the item already overlaps', () => {
    expect(clearances(table(), [box('inside', 400, -100, 900, 100)])).toEqual([])
  })

  it('reports zero for something flush against a side', () => {
    expect(distances(clearances(table(), [box('flush', 500, -100, 700, 100)]))).toEqual({
      flush: 0,
    })
  })

  it('measures along the sides of a rotated item', () => {
    const gaps = clearances(table({ rotation: 90 }), [box('east', 800, -100, 1000, 100)])
    expect(distances(gaps)).toEqual({ east: 500 })
  })

  it('finds the closest point of a slanted obstacle', () => {
    const slanted: Obstacle = {
      what: 'slanted',
      polygon: [
        { x: 700, y: -300 },
        { x: 1500, y: -300 },
        { x: 1500, y: 300 },
        { x: 1000, y: 300 },
      ],
    }
    const [gap] = clearances(table(), [slanted])
    expect(gap.distance).toBeCloseTo(200)
    expect(gap.from).toEqual({ x: 500, y: -300 })
  })

  it('draws the line through the middle of the stretch two parallel faces share', () => {
    const [gap] = clearances(table(), [box('east', 800, 100, 1000, 1000)])
    expect(gap.from.x).toBeCloseTo(500)
    expect(gap.from.y).toBeCloseTo(200)
    expect(gap.to.x).toBeCloseTo(800)
  })

  it('measures from the inside of a C shape to something between its arms', () => {
    const couch = item({
      kind: 'u',
      width: 3000,
      backDepth: 900,
      armWidth: 800,
      leftArm: 2000,
      rightArm: 2000,
    })
    const gaps = clearances(couch, [box('table', -300, 200, 500, 800)])
    expect(gaps.map((gap) => Math.round(gap.distance)).toSorted((a, b) => a - b)).toEqual([
      200, 300, 400,
    ])
  })
})

describe('tight fit warnings', () => {
  const cabinet = (x: number, overrides = {}) =>
    item(
      { kind: 'rect', width: 600, depth: 600 },
      { id: 'cabinet', name: 'Cabinet', locked: true, center: { x, y: 0 }, ...overrides },
    )
  const check = (other: ReturnType<typeof cabinet>) => {
    const ground = floor({ items: [table(), other] })
    return (findConflicts(plan([ground]), ground).get('table') ?? []).map((c) => c.message)
  }

  it('warns about a gap too small to use', () => {
    expect(check(cabinet(830))).toEqual(['Only 30 mm from Cabinet'])
  })

  it('accepts items that touch', () => {
    expect(check(cabinet(800))).toEqual([])
  })

  it('accepts a gap of 50 mm or more', () => {
    expect(check(cabinet(850))).toEqual([])
    expect(check(cabinet(860))).toEqual([])
  })

  it('ignores something at a different height', () => {
    expect(check(cabinet(830, { bottom: 1400, top: 2100 }))).toEqual([])
  })
})
