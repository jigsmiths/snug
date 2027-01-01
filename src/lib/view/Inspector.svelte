<script lang="ts">
  import { findConflicts } from '../geometry/conflicts'
  import { groupBox } from '../geometry/group'
  import { shapeSize } from '../geometry/shapes'
  import { wallFrame } from '../geometry/walls'
  import { fittingName } from '../model/fittings'
  import { APP_VERSION } from '../version'
  import { OPENING_NAMES } from '../model/openings'
  import { convertShape } from '../model/presets'
  import type { Category, Item, Shape } from '../model/types'
  import type { Editor } from '../state/editor.svelte'
  import type { Display } from '../state/viewport.svelte'
  import AreasPanel from './AreasPanel.svelte'
  import FittingPanel from './FittingPanel.svelte'
  import NumberField from './NumberField.svelte'
  import OpeningPanel from './OpeningPanel.svelte'
  import SitePanel from './SitePanel.svelte'
  import WallPanel from './WallPanel.svelte'

  interface Props {
    editor: Editor
    display: Display
  }

  let { editor, display }: Props = $props()

  const item = $derived(editor.selectedItem)
  const group = $derived(editor.selectedItems.length > 1 ? editor.selectedItems : [])
  const groupSize = $derived.by(() => {
    const box = groupBox(group)
    return { width: box.maxX - box.minX, depth: box.maxY - box.minY }
  })
  let sheetOpen = $state(false)

  const millimetres = (size: { width: number; depth: number }): string =>
    `${Math.round(size.width)} × ${Math.round(size.depth)} mm`

  const summary = $derived.by(() => {
    if (item) return `${item.name}, ${millimetres(shapeSize(item.shape))}`
    if (group.length > 0) return `${group.length} items, ${millimetres(groupSize)}`
    if (editor.selectedWall) {
      return `Wall, ${Math.round(wallFrame(editor.selectedWall).length)} mm long`
    }
    if (editor.selectedOpening) {
      const opening = editor.selectedOpening
      return `${OPENING_NAMES[opening.kind]} ${opening.label}, ${Math.round(opening.width)} mm wide`
    }
    if (editor.selectedFitting) return fittingName(editor.selectedFitting)
    if (editor.selectedSiteFeature) return editor.selectedSiteFeature.name
    return editor.floor.name
  })

  const conflicts = $derived(findConflicts(editor.plan, editor.floor))
  const floorIssues = $derived(
    editor.floor.items
      .filter((i) => conflicts.has(i.id))
      .map((i) => ({ item: i, found: conflicts.get(i.id)! })),
  )

  const SHAPE_NAMES: Record<Shape['kind'], string> = {
    rect: 'Rectangle',
    ellipse: 'Round',
    l: 'L shape',
    u: 'C shape',
  }

  const CATEGORY_NAMES: Record<Category, string> = {
    furniture: 'Furniture',
    builtin: 'Built-in',
    appliance: 'Appliance',
    fixture: 'Fixture',
    rug: 'Rug',
  }

  const SHAPE_FIELDS: Record<Shape['kind'], [string, string][]> = {
    rect: [
      ['width', 'Width'],
      ['depth', 'Depth'],
    ],
    ellipse: [
      ['width', 'Width'],
      ['depth', 'Depth'],
    ],
    l: [
      ['width', 'Width'],
      ['depth', 'Depth'],
      ['backDepth', 'Back depth'],
      ['armWidth', 'Arm width'],
    ],
    u: [
      ['width', 'Width'],
      ['backDepth', 'Back depth'],
      ['armWidth', 'Arm width'],
      ['leftArm', 'Left arm length'],
      ['rightArm', 'Right arm length'],
    ],
  }

  const edit = (target: Item, apply: (item: Item) => void) => editor.change(() => apply(target))

  const dimension = (shape: Shape, key: string): number =>
    (shape as unknown as Record<string, number>)[key]

  function setDimension(target: Item, key: string, value: number) {
    edit(target, (i) => {
      ;(i.shape as unknown as Record<string, number>)[key] = value
    })
  }
</script>

<aside
  class="flex max-h-3/5 shrink-0 flex-col border-t border-slate-200 bg-white md:h-full md:max-h-none md:w-80 md:border-t-0 md:border-l"
>
  <button
    class="flex shrink-0 items-center justify-between gap-3 px-4 py-3 text-sm md:hidden"
    aria-expanded={sheetOpen}
    aria-controls="inspector-panels"
    onclick={() => (sheetOpen = !sheetOpen)}
  >
    <span class="truncate font-medium">{summary}</span>
    <span class="shrink-0 text-slate-500">{sheetOpen ? 'Hide' : 'Details'}</span>
  </button>
  <div
    id="inspector-panels"
    class={[
      sheetOpen ? 'flex' : 'hidden',
      'min-h-0 flex-col gap-4 overflow-y-auto p-4 md:flex md:h-full',
    ]}
  >
    {#if item}
      {const locked = $derived(item.locked)}
      <section class="flex flex-col gap-2">
        <input
          class="rounded border border-slate-300 px-2 py-1 font-medium disabled:bg-slate-100"
          value={item.name}
          disabled={locked}
          aria-label="Name"
          onchange={(e) => edit(item, (i) => (i.name = e.currentTarget.value))}
        />
        <div class="flex gap-2 text-sm">
          <select
            class="flex-1 rounded border border-slate-300 px-2 py-1 disabled:bg-slate-100"
            value={item.shape.kind}
            disabled={locked}
            aria-label="Shape"
            onchange={(e) =>
              edit(
                item,
                (i) => (i.shape = convertShape(i.shape, e.currentTarget.value as Shape['kind'])),
              )}
          >
            {#each Object.entries(SHAPE_NAMES) as [kind, name] (kind)}
              <option value={kind}>{name}</option>
            {/each}
          </select>
          <select
            class="flex-1 rounded border border-slate-300 px-2 py-1 disabled:bg-slate-100"
            value={item.category}
            disabled={locked}
            aria-label="Category"
            onchange={(e) => edit(item, (i) => (i.category = e.currentTarget.value as Category))}
          >
            {#each Object.entries(CATEGORY_NAMES) as [category, name] (category)}
              <option value={category}>{name}</option>
            {/each}
          </select>
        </div>
        {#if item.dimensions === 'scaled'}
          <p class="rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
            Size measured off the drawing, not a figured dimension. Check it before relying on it.
          </p>
        {/if}
      </section>

      {#if conflicts.has(item.id)}
        <ul class="flex flex-col gap-1 text-sm">
          {#each conflicts.get(item.id)! as conflict, i (i)}
            <li
              class={conflict.severity === 'blocked'
                ? 'rounded bg-red-50 px-2 py-1 text-red-800'
                : 'rounded bg-amber-50 px-2 py-1 text-amber-800'}
            >
              {conflict.message}
            </li>
          {/each}
        </ul>
      {/if}

      <section class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Size</h2>
        {#each SHAPE_FIELDS[item.shape.kind] as [key, label] (key)}
          <NumberField
            {label}
            value={dimension(item.shape, key)}
            min={10}
            disabled={locked}
            commit={(v) => setDimension(item, key, v)}
          />
        {/each}
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Height</h2>
        <NumberField
          label="Bottom above floor"
          value={item.bottom}
          min={0}
          disabled={locked}
          commit={(v) => edit(item, (i) => (i.bottom = v))}
        />
        <NumberField
          label="Top above floor"
          value={item.top}
          min={0}
          disabled={locked}
          commit={(v) => edit(item, (i) => (i.top = v))}
        />
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Position</h2>
        <NumberField
          label="Centre X"
          value={item.center.x}
          disabled={locked}
          commit={(v) => edit(item, (i) => (i.center.x = v))}
        />
        <NumberField
          label="Centre Y"
          value={item.center.y}
          disabled={locked}
          commit={(v) => edit(item, (i) => (i.center.y = v))}
        />
        <NumberField
          label="Rotation"
          value={item.rotation}
          step={15}
          unit="°"
          disabled={locked}
          commit={(v) => edit(item, (i) => (i.rotation = ((v % 360) + 360) % 360))}
        />
        <div class="flex gap-2 text-sm">
          <button
            class="flex-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 disabled:opacity-50"
            disabled={locked}
            onclick={() => edit(item, (i) => (i.rotation = (i.rotation + 90) % 360))}
          >
            Rotate 90°
          </button>
          <button
            class="flex-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-100 disabled:opacity-50"
            disabled={locked}
            onclick={() => edit(item, (i) => (i.flipped = !i.flipped))}
          >
            Flip
          </button>
        </div>
      </section>

      <section class="flex flex-col gap-2 text-sm">
        <label class="flex items-center gap-2">
          <input
            type="checkbox"
            checked={item.locked}
            onchange={(e) => edit(item, (i) => (i.locked = e.currentTarget.checked))}
          />
          Locked in place
        </label>
        <div class="flex gap-2">
          <button
            class="flex-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-100"
            onclick={() => editor.duplicateSelected()}
          >
            Duplicate
          </button>
          <button
            class="flex-1 rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50 disabled:opacity-50"
            disabled={locked}
            onclick={() => editor.removeSelected()}
          >
            Delete
          </button>
        </div>
      </section>
    {:else if group.length > 0}
      <section class="flex flex-col gap-2 text-sm">
        <h2 class="font-medium">{group.length} items selected</h2>
        <p class="text-slate-600">{[...new Set(group.map((i) => i.name))].join(', ')}</p>
        <p class="flex justify-between tabular-nums">
          <span class="text-slate-600">Together</span>
          <span>{Math.round(groupSize.width)} × {Math.round(groupSize.depth)} mm</span>
        </p>
        <p class="text-xs text-slate-500">
          Drag any of them to move them all. R turns the group, arrows nudge it. Shift-click an item
          to add it or take it out.
        </p>
        <div class="flex gap-2">
          <button
            class="flex-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-100"
            onclick={() => editor.duplicateSelected()}
          >
            Duplicate
          </button>
          <button
            class="flex-1 rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50"
            onclick={() => editor.removeSelected()}
          >
            Delete
          </button>
        </div>
      </section>
    {:else if editor.selectedWall}
      <WallPanel {editor} wall={editor.selectedWall} />
    {:else if editor.selectedOpening}
      <OpeningPanel {editor} opening={editor.selectedOpening} />
    {:else if editor.selectedFitting}
      <FittingPanel {editor} fitting={editor.selectedFitting} />
    {:else if editor.selectedSiteFeature}
      <SitePanel feature={editor.selectedSiteFeature} />
    {:else if editor.tool.kind === 'choose-lights'}
      <section class="flex flex-col gap-2 text-sm">
        <p>Choosing lights for a switch on another floor. Click lights to add or remove them.</p>
        <button
          class="rounded border border-slate-800 bg-slate-800 px-2 py-1 text-white"
          onclick={() => (editor.tool = { kind: 'select' })}
        >
          Done
        </button>
      </section>
    {:else}
      <section class="flex flex-col gap-2 text-sm text-slate-600">
        <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {editor.floor.name}
        </h2>
        <p>
          Select furniture, a wall, a door or a window to see and edit its dimensions. Drag
          furniture to move it.
        </p>
        <p class="text-xs text-slate-500">
          Scroll to pan, pinch or Ctrl + scroll to zoom. R rotates, F flips, arrow keys nudge, Alt
          turns snapping off while dragging.
        </p>
      </section>

      <section class="flex flex-col gap-2 text-sm">
        <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Show</h2>
        {#each Object.entries(CATEGORY_NAMES) as [category, name] (category)}
          <label class="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!display.hidden.has(category as Category)}
              onchange={() => display.toggle(category as Category)}
            />
            {name}
          </label>
        {/each}
        <label class="flex items-center gap-2">
          <input type="checkbox" bind:checked={display.roomLabels} />
          Room names
        </label>
        <label class="flex items-center gap-2">
          <input type="checkbox" bind:checked={display.fittings} />
          Sockets and switches
        </label>
        {#if editor.plan.site.length > 0}
          <label class="flex items-center gap-2">
            <input type="checkbox" bind:checked={display.site} />
            Site lines and paving
          </label>
        {/if}
        <label class="flex items-center gap-2">
          <input type="checkbox" bind:checked={display.otherFloor} />
          Walls of the other floor
        </label>
        {#if editor.floor.overlays.length > 0}
          <label class="flex items-center gap-2">
            <input type="checkbox" bind:checked={display.overlay} />
            Original drawing
          </label>
        {/if}
      </section>

      <AreasPanel plan={editor.plan} floor={editor.floor} {display} />

      <section class="flex flex-col gap-2 text-sm">
        <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Problems on this floor
        </h2>
        {#each floorIssues as issue (issue.item.id)}
          <button
            class="rounded border border-slate-200 px-2 py-1 text-left hover:bg-slate-50"
            onclick={() => editor.select(issue.item.id)}
          >
            <span class="font-medium">{issue.item.name}</span>
            <span class="block text-xs text-slate-500">
              {issue.found.map((c) => c.message).join(', ')}
            </span>
          </button>
        {:else}
          <p class="text-slate-500">Nothing overlaps.</p>
        {/each}
      </section>

      <p class="text-xs text-slate-400">snug {APP_VERSION}</p>
    {/if}
  </div>
</aside>
