import { describe, expect, it } from 'vitest'
import type { Opening } from '../model/types'
import { snapToBoxes } from './snap'
import { doorSwing } from './swing'
import { wall } from './testing'
import { boxOf } from './vec'
import { solidSpans, wallSlice } from './walls'

const south = wall('south', 0, 0, 0, 5000)

function opening(offset: number, width: number, kind: 'gap' | 'window'): Opening {
  const placed = { id: `o${offset}`, label: '', wallId: 'south', offset, width, locked: true }
  return kind === 'gap' ? { ...placed, kind } : { ...placed, kind, sill: 1000, head: 2100 }
}

describe('walls', () => {
  it('ends square at both points and is centred on the line', () => {
    expect(boxOf(wallSlice(south, 0, 5000))).toEqual({ minX: -100, maxX: 100, minY: 0, maxY: 5000 })
  })

  it('stands on both sides of a doorway but runs on under a window', () => {
    const spans = solidSpans(south, [opening(1000, 900, 'gap'), opening(3000, 600, 'window')])
    expect(spans).toEqual([
      [0, 1000],
      [1900, 5000],
    ])
  })

  it('leaves no sliver when an opening starts at the end of the wall', () => {
    expect(solidSpans(south, [opening(0, 900, 'gap')])).toEqual([[900, 5000]])
  })
})

describe('door swing', () => {
  const door: Extract<Opening, { kind: 'door' }> = {
    id: 'd',
    label: 'D',
    wallId: 'south',
    offset: 1000,
    width: 900,
    locked: true,
    kind: 'door',
    hinge: 'end',
    opensToward: 'right',
  }

  it('hinges on the chosen jamb, at the face the door opens towards', () => {
    const swing = doorSwing(south, door)
    expect(swing.hinge.x).toBeCloseTo(-100)
    expect(swing.hinge.y).toBeCloseTo(1900)
    expect(swing.closedTip.y).toBeCloseTo(1000)
    expect(swing.openTip.x).toBeCloseTo(-1000)
    expect(swing.openTip.y).toBeCloseTo(1900)
  })

  it('sweeps a quarter circle that ends at the open leaf', () => {
    const { sector, openTip } = doorSwing(south, door)
    const last = sector[sector.length - 1]
    expect(last.x).toBeCloseTo(openTip.x)
    expect(last.y).toBeCloseTo(openTip.y)
  })
})

describe('snapping', () => {
  const moving = { minX: 1040, maxX: 2040, minY: 500, maxY: 1500 }

  it('pulls the nearest edge onto a neighbouring edge', () => {
    const snap = snapToBoxes(moving, [{ minX: 0, maxX: 1000, minY: 0, maxY: 3000 }], 50)
    expect(snap).toEqual({ dx: -40, dy: 0, snappedX: true, snappedY: false })
  })

  it('ignores things that are far away', () => {
    const snap = snapToBoxes(moving, [{ minX: 1030, maxX: 2030, minY: 9000, maxY: 9500 }], 50)
    expect(snap.snappedX).toBe(false)
  })
})
