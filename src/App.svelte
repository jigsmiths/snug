<script lang="ts">
  import { onMount } from 'svelte'
  import { moveItems, turnItemsQuarter } from './lib/geometry/group'
  import { drawingArea, grow, layOut, type PrintSettings } from './lib/geometry/print'
  import { EMPTY_PLAN_BOX, houseBox, siteBox } from './lib/geometry/site'
  import { hasSite, parsePlan } from './lib/model/plan'
  import { itemFromPreset, PRESETS } from './lib/model/presets'
  import { Editor } from './lib/state/editor.svelte'
  import { browserStore, serverStore } from './lib/state/storage'
  import { Autosave, type SaveStatus } from './lib/state/autosave'
  import { PlanSync } from './lib/state/sync'
  import { Display, Viewport } from './lib/state/viewport.svelte'
  import Canvas from './lib/view/Canvas.svelte'
  import Inspector from './lib/view/Inspector.svelte'
  import PrintDialog from './lib/view/PrintDialog.svelte'
  import PrintSheet from './lib/view/PrintSheet.svelte'
  import Toolbar from './lib/view/Toolbar.svelte'

  const NUDGE_MM = 10
  const BIG_NUDGE_MM = 100
  const DOOR_SWING_ROOM_MM = 1000
  const LOOK_FOR_THEIR_CHANGES_MS = 30_000

  const sync = new PlanSync(
    import.meta.env.VITE_STORAGE === 'server' ? serverStore() : browserStore(),
  )
  let saveStatus = $state<SaveStatus>('saved')
  const autosave = new Autosave(sync, (status) => (saveStatus = status))
  const conflict = $derived(saveStatus === 'conflict')

  const editor = new Editor()
  const viewport = new Viewport()
  const display = new Display()

  let error = $state('')

  let printOpen = $state(false)
  let printSettings = $state<PrintSettings>({
    paper: 'a4',
    orientation: 'landscape',
    scale: { kind: 'fit' },
    floors: 'current',
    extent: 'house',
    itemSizes: false,
  })
  const printSheet = $derived.by(() => {
    const house = grow(houseBox(editor.plan) ?? EMPTY_PLAN_BOX, DOOR_SWING_ROOM_MM)
    const box = printSettings.extent === 'site' ? (siteBox(editor.plan) ?? house) : house
    const area = drawingArea(printSettings.paper, printSettings.orientation)
    return layOut(box, area, printSettings.scale)
  })

  function fail(what: string, cause: unknown) {
    error = `${what}: ${cause instanceof Error ? cause.message : String(cause)}`
  }

  async function loadFirstPlan() {
    try {
      const saved = await sync.load()
      if (saved.kind === 'plan') {
        editor.open(parsePlan(saved.data))
        return
      }
      const url = new URLSearchParams(location.search).get('plan')
      if (!url) return
      const response = await fetch(url)
      if (response.ok) editor.open(parsePlan(await response.json()))
    } catch (cause) {
      fail('Could not load the plan', cause)
    }
  }

  async function showTheirChanges() {
    if (conflict || document.hidden) return
    try {
      const theirs = await sync.theirChanges(() => $state.snapshot(editor.plan))
      if (theirs.kind === 'plan') editor.showTheirPlan(parsePlan(theirs.data))
    } catch (cause) {
      fail('Could not check for changes', cause)
    }
  }

  onMount(() => {
    loadFirstPlan()
    const timer = setInterval(showTheirChanges, LOOK_FOR_THEIR_CHANGES_MS)
    return () => {
      clearInterval(timer)
      autosave.stop()
    }
  })

  $effect(() => {
    if (editor.hasUnsavedWork) autosave.changed($state.snapshot(editor.plan))
  })

  async function loadTheirs() {
    try {
      const theirs = await sync.load()
      if (theirs.kind === 'plan') editor.showTheirPlan(parsePlan(theirs.data))
      autosave.conflictResolved($state.snapshot(editor.plan))
    } catch (cause) {
      fail('Could not load their plan', cause)
    }
  }

  async function keepMine() {
    try {
      const outcome = await sync.overwrite($state.snapshot(editor.plan))
      if (outcome === 'saved') autosave.conflictResolved($state.snapshot(editor.plan))
    } catch (cause) {
      fail('Could not save', cause)
    }
  }

  async function openFile(file: File) {
    try {
      editor.open(parsePlan(JSON.parse(await file.text())))
      error = ''
    } catch (cause) {
      fail(`Could not open ${file.name}`, cause)
    }
  }

  async function importSite(file: File) {
    try {
      const from = parsePlan(JSON.parse(await file.text()))
      if (!hasSite(from)) throw new Error('it has no site in it')
      editor.importSite(from)
      error = ''
    } catch (cause) {
      fail(`Could not import the site from ${file.name}`, cause)
    }
  }

  function exportFile() {
    const blob = new Blob([JSON.stringify($state.snapshot(editor.plan), null, 2)], {
      type: 'application/json',
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${editor.plan.name}.json`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  function add(presetIndex: number) {
    editor.addItem(itemFromPreset(PRESETS[presetIndex], { ...viewport.center }))
  }

  const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }

  function onKeyDown(event: KeyboardEvent) {
    if ((event.target as Element).closest('input, select, textarea, dialog')) return
    const command = event.metaKey || event.ctrlKey
    if (command && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey) editor.redo()
      else editor.undo()
      return
    }
    if (command) return
    if (event.key === 'Escape') {
      editor.tool = { kind: 'select' }
      editor.clearSelection()
      return
    }
    const items = editor.selectedItems
    if (items.length === 0) {
      if (event.key === 'Delete' || event.key === 'Backspace') editor.removeSelected()
      return
    }
    if (items.some((item) => item.locked)) return
    const only = editor.selectedItem
    if (event.key === 'Delete' || event.key === 'Backspace') {
      editor.removeSelected()
    } else if (event.key.toLowerCase() === 'r') {
      editor.change(() => turnItemsQuarter(items))
    } else if (event.key.toLowerCase() === 'f' && only) {
      editor.change(() => (only.flipped = !only.flipped))
    } else if (event.key in ARROWS) {
      event.preventDefault()
      const [dx, dy] = ARROWS[event.key]
      const step = event.shiftKey ? BIG_NUDGE_MM : NUDGE_MM
      editor.change(() => moveItems(items, { x: dx * step, y: dy * step }))
    }
  }
</script>

<svelte:window onkeydown={onKeyDown} onfocus={showTheirChanges} />

{#if printOpen}
  <PrintDialog
    bind:settings={printSettings}
    sheet={printSheet}
    hasSite={hasSite(editor.plan)}
    close={() => (printOpen = false)}
  />
  <PrintSheet
    plan={editor.plan}
    floors={printSettings.floors === 'all' ? editor.plan.floors : [editor.floor]}
    {display}
    settings={printSettings}
    sheet={printSheet}
  />
{/if}

<div class="flex h-full flex-col text-slate-800 print:hidden">
  <Toolbar
    {editor}
    {saveStatus}
    {add}
    {openFile}
    {importSite}
    {exportFile}
    print={() => (printOpen = true)}
  />
  {#if error !== ''}
    <p class="flex items-center justify-between bg-red-50 px-4 py-2 text-sm text-red-800">
      {error}
      <button class="underline" onclick={() => (error = '')}>Dismiss</button>
    </p>
  {/if}
  {#if conflict}
    <p
      role="alert"
      class="flex items-center justify-between gap-4 bg-amber-50 px-4 py-2 text-sm text-amber-900"
    >
      Someone else changed the plan while you were editing. Your changes are not saved yet.
      <span class="flex gap-4">
        <button class="underline" onclick={loadTheirs}>Load theirs</button>
        <button class="underline" onclick={keepMine}>Keep mine</button>
      </span>
    </p>
  {/if}
  <main class="flex min-h-0 flex-1 flex-col md:flex-row">
    <div class="min-h-0 min-w-0 flex-1">
      <Canvas {editor} {viewport} {display} />
    </div>
    <Inspector {editor} {display} />
  </main>
</div>
