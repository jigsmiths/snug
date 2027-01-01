import { describe, expect, it } from 'vitest'
import { Editor } from './editor.svelte'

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
