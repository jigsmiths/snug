import type {
  SiteFeature,
  Fitting,
  Floor,
  Item,
  Opening,
  Plan,
  Shape,
  Stair,
  Wall,
} from '../model/types'

export function item(shape: Shape, overrides: Partial<Item> = {}): Item {
  return {
    id: 'item',
    name: 'Item',
    category: 'furniture',
    shape,
    center: { x: 0, y: 0 },
    rotation: 0,
    flipped: false,
    bottom: 0,
    top: 800,
    locked: false,
    dimensions: 'measured',
    ...overrides,
  }
}

export const TEST_WALL_THICKNESS_MM = 200

export function wall(id: string, ax: number, ay: number, bx: number, by: number): Wall {
  return {
    id,
    role: 'house',
    a: { x: ax, y: ay },
    b: { x: bx, y: by },
    thickness: TEST_WALL_THICKNESS_MM,
    height: { kind: 'full' },
  }
}

export function floor(parts: {
  walls?: Wall[]
  openings?: Opening[]
  items?: Item[]
  fittings?: Fitting[]
}): Floor {
  return {
    id: 'ground',
    name: 'Ground',
    ceilingHeight: 2400,
    walls: parts.walls ?? [],
    openings: parts.openings ?? [],
    items: parts.items ?? [],
    rooms: [],
    overlays: [],
    fittings: parts.fittings ?? [],
  }
}

export function plan(floors: Floor[], stairs: Stair[] = [], site: SiteFeature[] = []): Plan {
  return { version: 1, name: 'Test', floors, stairs, site, switching: [] }
}
