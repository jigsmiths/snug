<script lang="ts">
  import { unit, sub, scale, add } from '../geometry/vec'
  import { wallFrame } from '../geometry/walls'
  import type { Wall } from '../model/types'
  import type { Editor } from '../state/editor.svelte'
  import NumberField from './NumberField.svelte'

  interface Props {
    editor: Editor
    wall: Wall
  }

  let { editor, wall }: Props = $props()

  const MIN_LENGTH_MM = 100
  const DEFAULT_LOW_HEIGHT_MM = 1000

  const length = $derived(wallFrame(wall).length)
  const openings = $derived(editor.floor.openings.filter((o) => o.wallId === wall.id))
  const edit = (apply: (wall: Wall) => void) => editor.change(() => apply(wall))

  function keepOpeningsInside(wallLength: number) {
    for (const opening of openings) {
      opening.width = Math.min(opening.width, wallLength)
      opening.offset = Math.min(opening.offset, wallLength - opening.width)
    }
  }

  function setLength(next: number) {
    editor.change(() => {
      wall.b = add(wall.a, scale(unit(sub(wall.b, wall.a)), next))
      keepOpeningsInside(next)
    })
  }
</script>

<section class="flex flex-col gap-2">
  <h2 class="font-medium">{wall.role === 'perimeter' ? 'Perimeter wall' : 'Wall'}</h2>
  <label class="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={wall.role === 'perimeter'}
      onchange={(e) => edit((w) => (w.role = e.currentTarget.checked ? 'perimeter' : 'house'))}
    />
    Perimeter or yard wall, part of the site
  </label>
  <NumberField label="Length" value={length} min={MIN_LENGTH_MM} commit={setLength} />
  <NumberField
    label="Thickness"
    value={wall.thickness}
    min={10}
    commit={(v) => edit((w) => (w.thickness = v))}
  />
  <label class="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={wall.height.kind === 'low'}
      onchange={(e) =>
        edit(
          (w) =>
            (w.height = e.currentTarget.checked
              ? { kind: 'low', height: DEFAULT_LOW_HEIGHT_MM }
              : { kind: 'full' }),
        )}
    />
    Low wall, not up to the ceiling
  </label>
  {#if wall.height.kind === 'low'}
    <NumberField
      label="Height"
      value={wall.height.height}
      min={10}
      commit={(v) => edit((w) => (w.height = { kind: 'low', height: v }))}
    />
  {/if}
</section>

<section class="flex flex-col gap-2">
  <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Centreline</h2>
  <NumberField label="Start X" value={wall.a.x} commit={(v) => edit((w) => (w.a.x = v))} />
  <NumberField label="Start Y" value={wall.a.y} commit={(v) => edit((w) => (w.a.y = v))} />
  <NumberField label="End X" value={wall.b.x} commit={(v) => edit((w) => (w.b.x = v))} />
  <NumberField label="End Y" value={wall.b.y} commit={(v) => edit((w) => (w.b.y = v))} />
</section>

<section class="flex flex-col gap-2 text-sm">
  {#if openings.length > 0}
    <p class="text-xs text-slate-500">
      Deleting this wall also deletes {openings.map((o) => o.label).join(', ')}.
    </p>
  {/if}
  <button
    class="rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50"
    onclick={() => editor.removeSelected()}
  >
    Delete wall
  </button>
</section>
