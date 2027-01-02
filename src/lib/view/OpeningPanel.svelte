<script lang="ts">
  import { wallFrame } from '../geometry/walls'
  import { convertOpening, OPENING_NAMES, type OpeningKind } from '../model/openings'
  import type { Jamb, Opening, Side } from '../model/types'
  import type { Editor } from '../state/editor.svelte'
  import NumberField from './NumberField.svelte'

  interface Props {
    editor: Editor
    opening: Opening
  }

  let { editor, opening }: Props = $props()

  const MIN_WIDTH_MM = 100

  const wall = $derived(editor.floor.walls.find((w) => w.id === opening.wallId))
  const wallLength = $derived(wall ? wallFrame(wall).length : 0)
  const edit = (apply: (opening: Opening) => void) => editor.change(() => apply(opening))

  const otherJamb = (jamb: Jamb): Jamb => (jamb === 'start' ? 'end' : 'start')
  const otherSide = (side: Side): Side => (side === 'left' ? 'right' : 'left')
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value))

  function setWidth(width: number) {
    edit((o) => {
      o.width = Math.min(width, wallLength)
      o.offset = clamp(o.offset, wallLength - o.width)
    })
  }

  const button =
    'flex-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 disabled:opacity-50'
</script>

<fieldset disabled={opening.locked} class="flex flex-col gap-4">
  <section class="flex flex-col gap-2">
    <input
      class="rounded border border-slate-300 px-2 py-1 font-medium disabled:bg-slate-100"
      value={opening.label}
      aria-label="Label"
      onchange={(e) => edit((o) => (o.label = e.currentTarget.value))}
    />
    <select
      class="rounded border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-100"
      value={opening.kind}
      aria-label="Type"
      onchange={(e) =>
        editor.replaceOpening(convertOpening(opening, e.currentTarget.value as OpeningKind))}
    >
      {#each Object.entries(OPENING_NAMES) as [kind, name] (kind)}
        <option value={kind}>{name}</option>
      {/each}
    </select>
  </section>

  <section class="flex flex-col gap-2">
    <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Size and place</h2>
    <NumberField label="Width" value={opening.width} min={MIN_WIDTH_MM} commit={setWidth} />
    <NumberField
      label="From wall start"
      value={opening.offset}
      min={0}
      commit={(v) => edit((o) => (o.offset = clamp(v, wallLength - o.width)))}
    />
    <NumberField
      label="From wall end"
      value={wallLength - opening.offset - opening.width}
      min={0}
      commit={(v) =>
        edit((o) => (o.offset = clamp(wallLength - o.width - v, wallLength - o.width)))}
    />
    {#if opening.kind === 'window'}
      <NumberField
        label="Sill above floor"
        value={opening.sill}
        min={0}
        commit={(v) => edit((o) => o.kind === 'window' && (o.sill = v))}
      />
      <NumberField
        label="Head above floor"
        value={opening.head}
        min={0}
        commit={(v) => edit((o) => o.kind === 'window' && (o.head = v))}
      />
    {:else if opening.kind === 'folding'}
      <NumberField
        label="Panels"
        value={opening.panels}
        min={2}
        step={1}
        unit=""
        commit={(v) => edit((o) => o.kind === 'folding' && (o.panels = Math.round(v)))}
      />
    {/if}
  </section>

  {#if opening.kind === 'door' || opening.kind === 'folding'}
    <section class="flex gap-2 text-sm">
      <button
        class={button}
        onclick={() =>
          edit((o) => {
            if (o.kind === 'door') o.hinge = otherJamb(o.hinge)
            else if (o.kind === 'folding') o.stackAt = otherJamb(o.stackAt)
          })}
      >
        {opening.kind === 'door' ? 'Swap hinge side' : 'Swap stacking side'}
      </button>
      <button
        class={button}
        onclick={() =>
          edit((o) => {
            if (o.kind === 'door' || o.kind === 'folding') o.opensToward = otherSide(o.opensToward)
          })}
      >
        Open the other way
      </button>
    </section>
  {/if}
</fieldset>

<section class="flex flex-col gap-2 text-sm">
  <label class="flex items-center gap-2">
    <input
      type="checkbox"
      checked={opening.locked}
      onchange={(e) => edit((o) => (o.locked = e.currentTarget.checked))}
    />
    Locked in place
  </label>
  {#if !opening.locked}
    <p class="text-xs text-slate-500">Drag it to slide it along its wall.</p>
  {/if}
  <button
    class="rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50 disabled:opacity-50"
    disabled={opening.locked}
    onclick={() => editor.removeSelected()}
  >
    Delete
  </button>
</section>
