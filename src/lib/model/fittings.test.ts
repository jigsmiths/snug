import { describe, expect, it } from 'vitest'
import { ceilingFitting, fittingName, startsOnCeiling, wallFitting } from './fittings'

describe('where a new fitting starts', () => {
  it('puts lights and extractor fans on the ceiling', () => {
    expect(startsOnCeiling('light')).toBe(true)
    expect(startsOnCeiling('extractor-fan')).toBe(true)
  })

  it('puts a distribution board on a wall at eye level', () => {
    expect(startsOnCeiling('distribution-board')).toBe(false)
    const board = wallFitting('distribution-board', 'north', 2000, 'right')
    expect(board.mount).toMatchObject({ kind: 'wall', height: 1500 })
  })
})

describe('what a fitting is called', () => {
  it('names a light after where it is mounted', () => {
    expect(fittingName(ceilingFitting('light', { x: 0, y: 0 }))).toBe('Ceiling light')
    expect(fittingName(wallFitting('light', 'north', 2000, 'left'))).toBe('Wall light')
  })

  it('names everything else after its kind', () => {
    expect(fittingName(wallFitting('distribution-board', 'north', 0, 'left'))).toBe(
      'Distribution board',
    )
    expect(fittingName(ceilingFitting('extractor-fan', { x: 0, y: 0 }))).toBe('Extractor fan')
  })
})
