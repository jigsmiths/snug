import type { Item, Point } from '../model/types'
import { itemOutline } from './shapes'
import { boxesWithin, boxOf, type Box } from './vec'

const QUARTER_TURN = 90
const FULL_TURN = 360

export const groupBox = (items: Item[]): Box => boxOf(items.flatMap(itemOutline))

export function moveItems(items: Item[], by: Point) {
  for (const item of items) item.center = { x: item.center.x + by.x, y: item.center.y + by.y }
}

export function turnItemsQuarter(items: Item[]) {
  const box = groupBox(items)
  const pivot = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
  for (const item of items) {
    const fromPivot = { x: item.center.x - pivot.x, y: item.center.y - pivot.y }
    item.center = { x: pivot.x - fromPivot.y, y: pivot.y + fromPivot.x }
    item.rotation = (item.rotation + QUARTER_TURN) % FULL_TURN
  }
}

export const itemsTouching = (items: Item[], box: Box): Item[] =>
  items.filter((item) => boxesWithin(boxOf(itemOutline(item)), box, 0))
