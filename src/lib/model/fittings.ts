import { newId } from './plan'
import type { Fitting, FittingKind, Point, Side } from './types'

export const FITTING_NAMES: Record<FittingKind, string> = {
  socket: 'Socket',
  'double-socket': 'Double socket',
  switch: 'Light switch',
  tv: 'TV point',
  data: 'Data point',
  light: 'Ceiling light',
}

export const FITTING_CODES: Record<FittingKind, string> = {
  socket: '1',
  'double-socket': '2',
  switch: 'S',
  tv: 'TV',
  data: 'D',
  light: '×',
}

const DEFAULT_HEIGHT_MM: Record<FittingKind, number> = {
  socket: 300,
  'double-socket': 300,
  switch: 1200,
  tv: 1100,
  data: 300,
  light: 2400,
}

export function wallFitting(
  kind: FittingKind,
  wallId: string,
  offset: number,
  side: Side,
): Fitting {
  return {
    id: newId(),
    kind,
    mount: { kind: 'wall', wallId, offset, side, height: DEFAULT_HEIGHT_MM[kind] },
  }
}

export function ceilingFitting(kind: FittingKind, at: Point): Fitting {
  return { id: newId(), kind, mount: { kind: 'ceiling', at } }
}

export const startsOnCeiling = (kind: FittingKind): boolean => kind === 'light'
