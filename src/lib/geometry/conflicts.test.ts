import { describe, expect, it } from 'vitest'
import type { Opening, Stair } from '../model/types'
import { findConflicts } from './conflicts'
import { anyOverlap } from './overlap'
import { itemParts } from './shapes'
import { floor, item, plan, wall } from './testing'

const messages = (found: ReturnType<typeof findConflicts>, id: string) =>
  (found.get(id) ?? []).map((c) => c.message)

const table = (x: number, y: number, overrides = {}) =>
  item(
    { kind: 'rect', width: 800, depth: 800 },
    { id: 'table', name: 'Table', center: { x, y }, ...overrides },
  )

describe('overlap', () => {
  const couch = item({
    kind: 'u',
    width: 3000,
    backDepth: 900,
    armWidth: 800,
    leftArm: 2000,
    rightArm: 2000,
  })

  it('lets a table sit inside the opening of a U couch', () => {
    expect(anyOverlap(itemParts(couch), itemParts(table(0, 400)))).toBe(false)
  })

  it('catches a table that reaches into an arm', () => {
    expect(anyOverlap(itemParts(couch), itemParts(table(500, 400)))).toBe(true)
  })

  it('does not count touching edges as overlap', () => {
    const a = item({ kind: 'rect', width: 1000, depth: 1000 })
    const b = item({ kind: 'rect', width: 1000, depth: 1000 }, { center: { x: 1000, y: 0 } })
    expect(anyOverlap(itemParts(a), itemParts(b))).toBe(false)
  })
})

describe('conflicts with walls and openings', () => {
  const north = wall('north', 0, 0, 6000, 0)
  const door: Opening = {
    id: 'd1',
    label: 'D01',
    wallId: 'north',
    offset: 1000,
    width: 900,
    locked: true,
    kind: 'door',
    hinge: 'start',
    opensToward: 'right',
  }
  const window: Opening = {
    id: 'w1',
    label: 'W01',
    wallId: 'north',
    offset: 4000,
    width: 900,
    locked: true,
    kind: 'window',
    sill: 1000,
    head: 2100,
  }
  const check = (subject: ReturnType<typeof table>) => {
    const ground = floor({ walls: [north], openings: [door, window], items: [subject] })
    return messages(findConflicts(plan([ground]), ground), 'table')
  }

  it('flags an item pushed into a wall', () => {
    expect(check(table(3000, 450))).toEqual(['Overlaps a wall'])
  })

  it('accepts an item against the wall face', () => {
    expect(check(table(3000, 500))).toEqual([])
  })

  it('flags an item inside a door swing but not one just outside the arc', () => {
    expect(check(table(1500, 600))).toEqual(['In the swing of D01'])
    expect(check(table(2400, 1200))).toEqual([])
  })

  it('does not treat a doorway as wall', () => {
    expect(check(table(1450, 0))).not.toContain('Overlaps a wall')
  })

  it('warns when an item is taller than a window sill in front of it', () => {
    expect(check(table(4450, 500, { top: 1800 }))).toEqual(['Covers window W01'])
    expect(check(table(4450, 500, { top: 900 }))).toEqual([])
  })

  it('skips locked items', () => {
    expect(check(table(3000, 0, { locked: true }))).toEqual([])
  })

  it('flags an item taller than the ceiling', () => {
    expect(check(table(3000, 2000, { top: 2500 }))).toEqual(['Taller than the ceiling'])
  })
})

describe('conflicts between items', () => {
  const unit = (overrides = {}) =>
    item(
      { kind: 'rect', width: 800, depth: 400 },
      { id: 'unit', name: 'Wall unit', locked: true, ...overrides },
    )

  it('lets a low item sit under a wall-mounted one', () => {
    const ground = floor({ items: [unit({ bottom: 1400, top: 2100 }), table(0, 0)] })
    expect(messages(findConflicts(plan([ground]), ground), 'table')).toEqual([])
  })

  it('flags items that share floor space and height', () => {
    const ground = floor({ items: [unit(), table(0, 0)] })
    expect(messages(findConflicts(plan([ground]), ground), 'table')).toEqual(['Overlaps Wall unit'])
  })

  it('ignores rugs', () => {
    const rug = item(
      { kind: 'rect', width: 3000, depth: 2000 },
      { id: 'rug', category: 'rug', top: 10 },
    )
    const ground = floor({ items: [rug, table(0, 0)] })
    expect(findConflicts(plan([ground]), ground).size).toBe(0)
  })
})

describe('conflicts with stairs', () => {
  const stair: Stair = {
    id: 's',
    lowerFloorId: 'ground',
    upperFloorId: 'first',
    center: { x: 1785, y: 0 },
    rotation: 0,
    run: 3570,
    width: 900,
    risers: 15,
    riserHeight: 187,
    voidBeyondFoot: 1200,
  }

  it('allows a low item under the high end of the flight only', () => {
    const lowAt = (x: number) => {
      const ground = floor({ items: [table(x, 0, { top: 900 })] })
      return messages(findConflicts(plan([ground], [stair]), ground), 'table')
    }
    expect(lowAt(3100)).toEqual([])
    expect(lowAt(500)).toEqual(['Overlaps the stairs'])
  })

  it('blocks the whole opening on the upper floor, including the part past the foot', () => {
    const first = { ...floor({ items: [table(-800, 0)] }), id: 'first' }
    expect(messages(findConflicts(plan([first], [stair]), first), 'table')).toEqual([
      'Overlaps the stairwell',
    ])
  })
})
