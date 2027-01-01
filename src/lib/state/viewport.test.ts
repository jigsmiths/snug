import { describe, expect, it } from 'vitest'
import type { Point } from '../model/types'
import { MAX_ZOOM, Viewport, type TwoFingers } from './viewport.svelte'

function viewport(): Viewport {
  const view = new Viewport()
  view.width = 400
  view.height = 800
  view.zoom = 0.1
  view.center = { x: 5000, y: 3000 }
  return view
}

const fingers = (a: Point, b: Point): TwoFingers => [a, b]

const expectClose = (actual: Point, expected: Point) => {
  expect(actual.x).toBeCloseTo(expected.x)
  expect(actual.y).toBeCloseTo(expected.y)
}

describe('Viewport.pinch', () => {
  it('zooms in by how far the fingers spread', () => {
    const view = viewport()

    view.pinch(
      fingers({ x: 150, y: 400 }, { x: 250, y: 400 }),
      fingers({ x: 100, y: 400 }, { x: 300, y: 400 }),
    )

    expect(view.zoom).toBeCloseTo(0.2)
  })

  it('keeps the plan point between the fingers under them', () => {
    const view = viewport()
    const before = fingers({ x: 100, y: 200 }, { x: 200, y: 300 })
    const after = fingers({ x: 120, y: 260 }, { x: 320, y: 460 })
    const held = view.toPlan(150, 250)

    view.pinch(before, after)

    expectClose(view.toPlan(220, 360), held)
  })

  it('pans without zooming when the fingers move together', () => {
    const view = viewport()
    const held = view.toPlan(150, 400)

    view.pinch(
      fingers({ x: 100, y: 400 }, { x: 200, y: 400 }),
      fingers({ x: 140, y: 450 }, { x: 240, y: 450 }),
    )

    expect(view.zoom).toBeCloseTo(0.1)
    expectClose(view.toPlan(190, 450), held)
  })

  it('does not zoom past the closest zoom', () => {
    const view = viewport()

    view.pinch(
      fingers({ x: 199, y: 400 }, { x: 201, y: 400 }),
      fingers({ x: 0, y: 400 }, { x: 400, y: 400 }),
    )

    expect(view.zoom).toBe(MAX_ZOOM)
  })

  it('leaves the zoom alone when both fingers start on one spot', () => {
    const view = viewport()
    const spot = { x: 200, y: 400 }

    view.pinch(fingers(spot, spot), fingers({ x: 100, y: 400 }, { x: 300, y: 400 }))

    expect(view.zoom).toBeCloseTo(0.1)
  })
})
