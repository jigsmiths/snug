import { boxesWithin, type Box } from './vec'

const NEIGHBOUR_REACH_MM = 600

export interface Snap {
  dx: number
  dy: number
  snappedX: boolean
  snappedY: boolean
}

function nearest(edges: number[], lines: number[], threshold: number): number | undefined {
  let best: number | undefined
  for (const edge of edges) {
    for (const line of lines) {
      const delta = line - edge
      if (
        Math.abs(delta) <= threshold &&
        (best === undefined || Math.abs(delta) < Math.abs(best))
      ) {
        best = delta
      }
    }
  }
  return best
}

export function snapToBoxes(moving: Box, targets: Box[], threshold: number): Snap {
  const near = targets.filter((t) => boxesWithin(moving, t, NEIGHBOUR_REACH_MM))
  const dx = nearest(
    [moving.minX, moving.maxX],
    near.flatMap((t) => [t.minX, t.maxX]),
    threshold,
  )
  const dy = nearest(
    [moving.minY, moving.maxY],
    near.flatMap((t) => [t.minY, t.maxY]),
    threshold,
  )
  return { dx: dx ?? 0, dy: dy ?? 0, snappedX: dx !== undefined, snappedY: dy !== undefined }
}
