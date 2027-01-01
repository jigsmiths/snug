<script lang="ts">
  import { PRESETS } from '../model/presets'
  import { FITTING_NAMES } from '../model/fittings'
  import type { FittingKind } from '../model/types'
  import type { SaveStatus } from '../state/autosave'
  import type { Editor, Tool } from '../state/editor.svelte'

  interface Props {
    editor: Editor
    saveStatus: SaveStatus
    add: (presetIndex: number) => void
    openFile: (file: File) => void
    importSite: (file: File) => void
    exportFile: () => void
    print: () => void
  }

  let { editor, saveStatus, add, openFile, importSite, exportFile, print }: Props = $props()

  const SAVE_STATUS_TEXT: Record<SaveStatus, string> = {
    saved: 'Saved',
    saving: 'Saving…',
    retrying: 'Not saved, retrying',
    conflict: 'Not saved',
  }

  const TOOLS: { name: string; hint: string; tool: Tool }[] = [
    { name: 'Select', hint: 'Select and move things', tool: { kind: 'select' } },
    { name: 'Wall', hint: 'Drag to draw a wall', tool: { kind: 'wall' } },
    {
      name: 'Door',
      hint: 'Click a wall to add a door',
      tool: { kind: 'opening', opening: 'door' },
    },
    {
      name: 'Window',
      hint: 'Click a wall to add a window',
      tool: { kind: 'opening', opening: 'window' },
    },
  ]

  const sameTool = (a: Tool, b: Tool): boolean =>
    a.kind === b.kind && (a.kind !== 'opening' || b.kind !== 'opening' || a.opening === b.opening)

  function onFitting(event: Event) {
    const kind = (event.currentTarget as HTMLSelectElement).value
    editor.tool =
      kind === '' ? { kind: 'select' } : { kind: 'fitting', fitting: kind as FittingKind }
  }

  let picker: HTMLInputElement

  function onAdd(event: Event) {
    const select = event.currentTarget as HTMLSelectElement
    if (select.value !== '') add(Number(select.value))
    select.value = ''
  }

  let sitePicker: HTMLInputElement

  function onPickSite() {
    const file = sitePicker.files?.[0]
    if (file) importSite(file)
    sitePicker.value = ''
  }

  function onPick() {
    const file = picker.files?.[0]
    if (file) openFile(file)
    picker.value = ''
  }

  let menuOpen = $state(false)

  const fromMenu = (action: () => void) => () => {
    menuOpen = false
    action()
  }

  const button =
    'shrink-0 rounded border border-slate-300 px-3 py-2 hover:bg-slate-100 disabled:opacity-40 md:py-1'
  const segment = 'px-3 py-2 md:py-1'
  const chosenSegment = [segment, 'bg-slate-800 text-white']
  const otherSegment = [segment, 'hover:bg-slate-100']
</script>

<header
  class="relative flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-3 py-2 text-sm md:flex-nowrap md:px-4"
>
  <span class="font-semibold tracking-tight">snug</span>
  <span class="min-w-0 truncate text-slate-500">{editor.plan.name}</span>
  <span
    role="status"
    class={[
      'shrink-0 text-xs',
      saveStatus === 'retrying' || saveStatus === 'conflict' ? 'text-amber-700' : 'text-slate-400',
    ]}
  >
    {SAVE_STATUS_TEXT[saveStatus]}
  </span>

  <div
    class="order-last flex basis-full items-center gap-3 overflow-x-auto md:order-none md:contents"
  >
    <div
      class="flex shrink-0 overflow-hidden rounded border border-slate-300"
      role="tablist"
      aria-label="Floor"
    >
      {#each editor.plan.floors as floor (floor.id)}
        <button
          role="tab"
          aria-selected={floor.id === editor.floor.id}
          class={floor.id === editor.floor.id ? chosenSegment : otherSegment}
          onclick={() => editor.showFloor(floor.id)}
        >
          {floor.name}
        </button>
      {/each}
    </div>

    <select class={button} aria-label="Add an item" onchange={onAdd}>
      <option value="">Add…</option>
      {#each PRESETS as preset, i (preset.name)}
        <option value={i}>{preset.name}</option>
      {/each}
    </select>

    <div class="flex shrink-0 overflow-hidden rounded border border-slate-300" aria-label="Tool">
      {#each TOOLS as entry (entry.name)}
        <button
          aria-pressed={sameTool(editor.tool, entry.tool)}
          title={entry.hint}
          class={sameTool(editor.tool, entry.tool) ? chosenSegment : otherSegment}
          onclick={() => (editor.tool = entry.tool)}
        >
          {entry.name}
        </button>
      {/each}
    </div>

    <select
      class={[button, editor.tool.kind === 'fitting' && 'bg-slate-800 text-white']}
      aria-label="Add a socket, switch or light"
      title="Pick one, then click a wall. Lights go anywhere."
      value={editor.tool.kind === 'fitting' ? editor.tool.fitting : ''}
      onchange={onFitting}
    >
      <option value="">Electrical…</option>
      {#each Object.entries(FITTING_NAMES) as [kind, name] (kind)}
        <option value={kind}>{name}</option>
      {/each}
    </select>
  </div>

  <button
    class={[button, 'ml-auto md:ml-0']}
    disabled={!editor.canUndo}
    onclick={() => editor.undo()}
  >
    Undo
  </button>
  <button class={button} disabled={!editor.canRedo} onclick={() => editor.redo()}>Redo</button>

  <span class="hidden flex-1 md:block"></span>

  <input
    bind:this={picker}
    type="file"
    accept="application/json,.json"
    class="hidden"
    onchange={onPick}
  />
  <input
    bind:this={sitePicker}
    type="file"
    accept="application/json,.json"
    class="hidden"
    onchange={onPickSite}
  />
  <div class="relative md:contents">
    <button
      class={[button, 'md:hidden']}
      aria-expanded={menuOpen}
      aria-controls="toolbar-menu"
      onclick={() => (menuOpen = !menuOpen)}
    >
      Menu
    </button>
    <div
      id="toolbar-menu"
      class={[
        menuOpen ? 'flex' : 'hidden',
        'absolute top-full right-0 z-10 mt-2 w-max flex-col gap-2 rounded border border-slate-300 bg-white p-2 shadow-lg md:contents',
      ]}
    >
      <button
        class={button}
        title="Copy the site out of a plan file. Walls and furniture stay as they are."
        onclick={fromMenu(() => sitePicker.click())}
      >
        Import site
      </button>
      <button class={button} onclick={fromMenu(() => picker.click())}>Open</button>
      <button class={button} onclick={fromMenu(exportFile)}>Export</button>
      <button class={button} onclick={fromMenu(print)}>Print</button>
    </div>
  </div>
</header>
