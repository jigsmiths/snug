import { describe, expect, it } from 'vitest'
import type { Shape } from '../model/types'
import { itemOutline, shapeOutline, shapeParts, shapeSize } from './shapes'
import { item } from './testing'
import { boxOf, polygonArea } from './vec'

const couchL: Shape = { kind: 'l', width: 2800, depth: 1600, backDepth: 900, armWidth: 900 }
const couchU: Shape = {
  kind: 'u',
  width: 3000,
  backDepth: 900,
  armWidth: 800,
  leftArm: 2000,
  rightArm: 1500,
}

describe('shape outlines', () => {
  it('centres every shape on its bounding box', () => {
    for (const shape of [couchL, couchU, { kind: 'ellipse', width: 1200, depth: 800 } as Shape]) {
      const box = boxOf(shapeOutline(shape))
      const { width, depth } = shapeSize(shape)
      expect(box.minX).toBeCloseTo(-width / 2)
      expect(box.maxX).toBeCloseTo(width / 2)
      expect(box.minY).toBeCloseTo(-depth / 2)
      expect(box.maxY).toBeCloseTo(depth / 2)
    }
  })

  it('gives a U the depth of its longer arm', () => {
    expect(shapeSize(couchU)).toEqual({ width: 3000, depth: 2000 })
  })

  it('splits L and U shapes into parts with the same total area as the outline', () => {
    for (const shape of [couchL, couchU]) {
      const partsArea = shapeParts(shape).reduce((sum, part) => sum + polygonArea(part), 0)
      expect(partsArea).toBeCloseTo(polygonArea(shapeOutline(shape)))
    }
    expect(polygonArea(shapeOutline(couchL))).toBe(2800 * 900 + 900 * 700)
  })
})

describe('placing an item', () => {
  it('swaps width and depth at 90 degrees', () => {
    const box = boxOf(
      itemOutline(
        item(
          { kind: 'rect', width: 2000, depth: 900 },
          { rotation: 90, center: { x: 5000, y: 3000 } },
        ),
      ),
    )
    expect(box.minX).toBeCloseTo(4550)
    expect(box.maxX).toBeCloseTo(5450)
    expect(box.minY).toBeCloseTo(2000)
    expect(box.maxY).toBeCloseTo(4000)
  })

  it('moves the arm of an L to the other side when flipped', () => {
    const armTip = (flipped: boolean) =>
      itemOutline(item(couchL, { flipped }))
        .filter((p) => p.y > 500)
        .map((p) => p.x)
    expect(Math.max(...armTip(false))).toBeCloseTo(-500)
    expect(Math.min(...armTip(true))).toBeCloseTo(500)
  })
})
