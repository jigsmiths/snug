import { newId } from './plan'
import type { Category, Item, Point, Shape } from './types'

export interface Preset {
  name: string
  category: Category
  shape: Shape
  bottom: number
  top: number
}

const furniture = (name: string, shape: Shape, top: number): Preset => ({
  name,
  category: 'furniture',
  shape,
  bottom: 0,
  top,
})

export const PRESETS: Preset[] = [
  furniture('Box', { kind: 'rect', width: 1000, depth: 600 }, 800),
  furniture('Couch, 3 seater', { kind: 'rect', width: 2200, depth: 950 }, 850),
  furniture(
    'Couch, L shape',
    { kind: 'l', width: 2800, depth: 1700, backDepth: 950, armWidth: 950 },
    850,
  ),
  furniture(
    'Couch, C shape',
    { kind: 'u', width: 3200, backDepth: 950, armWidth: 950, leftArm: 2200, rightArm: 2200 },
    850,
  ),
  furniture('Armchair', { kind: 'rect', width: 850, depth: 850 }, 850),
  furniture('Coffee table', { kind: 'rect', width: 1200, depth: 600 }, 450),
  furniture('Dining table, 6 seater', { kind: 'rect', width: 1800, depth: 900 }, 750),
  furniture('Round table', { kind: 'ellipse', width: 1200, depth: 1200 }, 750),
  furniture('Chair', { kind: 'rect', width: 450, depth: 450 }, 900),
  furniture('Bed, queen', { kind: 'rect', width: 1520, depth: 2000 }, 600),
  furniture('Bed, king', { kind: 'rect', width: 1830, depth: 2000 }, 600),
  furniture('Bed, single', { kind: 'rect', width: 920, depth: 1900 }, 600),
  furniture('Bedside table', { kind: 'rect', width: 450, depth: 400 }, 550),
  furniture('Desk', { kind: 'rect', width: 1400, depth: 700 }, 750),
  furniture('Wardrobe', { kind: 'rect', width: 1200, depth: 600 }, 2100),
  furniture('Bookshelf', { kind: 'rect', width: 900, depth: 300 }, 1800),
  furniture('TV unit', { kind: 'rect', width: 1600, depth: 400 }, 500),
  furniture('Car', { kind: 'rect', width: 4500, depth: 1800 }, 1600),
  {
    name: 'Fridge',
    category: 'appliance',
    shape: { kind: 'rect', width: 900, depth: 700 },
    bottom: 0,
    top: 1800,
  },
  {
    name: 'Wall unit',
    category: 'builtin',
    shape: { kind: 'rect', width: 600, depth: 350 },
    bottom: 1400,
    top: 2100,
  },
  {
    name: 'Rug',
    category: 'rug',
    shape: { kind: 'rect', width: 2400, depth: 1600 },
    bottom: 0,
    top: 10,
  },
]

export function itemFromPreset(preset: Preset, center: Point): Item {
  return {
    id: newId(),
    name: preset.name,
    category: preset.category,
    shape: { ...preset.shape },
    center,
    rotation: 0,
    flipped: false,
    bottom: preset.bottom,
    top: preset.top,
    locked: false,
    dimensions: 'measured',
  }
}

export function convertShape(shape: Shape, kind: Shape['kind']): Shape {
  const width = shape.width
  const depth = shape.kind === 'u' ? Math.max(shape.leftArm, shape.rightArm) : shape.depth
  const limb = Math.round(Math.min(width, depth) / 3)
  switch (kind) {
    case 'rect':
    case 'ellipse':
      return { kind, width, depth }
    case 'l':
      return { kind, width, depth, backDepth: limb, armWidth: limb }
    case 'u':
      return { kind, width, backDepth: limb, armWidth: limb, leftArm: depth, rightArm: depth }
  }
}
