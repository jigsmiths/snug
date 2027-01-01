import { describe, expect, it } from 'vitest'
import { drawingArea, grow, layOut, pageSize, scaleBar } from './print'

const box = (width: number, height: number) => ({ minX: 0, minY: 0, maxX: width, maxY: height })

describe('paper', () => {
  it('turns with the orientation', () => {
    expect(pageSize('a4', 'portrait')).toEqual({ width: 210, height: 297 })
    expect(pageSize('a3', 'landscape')).toEqual({ width: 420, height: 297 })
  })

  it('keeps margins and a title block clear of the drawing', () => {
    expect(drawingArea('a4', 'landscape')).toEqual({ width: 277, height: 174 })
  })
})

describe('laying a plan out on a page', () => {
  const area = { width: 206, height: 106 }

  it('fits a wide plan to the width, to a whole scale', () => {
    const sheet = layOut(box(20000, 5000), area, { kind: 'fit' })
    expect(sheet.oneTo).toBe(100)
    expect(sheet.pages).toHaveLength(1)
  })

  it('fits a tall plan to the height', () => {
    expect(layOut(box(1000, 10000), area, { kind: 'fit' }).oneTo).toBe(100)
  })

  it('rounds an awkward fit up so nothing is cut off', () => {
    const sheet = layOut(box(20100, 5000), area, { kind: 'fit' })
    expect(sheet.oneTo).toBe(101)
    expect(sheet.pages).toHaveLength(1)
  })

  it('centres the plan in the drawing area', () => {
    const { pages } = layOut(box(10000, 5000), area, { kind: 'fixed', oneTo: 100 })
    expect(pages).toEqual([
      { row: 1, column: 1, view: { minX: -5300, minY: -2800, maxX: 15300, maxY: 7800 } },
    ])
  })
})

describe('a plan bigger than the paper at a true scale', () => {
  const area = { width: 206, height: 106 }
  const at50 = { kind: 'fixed', oneTo: 50 } as const
  const widths = (sheet: ReturnType<typeof layOut>) =>
    sheet.pages.map((p) => [p.row, p.column, p.view.minX, p.view.maxX])

  it('stays on one page while it fits', () => {
    const sheet = layOut(box(10300, 5300), area, at50)
    expect([sheet.rows, sheet.columns, sheet.pages.length]).toEqual([1, 1, 1])
  })

  it('continues onto a second page to the right', () => {
    const sheet = layOut(box(10400, 5000), area, at50)
    expect([sheet.rows, sheet.columns]).toEqual([1, 2])
    expect(widths(sheet)).toEqual([
      [1, 1, -4850, 5450],
      [1, 2, 4950, 15250],
    ])
  })

  it('repeats a 10 mm strip of paper on neighbouring pages', () => {
    const [left, right] = layOut(box(10400, 5000), area, at50).pages
    expect((left.view.maxX - right.view.minX) / 50).toBe(10)
  })

  it('runs left to right, then top to bottom', () => {
    const sheet = layOut(box(10400, 5400), area, at50)
    expect(sheet.pages.map((p) => [p.row, p.column])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ])
  })

  it('covers the whole plan with every page the same size', () => {
    const plan = { minX: -4000, minY: 1000, maxX: 26000, maxY: 14000 }
    const { pages } = layOut(plan, area, at50)
    expect(Math.min(...pages.map((p) => p.view.minX))).toBeLessThanOrEqual(plan.minX)
    expect(Math.max(...pages.map((p) => p.view.maxX))).toBeGreaterThanOrEqual(plan.maxX)
    expect(Math.min(...pages.map((p) => p.view.minY))).toBeLessThanOrEqual(plan.minY)
    expect(Math.max(...pages.map((p) => p.view.maxY))).toBeGreaterThanOrEqual(plan.maxY)
    for (const { view } of pages) {
      expect([view.maxX - view.minX, view.maxY - view.minY]).toEqual([10300, 5300])
    }
  })
})

describe('scale bar', () => {
  it('is a round length that fits the title block', () => {
    expect(scaleBar(50)).toEqual({ plan: 2000, paper: 40 })
    expect(scaleBar(100)).toEqual({ plan: 5000, paper: 50 })
    expect(scaleBar(200)).toEqual({ plan: 10000, paper: 50 })
  })
})

describe('growing a box', () => {
  it('moves every side out', () => {
    expect(grow(box(100, 50), 10)).toEqual({ minX: -10, minY: -10, maxX: 110, maxY: 60 })
  })
})
