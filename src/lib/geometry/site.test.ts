import { describe, expect, it } from 'vitest'
import { copySite, hasSite, parsePlan } from '../model/plan'
import type { Opening, SiteFeature, SiteFloors, SiteKind, Wall } from '../model/types'
import { findConflicts, obstaclesFor } from './conflicts'
import { clearances } from './gaps'
import { edgeLengths, houseBox, siteBox, siteOn, siteSolids } from './site'
import { floor, item, plan, wall } from './testing'
import { rectPolygon } from './vec'

const ALL: SiteFloors = { kind: 'all' }

const area = (
  id: string,
  kind: SiteKind,
  box: [number, number, number, number],
  floors: SiteFloors = ALL,
): SiteFeature => ({
  id,
  name: id,
  kind,
  geometry: { kind: 'polygon', points: rectPolygon(...box) },
  floors,
  dimensions: 'figured',
})

const erf = area('erf', 'boundary', [0, 0, 10000, 8000])
const eastWall: Wall = { ...wall('east wall', 9900, 0, 9900, 8000), role: 'perimeter' }
const gate: Opening = {
  id: 'gate',
  label: 'G01',
  kind: 'door',
  wallId: eastWall.id,
  offset: 3000,
  width: 900,
  locked: true,
  hinge: 'start',
  opensToward: 'right',
}
const setback = area('setback', 'building-line', [3000, 3000, 7000, 5000], {
  kind: 'only',
  floorId: 'first',
})

const chair = (x: number, y: number) =>
  item({ kind: 'rect', width: 600, depth: 600 }, { id: 'chair', name: 'Chair', center: { x, y } })

const messages = (
  subject: ReturnType<typeof chair>,
  site: SiteFeature[],
  walls: Wall[] = [],
  openings: Opening[] = [],
) => {
  const ground = floor({ items: [subject], walls, openings })
  const found = findConflicts(plan([ground], [], site), ground)
  return (found.get('chair') ?? []).map((c) => c.message)
}

describe('site features', () => {
  it('shows a feature only on the floors it belongs to', () => {
    const site = [erf, setback]
    const ground = floor({})
    const first = { ...floor({}), id: 'first' }
    expect(siteOn(plan([ground, first], [], site), ground).map((f) => f.id)).toEqual(['erf'])
    expect(siteOn(plan([ground, first], [], site), first).map((f) => f.id)).toEqual([
      'erf',
      'setback',
    ])
  })

  it('treats posts as solid, and lines and paving as not', () => {
    const paving = area('paving', 'paving', [0, 0, 5000, 5000])
    const post = area('post', 'post', [4000, 4000, 4110, 4110])
    const ground = floor({})
    const solids = siteSolids(plan([ground], [], [erf, paving, post]), ground)
    expect(solids.map((s) => s.what)).toEqual(['a pergola post'])
  })

  it('measures each side of an outline', () => {
    expect(edgeLengths(erf)).toEqual([10000, 8000, 10000, 8000])
  })

  it('has no lengths for a single point', () => {
    const tap: SiteFeature = {
      ...erf,
      id: 'tap',
      kind: 'service',
      geometry: { kind: 'point', at: { x: 1, y: 2 } },
    }
    expect(edgeLengths(tap)).toEqual([])
  })
})

describe('furniture on the site', () => {
  it('is fine anywhere inside the erf', () => {
    expect(messages(chair(5000, 4000), [erf])).toEqual([])
  })

  it('is flagged when it crosses the erf boundary', () => {
    expect(messages(chair(100, 4000), [erf])).toEqual(['Outside the erf boundary'])
  })

  it('may stand right on the boundary', () => {
    expect(messages(chair(300, 300), [erf])).toEqual([])
  })

  it('is not checked against a boundary when the plan has none', () => {
    expect(messages(chair(-5000, 4000), [])).toEqual([])
  })

  it('cannot stand in a boundary wall', () => {
    expect(messages(chair(9700, 4000), [erf], [eastWall])).toEqual(['Overlaps a boundary wall'])
  })

  it('may stand in a gateway, but is then in the way of the gate', () => {
    expect(messages(chair(9700, 3450), [erf], [eastWall], [gate])).toEqual(['In the swing of G01'])
  })

  it('measures its gap to a boundary wall', () => {
    const subject = chair(9000, 4000)
    const ground = floor({ items: [subject], walls: [eastWall] })
    const gaps = clearances(subject, obstaclesFor(plan([ground]), ground, subject))
    expect(gaps.map((g) => [g.what, Math.round(g.distance)])).toEqual([['a boundary wall', 500]])
  })
})

describe('fitting the view', () => {
  const house = wall('house', 2000, 2000, 6000, 2000)
  const ground = floor({ walls: [house, eastWall] })

  it('frames only the house walls', () => {
    expect(houseBox(plan([ground]))).toEqual({ minX: 2000, minY: 1900, maxX: 6000, maxY: 2100 })
  })

  it('frames the perimeter walls and site features too', () => {
    const paving = area('paving', 'paving', [-500, 0, 5000, 9000])
    expect(siteBox(plan([ground], [], [paving]))).toEqual({
      minX: -500,
      minY: 0,
      maxX: 10000,
      maxY: 9000,
    })
  })

  it('has nothing to frame in an empty plan', () => {
    expect(houseBox(plan([floor({})]))).toBeUndefined()
  })
})

describe('importing a site', () => {
  it('swaps the site and perimeter walls and leaves the house alone', () => {
    const house = wall('house', 2000, 2000, 6000, 2000)
    const oldWall: Wall = { ...wall('old', 0, 100, 10000, 100), role: 'perimeter' }
    const oldGate: Opening = { ...gate, id: 'old gate', wallId: 'old' }
    const mine = plan([floor({ walls: [house, oldWall], openings: [oldGate] })])
    const theirs = plan([floor({ walls: [eastWall], openings: [gate] })], [], [erf])

    copySite(mine, theirs)

    expect(mine.site).toEqual([erf])
    expect(mine.floors[0].walls.map((w) => w.id)).toEqual(['house', 'east wall'])
    expect(mine.floors[0].openings.map((o) => o.id)).toEqual(['gate'])
  })

  it('knows a plan with only perimeter walls has a site', () => {
    expect(hasSite(plan([floor({ walls: [eastWall] })]))).toBe(true)
    expect(hasSite(plan([floor({ walls: [wall('house', 0, 0, 1000, 0)] })]))).toBe(false)
  })
})

describe('older plan files', () => {
  it('gain an empty site when opened', () => {
    const { site: _dropped, ...old } = plan([floor({})])
    expect(parsePlan(old).site).toEqual([])
  })

  it('have only house walls', () => {
    const { role: _dropped, ...old } = wall('old', 0, 0, 1000, 0)
    const opened = parsePlan(plan([floor({ walls: [old as Wall] })]))
    expect(opened.floors[0].walls[0].role).toBe('house')
  })

  it('lose boundary walls that were saved as site features', () => {
    const stale = { ...erf, id: 'stale', kind: 'boundary-wall' } as unknown as SiteFeature
    expect(parsePlan(plan([floor({})], [], [erf, stale])).site).toEqual([erf])
  })
})
