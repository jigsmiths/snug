export type Mm = number
export type Degrees = number

export interface Point {
  x: Mm
  y: Mm
}

export interface Plan {
  version: 1
  name: string
  floors: Floor[]
  stairs: Stair[]
  site: SiteFeature[]
  switching: SwitchLink[]
}

export interface SwitchLink {
  switchId: string
  lightId: string
}

export type SiteKind = 'boundary' | 'building-line' | 'paving' | 'pergola' | 'post' | 'service'

export type SiteGeometry = { kind: 'polygon'; points: Point[] } | { kind: 'point'; at: Point }

export type SiteFloors = { kind: 'all' } | { kind: 'only'; floorId: string }

export interface SiteFeature {
  id: string
  name: string
  kind: SiteKind
  geometry: SiteGeometry
  floors: SiteFloors
  dimensions: DimensionSource
}

export interface Floor {
  id: string
  name: string
  ceilingHeight: Mm
  walls: Wall[]
  openings: Opening[]
  items: Item[]
  rooms: RoomLabel[]
  overlays: Overlay[]
  fittings: Fitting[]
}

export type FittingKind =
  | 'socket'
  | 'double-socket'
  | 'switch'
  | 'tv'
  | 'data'
  | 'light'
  | 'distribution-board'
  | 'extractor-fan'

export type Mount =
  | { kind: 'wall'; wallId: string; offset: Mm; side: Side; height: Mm }
  | { kind: 'ceiling'; at: Point }

export interface Fitting {
  id: string
  kind: FittingKind
  mount: Mount
  locked: boolean
}

export type WallHeight = { kind: 'full' } | { kind: 'low'; height: Mm }

export type WallRole = 'house' | 'perimeter'

export interface Wall {
  id: string
  role: WallRole
  a: Point
  b: Point
  thickness: Mm
  height: WallHeight
}

export type Jamb = 'start' | 'end'

export type Side = 'left' | 'right'

interface OpeningBase {
  id: string
  label: string
  wallId: string
  offset: Mm
  width: Mm
  locked: boolean
}

export type Opening = OpeningBase &
  (
    | { kind: 'door'; hinge: Jamb; opensToward: Side }
    | { kind: 'folding'; panels: number; stackAt: Jamb; opensToward: Side }
    | { kind: 'garage' }
    | { kind: 'gap' }
    | { kind: 'window'; sill: Mm; head: Mm }
  )

export type Category = 'builtin' | 'fixture' | 'appliance' | 'furniture' | 'rug'

export type Shape =
  | { kind: 'rect'; width: Mm; depth: Mm }
  | { kind: 'ellipse'; width: Mm; depth: Mm }
  | { kind: 'l'; width: Mm; depth: Mm; backDepth: Mm; armWidth: Mm }
  | { kind: 'u'; width: Mm; backDepth: Mm; armWidth: Mm; leftArm: Mm; rightArm: Mm }

export type DimensionSource = 'figured' | 'scaled' | 'measured'

export interface Item {
  id: string
  name: string
  category: Category
  shape: Shape
  center: Point
  rotation: Degrees
  flipped: boolean
  bottom: Mm
  top: Mm
  locked: boolean
  dimensions: DimensionSource
}

export interface Stair {
  id: string
  lowerFloorId: string
  upperFloorId: string
  center: Point
  rotation: Degrees
  run: Mm
  width: Mm
  risers: number
  riserHeight: Mm
  voidBeyondFoot: Mm
}

export interface RoomLabel {
  id: string
  name: string
  at: Point
  note: string
}

export interface Overlay {
  href: string
  x: Mm
  y: Mm
  width: Mm
  height: Mm
}
