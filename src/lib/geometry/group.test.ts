import { describe, expect, it } from 'vitest'
import { groupBox, itemsTouching, moveItems, turnItemsQuarter } from './group'
import { item } from './testing'

const table = () =>
  item({ kind: 'rect', width: 1200, depth: 800 }, { id: 'table', center: { x: 2000, y: 1000 } })
const chair = (id: string, x: number, y: number) =>
  item({ kind: 'rect', width: 400, depth: 400 }, { id, center: { x, y } })

describe('a group of items', () => {
  it('is boxed by its outermost edges', () => {
    const group = [table(), chair('east', 3000, 1000)]
    expect(groupBox(group)).toEqual({ minX: 1400, minY: 600, maxX: 3200, maxY: 1400 })
  })

  it('moves together and keeps its arrangement', () => {
    const group = [table(), chair('east', 3000, 1000)]
    moveItems(group, { x: 500, y: -200 })
    expect(group.map((i) => i.center)).toEqual([
      { x: 2500, y: 800 },
      { x: 3500, y: 800 },
    ])
  })

  it('turns a quarter clockwise about the middle of the group', () => {
    const group = [table(), chair('east', 3000, 1000)]
    turnItemsQuarter(group)
    expect(group.map((i) => [i.center, i.rotation])).toEqual([
      [{ x: 2300, y: 700 }, 90],
      [{ x: 2300, y: 1700 }, 90],
    ])
  })

  it('comes back to where it started after four turns', () => {
    const group = [table(), chair('east', 3000, 1000), chair('south', 2000, 1800)]
    for (let turn = 0; turn < 4; turn++) turnItemsQuarter(group)
    expect(group.map((i) => [i.center, i.rotation])).toEqual([
      [{ x: 2000, y: 1000 }, 0],
      [{ x: 3000, y: 1000 }, 0],
      [{ x: 2000, y: 1800 }, 0],
    ])
  })
})

describe('picking items with a box', () => {
  const items = [table(), chair('east', 3000, 1000), chair('far', 9000, 9000)]

  it('takes every item the box touches', () => {
    const box = { minX: 2500, minY: 900, maxX: 2900, maxY: 1100 }
    expect(itemsTouching(items, box).map((i) => i.id)).toEqual(['table', 'east'])
  })

  it('takes nothing from empty floor', () => {
    expect(itemsTouching(items, { minX: 5000, minY: 5000, maxX: 6000, maxY: 6000 })).toEqual([])
  })
})
