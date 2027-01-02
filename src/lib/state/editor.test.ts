import { describe, expect, it } from 'vitest'
import { ceilingFitting, wallFitting } from '../model/fittings'
import { newOpening } from '../model/openings'
import { itemFromPreset, PRESETS } from '../model/presets'
import { Editor, NUDGE_MM } from './editor.svelte'

const SPACING_MM = 2000

function editorWithItems(count: number): Editor {
  const editor = new Editor()
  for (let i = 0; i < count; i++) {
    editor.addItem(itemFromPreset(PRESETS[0], { x: i * SPACING_MM, y: 0 }))
  }
  editor.selectItems(editor.floor.items.map((item) => item.id))
  return editor
}

describe('Editor switch links', () => {
  function editorWithSwitchAndLight() {
    const editor = new Editor()
    const lightSwitch = wallFitting('switch', 'north', 1000, 'right')
    const light = { ...ceilingFitting('light', { x: 0, y: 0 }), locked: false }
    editor.addFitting(lightSwitch)
    editor.addFitting(light)
    return { editor, lightSwitch, light }
  }

  it('links a light to a switch as one undoable change', () => {
    const { editor, lightSwitch, light } = editorWithSwitchAndLight()

    editor.toggleSwitchLink(lightSwitch.id, light.id)
    expect(editor.plan.switching).toEqual([{ switchId: lightSwitch.id, lightId: light.id }])

    editor.undo()
    expect(editor.plan.switching).toEqual([])
  })

  it('forgets the link when the light is deleted', () => {
    const { editor, lightSwitch, light } = editorWithSwitchAndLight()
    editor.toggleSwitchLink(lightSwitch.id, light.id)

    editor.selectFitting(light.id)
    editor.removeSelected()

    expect(editor.plan.switching).toEqual([])
  })
})

describe('Editor and locked fittings', () => {
  it('leaves a locked fitting in place when asked to delete it', () => {
    const editor = new Editor()
    editor.addFitting(ceilingFitting('light', { x: 0, y: 0 }))

    editor.removeSelected()

    expect(editor.floor.fittings).toHaveLength(1)
  })

  it('deletes a fitting once it is unlocked', () => {
    const editor = new Editor()
    editor.addFitting({ ...ceilingFitting('light', { x: 0, y: 0 }), locked: false })

    editor.removeSelected()

    expect(editor.floor.fittings).toHaveLength(0)
  })

  it('leaves a locked door in place when asked to delete it', () => {
    const editor = new Editor()
    editor.addOpening(newOpening('door', 'north', 0, 'D01'))

    editor.removeSelected()

    expect(editor.floor.openings).toHaveLength(1)
  })
})

describe('Editor actions on the selected items', () => {
  it('nudges every selected item as one undoable change', () => {
    const editor = editorWithItems(2)

    editor.nudgeSelected({ x: NUDGE_MM, y: 0 })

    expect(editor.floor.items.map((item) => item.center.x)).toEqual([
      NUDGE_MM,
      SPACING_MM + NUDGE_MM,
    ])
    editor.undo()
    expect(editor.floor.items.map((item) => item.center.x)).toEqual([0, SPACING_MM])
  })

  it('turns the selected item a quarter', () => {
    const editor = editorWithItems(1)

    editor.turnSelected()

    expect(editor.floor.items[0].rotation).toBe(90)
  })

  it('flips one item but not a group', () => {
    const one = editorWithItems(1)
    const group = editorWithItems(2)

    one.flipSelected()
    group.flipSelected()

    expect(one.floor.items[0].flipped).toBe(true)
    expect(group.floor.items.map((item) => item.flipped)).toEqual([false, false])
  })

  it('leaves the group alone when one of its items is locked', () => {
    const editor = editorWithItems(2)
    editor.floor.items[1].locked = true

    editor.nudgeSelected({ x: NUDGE_MM, y: 0 })
    editor.turnSelected()

    expect(editor.floor.items.map((item) => item.center.x)).toEqual([0, SPACING_MM])
    expect(editor.floor.items.map((item) => item.rotation)).toEqual([0, 0])
  })
})

describe('Editor.abandonLastChange', () => {
  it('takes the change back without offering it as a redo', () => {
    const editor = new Editor()
    editor.change(() => (editor.plan.name = 'Renamed by a stray touch'))

    editor.abandonLastChange()

    expect(editor.plan.name).toBe('Untitled plan')
    expect(editor.canUndo).toBe(false)
    expect(editor.canRedo).toBe(false)
  })

  it('keeps earlier changes undoable', () => {
    const editor = new Editor()
    editor.change(() => (editor.plan.name = 'Kept'))
    editor.change(() => (editor.plan.name = 'Stray'))

    editor.abandonLastChange()

    expect(editor.plan.name).toBe('Kept')
    expect(editor.canUndo).toBe(true)
  })

  it('does nothing when there is no change to take back', () => {
    const editor = new Editor()

    editor.abandonLastChange()

    expect(editor.plan.name).toBe('Untitled plan')
  })
})
