import { SvelteSet } from 'svelte/reactivity'
import type { Box } from '../geometry/vec'
import type { Category, Point } from '../model/types'

const MIN_ZOOM = 0.005
export const MAX_ZOOM = 2
const FIT_MARGIN_PX = 48

export type PxPerMm = number

export type TwoFingers = [Point, Point]

const spread = ([a, b]: TwoFingers): number => Math.hypot(b.x - a.x, b.y - a.y)
const between = ([a, b]: TwoFingers): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export class Viewport {
  zoom = $state<PxPerMm>(0.05)
  center = $state<Point>({ x: 0, y: 0 })
  width = $state(0)
  height = $state(0)

  get viewBox(): string {
    const w = this.width / this.zoom
    const h = this.height / this.zoom
    return `${this.center.x - w / 2} ${this.center.y - h / 2} ${w} ${h}`
  }

  toPlan(px: number, py: number): Point {
    return {
      x: this.center.x + (px - this.width / 2) / this.zoom,
      y: this.center.y + (py - this.height / 2) / this.zoom,
    }
  }

  panBy(dxPx: number, dyPx: number) {
    this.center = {
      x: this.center.x + dxPx / this.zoom,
      y: this.center.y + dyPx / this.zoom,
    }
  }

  zoomAt(px: number, py: number, factor: number) {
    this.#zoomKeeping(this.toPlan(px, py), { x: px, y: py }, factor)
  }

  pinch(before: TwoFingers, after: TwoFingers) {
    const apart = spread(before)
    const factor = apart === 0 ? 1 : spread(after) / apart
    const held = between(before)
    this.#zoomKeeping(this.toPlan(held.x, held.y), between(after), factor)
  }

  #zoomKeeping(planPoint: Point, under: Point, factor: number) {
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor))
    this.center = {
      x: planPoint.x - (under.x - this.width / 2) / zoom,
      y: planPoint.y - (under.y - this.height / 2) / zoom,
    }
    this.zoom = zoom
  }

  zoomBy(factor: number) {
    this.zoomAt(this.width / 2, this.height / 2, factor)
  }

  fit(box: Box) {
    const w = Math.max(1, box.maxX - box.minX)
    const h = Math.max(1, box.maxY - box.minY)
    const zoom = Math.min(
      (this.width - 2 * FIT_MARGIN_PX) / w,
      (this.height - 2 * FIT_MARGIN_PX) / h,
    )
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
    this.center = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
  }
}

export class Display {
  hidden = new SvelteSet<Category>()
  spacesLeftOutOfTotal = new SvelteSet<string>()
  otherFloor = $state(false)
  overlay = $state(false)
  roomLabels = $state(true)
  fittings = $state(true)
  site = $state(true)

  toggle(category: Category) {
    if (this.hidden.has(category)) this.hidden.delete(category)
    else this.hidden.add(category)
  }
}
