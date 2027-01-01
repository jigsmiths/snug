import type { Mm } from '../model/types'
import type { Box } from './vec'

export type Paper = 'a4' | 'a3'
export type Orientation = 'portrait' | 'landscape'
export type PrintScale = { kind: 'fit' } | { kind: 'fixed'; oneTo: number }

export interface PrintSettings {
  paper: Paper
  orientation: Orientation
  scale: PrintScale
  floors: 'current' | 'all'
  extent: 'house' | 'site'
  itemSizes: boolean
}

export interface Size {
  width: Mm
  height: Mm
}

export const PAGE_MARGIN_MM = 10
export const TITLE_BLOCK_MM = 16
const FIT_PADDING_MM = 3
export const PAGE_OVERLAP_MM = 10
const SCALE_BAR_MAX_MM = 60
const SCALE_BAR_LENGTHS: Mm[] = [20000, 10000, 5000, 2000, 1000, 500, 100]

const SHORT_AND_LONG: Record<Paper, [Mm, Mm]> = { a4: [210, 297], a3: [297, 420] }

export function pageSize(paper: Paper, orientation: Orientation): Size {
  const [short, long] = SHORT_AND_LONG[paper]
  return orientation === 'portrait'
    ? { width: short, height: long }
    : { width: long, height: short }
}

export function drawingArea(paper: Paper, orientation: Orientation): Size {
  const page = pageSize(paper, orientation)
  return {
    width: page.width - 2 * PAGE_MARGIN_MM,
    height: page.height - 2 * PAGE_MARGIN_MM - TITLE_BLOCK_MM,
  }
}

export interface PrintPage {
  row: number
  column: number
  view: Box
}

export interface Sheet {
  oneTo: number
  rows: number
  columns: number
  pages: PrintPage[]
}

interface Strips {
  count: number
  first: Mm
  step: Mm
  size: Mm
}

function centredOverlappingStrips(from: Mm, to: Mm, size: Mm, overlap: Mm): Strips {
  const step = size - overlap
  const count = to - from <= size ? 1 : Math.ceil((to - from - overlap) / step)
  const covered = count * step + overlap
  return { count, first: (from + to) / 2 - covered / 2, step, size }
}

const strip = (strips: Strips, index: number): [Mm, Mm] => [
  strips.first + index * strips.step,
  strips.first + index * strips.step + strips.size,
]

export function layOut(plan: Box, area: Size, scale: PrintScale): Sheet {
  const width = plan.maxX - plan.minX
  const height = plan.maxY - plan.minY
  const oneTo =
    scale.kind === 'fixed'
      ? scale.oneTo
      : Math.max(
          1,
          Math.ceil(
            Math.max(
              width / (area.width - 2 * FIT_PADDING_MM),
              height / (area.height - 2 * FIT_PADDING_MM),
            ),
          ),
        )
  const overlap = PAGE_OVERLAP_MM * oneTo
  const across = centredOverlappingStrips(plan.minX, plan.maxX, area.width * oneTo, overlap)
  const down = centredOverlappingStrips(plan.minY, plan.maxY, area.height * oneTo, overlap)
  const pages: PrintPage[] = []
  for (let row = 0; row < down.count; row++) {
    for (let column = 0; column < across.count; column++) {
      const [minX, maxX] = strip(across, column)
      const [minY, maxY] = strip(down, row)
      pages.push({ row: row + 1, column: column + 1, view: { minX, minY, maxX, maxY } })
    }
  }
  return { oneTo, rows: down.count, columns: across.count, pages }
}

export function scaleBar(oneTo: number): { plan: Mm; paper: Mm } {
  const plan =
    SCALE_BAR_LENGTHS.find((length) => length / oneTo <= SCALE_BAR_MAX_MM) ??
    SCALE_BAR_LENGTHS[SCALE_BAR_LENGTHS.length - 1]
  return { plan, paper: plan / oneTo }
}

export const grow = (box: Box, by: Mm): Box => ({
  minX: box.minX - by,
  minY: box.minY - by,
  maxX: box.maxX + by,
  maxY: box.maxY + by,
})
