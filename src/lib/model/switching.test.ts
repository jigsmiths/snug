import { describe, expect, it } from 'vitest'
import { floor, plan } from '../geometry/testing'
import { ceilingFitting, wallFitting } from './fittings'
import { parsePlan } from './plan'
import { dropDeadLinks, lightsSwitchedBy, switchesOf, toggleLink } from './switching'
import type { Fitting, Plan } from './types'

const named = (id: string, fitting: Fitting): Fitting => ({ ...fitting, id })
const lightSwitch = (id: string) => named(id, wallFitting('switch', 'north', 1000, 'right'))
const light = (id: string) => named(id, ceilingFitting('light', { x: 0, y: 0 }))

function house(): Plan {
  const ground = floor({ fittings: [lightSwitch('hall switch'), light('hall light')] })
  const first = { ...floor({ fittings: [lightSwitch('landing switch'), light('stair light')] }) }
  first.id = 'first'
  return plan([ground, first])
}

describe('linking a switch to its lights', () => {
  it('links, then unlinks, the same pair', () => {
    const home = house()

    toggleLink(home, 'hall switch', 'hall light')
    expect(lightsSwitchedBy(home, 'hall switch').map((l) => l.fitting.id)).toEqual(['hall light'])

    toggleLink(home, 'hall switch', 'hall light')
    expect(lightsSwitchedBy(home, 'hall switch')).toEqual([])
  })

  it('lets two switches on different floors work the same light', () => {
    const home = house()

    toggleLink(home, 'hall switch', 'stair light')
    toggleLink(home, 'landing switch', 'stair light')

    expect(switchesOf(home, 'stair light').map((s) => s.fitting.id)).toEqual([
      'hall switch',
      'landing switch',
    ])
    expect(lightsSwitchedBy(home, 'hall switch')[0].floorId).toBe('first')
  })

  it('refuses to link a switch to anything but a light', () => {
    const home = house()

    toggleLink(home, 'hall switch', 'landing switch')
    toggleLink(home, 'hall light', 'stair light')

    expect(home.switching).toEqual([])
  })
})

describe('links whose fittings changed', () => {
  it('are dropped once the light is gone', () => {
    const home = house()
    toggleLink(home, 'hall switch', 'hall light')
    home.floors[0].fittings = home.floors[0].fittings.filter((f) => f.id !== 'hall light')

    dropDeadLinks(home)

    expect(home.switching).toEqual([])
  })

  it('stop counting when the switch becomes a socket', () => {
    const home = house()
    toggleLink(home, 'hall switch', 'hall light')
    home.floors[0].fittings[0].kind = 'socket'

    expect(switchesOf(home, 'hall light')).toEqual([])
  })
})

describe('older plan files', () => {
  it('gain an empty list of switch links when opened', () => {
    const { switching: _dropped, ...old } = house()

    expect(parsePlan(old).switching).toEqual([])
  })
})
