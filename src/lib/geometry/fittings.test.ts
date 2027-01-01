import { describe, expect, it } from 'vitest'
import { ceilingFitting, wallFitting } from '../model/fittings'
import { parsePlan } from '../model/plan'
import type { Fitting } from '../model/types'
import { findConflicts } from './conflicts'
import { accessZone, fittingPoint } from './fittings'
import { floor, item, plan, TEST_WALL_THICKNESS_MM, wall } from './testing'
import { boxOf } from './vec'

const FACE = TEST_WALL_THICKNESS_MM / 2
const north = wall('north', 0, 0, 6000, 0)
const socket = wallFitting('socket', 'north', 2000, 'right')

describe('where a fitting is', () => {
  it('sits on the face of its wall, on the side it was given', () => {
    const ground = floor({ walls: [north] })
    expect(fittingPoint(ground, socket)).toEqual({ x: 2000, y: FACE })
    const outside = wallFitting('socket', 'north', 2000, 'left')
    expect(fittingPoint(ground, outside)).toEqual({ x: 2000, y: -FACE })
  })

  it('can be pushed out from the face for drawing', () => {
    expect(fittingPoint(floor({ walls: [north] }), socket, 150)).toEqual({ x: 2000, y: FACE + 150 })
  })

  it('has no place when its wall is gone', () => {
    expect(fittingPoint(floor({}), socket)).toBeUndefined()
  })

  it('is wherever a ceiling light was put', () => {
    const light = ceilingFitting('light', { x: 3000, y: 2500 })
    expect(fittingPoint(floor({}), light)).toEqual({ x: 3000, y: 2500 })
    expect(accessZone(floor({}), light)).toBeUndefined()
  })

  it('needs a strip of clear space in front of it', () => {
    const zone = accessZone(floor({ walls: [north] }), socket)!
    expect(boxOf(zone.polygon)).toEqual({ minX: 1940, maxX: 2060, minY: FACE, maxY: FACE + 50 })
    expect(zone.height).toBe(300)
  })
})

describe('furniture in front of a fitting', () => {
  const couch = (y: number, overrides = {}) =>
    item(
      { kind: 'rect', width: 2000, depth: 900 },
      { id: 'couch', name: 'Couch', center: { x: 2000, y }, top: 850, ...overrides },
    )
  const check = (subject: ReturnType<typeof couch>, fitting: Fitting = socket) => {
    const ground = floor({ walls: [north], items: [subject], fittings: [fitting] })
    return (findConflicts(plan([ground]), ground).get('couch') ?? []).map((c) => c.message)
  }
  const againstWall = FACE + 450

  it('warns when a couch stands against a socket', () => {
    expect(check(couch(againstWall))).toEqual(['Covers a socket'])
  })

  it('accepts a couch pulled far enough off the wall', () => {
    expect(check(couch(againstWall + 100))).toEqual([])
  })

  it('accepts a couch below a light switch', () => {
    const lightSwitch = wallFitting('switch', 'north', 2000, 'right')
    expect(check(couch(againstWall), lightSwitch)).toEqual([])
  })

  it('accepts a couch beside the socket', () => {
    const beside = wallFitting('socket', 'north', 3200, 'right')
    expect(check(couch(againstWall), beside)).toEqual([])
  })

  it('ignores a socket on the other face of the wall', () => {
    const outside = wallFitting('socket', 'north', 2000, 'left')
    expect(check(couch(againstWall), outside)).toEqual([])
  })

  it('accepts a wall unit above the socket', () => {
    expect(check(couch(againstWall, { bottom: 1400, top: 2100 }))).toEqual([])
  })
})

describe('older plan files', () => {
  it('gain an empty fittings list when opened', () => {
    const { fittings: _dropped, ...old } = floor({})
    const opened = parsePlan({ version: 1, name: 'Old', floors: [old], stairs: [] })
    expect(opened.floors[0].fittings).toEqual([])
  })
})
