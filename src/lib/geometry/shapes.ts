import type { Item, Point, Shape } from '../model/types'
import { add, rectPolygon, rotateClockwise, type ConvexPolygon } from './vec'

const ELLIPSE_SEGMENTS = 32

export function shapeSize(shape: Shape): { width: number; depth: number } {
  if (shape.kind === 'u') {
    return { width: shape.width, depth: Math.max(shape.leftArm, shape.rightArm) }
  }
  return { width: shape.width, depth: shape.depth }
}

function centred(shape: Shape, points: Point[]): Point[] {
  const { width, depth } = shapeSize(shape)
  return points.map((p) => ({ x: p.x - width / 2, y: p.y - depth / 2 }))
}

function ellipse(width: number, depth: number): Point[] {
  return Array.from({ length: ELLIPSE_SEGMENTS }, (_, i) => {
    const angle = (i / ELLIPSE_SEGMENTS) * 2 * Math.PI
    return { x: (width / 2) * (1 + Math.cos(angle)), y: (depth / 2) * (1 + Math.sin(angle)) }
  })
}

export function shapeOutline(shape: Shape): Point[] {
  switch (shape.kind) {
    case 'rect':
      return centred(shape, rectPolygon(0, 0, shape.width, shape.depth))
    case 'ellipse':
      return centred(shape, ellipse(shape.width, shape.depth))
    case 'l': {
      const { width: w, depth: d, backDepth: b, armWidth: a } = shape
      return centred(shape, [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: b },
        { x: a, y: b },
        { x: a, y: d },
        { x: 0, y: d },
      ])
    }
    case 'u': {
      const { width: w, backDepth: b, armWidth: t, leftArm: l, rightArm: r } = shape
      return centred(shape, [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: r },
        { x: w - t, y: r },
        { x: w - t, y: b },
        { x: t, y: b },
        { x: t, y: l },
        { x: 0, y: l },
      ])
    }
  }
}

export function shapeParts(shape: Shape): ConvexPolygon[] {
  switch (shape.kind) {
    case 'rect':
    case 'ellipse':
      return [shapeOutline(shape)]
    case 'l': {
      const { width: w, depth: d, backDepth: b, armWidth: a } = shape
      return [rectPolygon(0, 0, w, b), rectPolygon(0, b, a, d)].map((p) => centred(shape, p))
    }
    case 'u': {
      const { width: w, backDepth: b, armWidth: t, leftArm: l, rightArm: r } = shape
      return [rectPolygon(0, 0, w, b), rectPolygon(0, b, t, l), rectPolygon(w - t, b, w, r)].map(
        (p) => centred(shape, p),
      )
    }
  }
}

type Placement = Pick<Item, 'center' | 'rotation' | 'flipped'>

export function place(placement: Placement, local: Point): Point {
  const mirrored = placement.flipped ? { x: -local.x, y: local.y } : local
  return add(rotateClockwise(mirrored, placement.rotation), placement.center)
}

export function itemOutline(item: Item): Point[] {
  return shapeOutline(item.shape).map((p) => place(item, p))
}

export function itemParts(item: Item): ConvexPolygon[] {
  return shapeParts(item.shape).map((part) => part.map((p) => place(item, p)))
}
