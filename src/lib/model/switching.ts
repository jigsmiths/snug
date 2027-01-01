import type { Fitting, FittingKind, Plan, SwitchLink } from './types'

export interface PlacedFitting {
  fitting: Fitting
  floorId: string
}

function placedOfKind(plan: Plan, kind: FittingKind): Map<string, PlacedFitting> {
  const placed = new Map<string, PlacedFitting>()
  for (const floor of plan.floors) {
    for (const fitting of floor.fittings) {
      if (fitting.kind === kind) placed.set(fitting.id, { fitting, floorId: floor.id })
    }
  }
  return placed
}

export function liveLinks(plan: Plan): SwitchLink[] {
  const switches = placedOfKind(plan, 'switch')
  const lights = placedOfKind(plan, 'light')
  return plan.switching.filter((link) => switches.has(link.switchId) && lights.has(link.lightId))
}

export function dropDeadLinks(plan: Plan) {
  plan.switching = liveLinks(plan)
}

export function lightsSwitchedBy(plan: Plan, switchId: string): PlacedFitting[] {
  const lights = placedOfKind(plan, 'light')
  return liveLinks(plan)
    .filter((link) => link.switchId === switchId)
    .flatMap((link) => lights.get(link.lightId) ?? [])
}

export function switchesOf(plan: Plan, lightId: string): PlacedFitting[] {
  const switches = placedOfKind(plan, 'switch')
  return liveLinks(plan)
    .filter((link) => link.lightId === lightId)
    .flatMap((link) => switches.get(link.switchId) ?? [])
}

export function toggleLink(plan: Plan, switchId: string, lightId: string) {
  const linked = plan.switching.some((l) => l.switchId === switchId && l.lightId === lightId)
  if (linked) {
    plan.switching = plan.switching.filter((l) => l.switchId !== switchId || l.lightId !== lightId)
    return
  }
  plan.switching.push({ switchId, lightId })
  dropDeadLinks(plan)
}
