<script lang="ts">
  import { wallFrame } from '../geometry/walls'
  import { FITTING_NAMES } from '../model/fittings'
  import type { Fitting, FittingKind } from '../model/types'
  import type { Editor } from '../state/editor.svelte'
  import NumberField from './NumberField.svelte'

  interface Props {
    editor: Editor
    fitting: Fitting
  }

  let { editor, fitting }: Props = $props()

  const mount = $derived(fitting.mount)
  const wallLength = $derived.by(() => {
    const wall = editor.floor.walls.find((w) => mount.kind === 'wall' && w.id === mount.wallId)
    return wall ? wallFrame(wall).length : 0
  })
  const edit = (apply: (fitting: Fitting) => void) => editor.change(() => apply(fitting))
  const clamp = (value: number) => Math.max(0, Math.min(wallLength, value))
</script>

<section class="flex flex-col gap-2">
  <select
    class="rounded border border-slate-300 px-2 py-1 font-medium"
    value={fitting.kind}
    aria-label="Type"
    onchange={(e) => edit((f) => (f.kind = e.currentTarget.value as FittingKind))}
  >
    {#each Object.entries(FITTING_NAMES) as [kind, name] (kind)}
      <option value={kind}>{name}</option>
    {/each}
  </select>
</section>

<section class="flex flex-col gap-2">
  {#if mount.kind === 'wall'}
    <NumberField
      label="Height above floor"
      value={mount.height}
      min={0}
      commit={(v) => edit((f) => f.mount.kind === 'wall' && (f.mount.height = v))}
    />
    <NumberField
      label="From wall start"
      value={mount.offset}
      min={0}
      commit={(v) => edit((f) => f.mount.kind === 'wall' && (f.mount.offset = clamp(v)))}
    />
    <NumberField
      label="From wall end"
      value={wallLength - mount.offset}
      min={0}
      commit={(v) =>
        edit((f) => f.mount.kind === 'wall' && (f.mount.offset = clamp(wallLength - v)))}
    />
    <button
      class="rounded border border-slate-300 px-2 py-1 text-sm hover:bg-slate-100"
      onclick={() =>
        edit((f) => {
          if (f.mount.kind === 'wall') f.mount.side = f.mount.side === 'left' ? 'right' : 'left'
        })}
    >
      Move to the other side of the wall
    </button>
  {:else}
    <NumberField
      label="X"
      value={mount.at.x}
      commit={(v) => edit((f) => f.mount.kind === 'ceiling' && (f.mount.at.x = v))}
    />
    <NumberField
      label="Y"
      value={mount.at.y}
      commit={(v) => edit((f) => f.mount.kind === 'ceiling' && (f.mount.at.y = v))}
    />
  {/if}
</section>

<section class="flex flex-col gap-2 text-sm">
  <p class="text-xs text-slate-500">
    {mount.kind === 'wall' ? 'Drag it to slide it along its wall.' : 'Drag it to move it.'}
  </p>
  <button
    class="rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50"
    onclick={() => editor.removeSelected()}
  >
    Delete
  </button>
</section>
