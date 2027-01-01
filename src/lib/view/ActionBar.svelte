<script lang="ts">
  import { NUDGE_MM, type Editor } from '../state/editor.svelte'

  interface Props {
    editor: Editor
  }

  let { editor }: Props = $props()

  const NUDGES = [
    { name: 'Nudge left', arrow: '←', by: { x: -NUDGE_MM, y: 0 } },
    { name: 'Nudge up', arrow: '↑', by: { x: 0, y: -NUDGE_MM } },
    { name: 'Nudge down', arrow: '↓', by: { x: 0, y: NUDGE_MM } },
    { name: 'Nudge right', arrow: '→', by: { x: NUDGE_MM, y: 0 } },
  ]

  const items = $derived(editor.selectedItems)
  const fixed = $derived(!editor.canMoveSelectedItems)
  const several = $derived(editor.pressOnItem === 'adds-or-removes-it')

  const shape = 'shrink-0 rounded border px-3 py-2 disabled:opacity-40'
  const button = [shape, 'border-slate-300 hover:bg-slate-100']
  const leaveButton = [shape, 'border-slate-800 bg-slate-800 text-white']
  const deleteButton = [shape, 'border-red-300 text-red-700 hover:bg-red-50']
</script>

{#if editor.tool.kind === 'select' && (items.length > 0 || several)}
  <div
    role="toolbar"
    aria-label="Selected items"
    class="absolute inset-x-0 top-0 flex items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 text-sm shadow-sm md:hidden md:pointer-coarse:flex"
  >
    {#if several}
      <button class={leaveButton} onclick={() => (editor.pressOnItem = 'selects-only-it')}>
        Done
      </button>
      {#if items.length === 0}
        <span class="shrink-0 text-slate-500">Tap items to select them</span>
      {/if}
    {/if}
    {#if items.length > 0}
      {#each NUDGES as nudge (nudge.name)}
        <button
          class={button}
          aria-label={nudge.name}
          disabled={fixed}
          onclick={() => editor.nudgeSelected(nudge.by)}
        >
          {nudge.arrow}
        </button>
      {/each}
      <button class={button} disabled={fixed} onclick={() => editor.turnSelected()}>Rotate</button>
      <button
        class={button}
        disabled={fixed || items.length > 1}
        onclick={() => editor.flipSelected()}
      >
        Flip
      </button>
      <button class={button} onclick={() => editor.duplicateSelected()}>Duplicate</button>
      <button class={deleteButton} disabled={fixed} onclick={() => editor.removeSelected()}>
        Delete
      </button>
    {/if}
  </div>
{/if}
