import { describe, expect, it } from 'vitest'
import { floor, plan, wall } from '../geometry/testing'
import { ceilingFitting, wallFitting } from './fittings'
import { convertOpening, newOpening } from './openings'
import { parsePlan } from './plan'

describe('installed things start locked', () => {
  it('locks a new socket and a new ceiling light', () => {
    expect(wallFitting('socket', 'north', 1000, 'right').locked).toBe(true)
    expect(ceilingFitting('light', { x: 0, y: 0 }).locked).toBe(true)
  })

  it('locks a new door and a new window', () => {
    expect(newOpening('door', 'north', 0, 'D01').locked).toBe(true)
    expect(newOpening('window', 'north', 0, 'W01').locked).toBe(true)
  })

  it('keeps a door unlocked when it becomes a window', () => {
    const door = { ...newOpening('door', 'north', 0, 'D01'), locked: false }

    expect(convertOpening(door, 'window').locked).toBe(false)
  })
})

describe('older plan files', () => {
  it('open with their fittings and openings locked', () => {
    const { locked: _noLock, ...oldSocket } = wallFitting('socket', 'north', 1000, 'right')
    const { locked: _unlocked, ...oldDoor } = newOpening('door', 'north', 0, 'D01')
    const old = plan([floor({ walls: [wall('north', 0, 0, 6000, 0)] })])
    const saved = JSON.parse(JSON.stringify(old))
    saved.floors[0].fittings = [oldSocket]
    saved.floors[0].openings = [oldDoor]

    const opened = parsePlan(saved)

    expect(opened.floors[0].fittings[0].locked).toBe(true)
    expect(opened.floors[0].openings[0].locked).toBe(true)
  })

  it('keep a fitting that was saved unlocked', () => {
    const socket = { ...wallFitting('socket', 'north', 1000, 'right'), locked: false }
    const home = plan([floor({ walls: [wall('north', 0, 0, 6000, 0)], fittings: [socket] })])

    expect(parsePlan(JSON.parse(JSON.stringify(home))).floors[0].fittings[0].locked).toBe(false)
  })
})
