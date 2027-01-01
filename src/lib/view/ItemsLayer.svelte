<script lang="ts">
  import type { Conflict } from '../geometry/conflicts'
  import { itemOutline, shapeSize } from '../geometry/shapes'
  import { boxOf } from '../geometry/vec'
  import type { Category, Floor, Item, Point } from '../model/types'
  import type { Display, PxPerMm } from '../state/viewport.svelte'
  import { points } from './svg'

  interface Props {
    floor: Floor
    display: Display
    zoom: PxPerMm
    conflicts: Map<string, Conflict[]>
    sizes: boolean
  }

  let { floor, display, zoom, conflicts, sizes }: Props = $props()

  const DRAW_ORDER: Category[] = ['rug', 'builtin', 'appliance', 'fixture', 'furniture']
  const NAME_SIZE_PX = 11
  const SIZE_SIZE_PX = 9
  const LINE_HEIGHT_PX = 13
  const CHARACTER_WIDTH_PX = 6.5

  const FILL: Record<Category, string> = {
    rug: 'fill-amber-100/70 stroke-amber-300',
    builtin: 'fill-stone-200 stroke-stone-400',
    appliance: 'fill-slate-100 stroke-slate-400',
    fixture: 'fill-white stroke-slate-400',
    furniture: 'fill-sky-100 stroke-sky-500',
  }

  const drawn = $derived(
    floor.items
      .filter((item) => !display.hidden.has(item.category))
      .toSorted((a, b) => DRAW_ORDER.indexOf(a.category) - DRAW_ORDER.indexOf(b.category)),
  )

  function fill(item: Item): string {
    const found = conflicts.get(item.id) ?? []
    if (found.some((c) => c.severity === 'blocked')) return 'fill-red-200/80 stroke-red-600'
    if (found.length > 0) return 'fill-amber-200/80 stroke-amber-600'
    return FILL[item.category]
  }

  function sizeOf(item: Item): string {
    const { width, depth } = shapeSize(item.shape)
    return `${Math.round(width)} × ${Math.round(depth)}`
  }

  function fits(text: string, lines: number, outline: Point[]): boolean {
    const box = boxOf(outline)
    const widthPx = (box.maxX - box.minX) * zoom
    const heightPx = (box.maxY - box.minY) * zoom
    return heightPx > lines * LINE_HEIGHT_PX + 9 && widthPx > text.length * CHARACTER_WIDTH_PX
  }
</script>

{#each drawn as item (item.id)}
  {const outline = $derived(itemOutline(item))}
  {const size = $derived(sizeOf(item))}
  {const withSize = $derived(sizes && fits(size, 2, outline) && fits(item.name, 2, outline))}
  <g data-item={item.id} class={item.locked ? '' : 'cursor-move'}>
    <polygon points={points(outline)} class={fill(item)} vector-effect="non-scaling-stroke" />
    {#if withSize}
      <text
        x={item.center.x}
        y={item.center.y - LINE_HEIGHT_PX / 2 / zoom}
        font-size={NAME_SIZE_PX / zoom}
        text-anchor="middle"
        dominant-baseline="central"
        class="pointer-events-none fill-slate-700"
      >
        {item.name}
        <tspan
          x={item.center.x}
          dy={LINE_HEIGHT_PX / zoom}
          font-size={SIZE_SIZE_PX / zoom}
          class="fill-slate-500"
        >
          {size}
        </tspan>
      </text>
    {:else if fits(sizes ? size : item.name, 1, outline)}
      <text
        x={item.center.x}
        y={item.center.y}
        font-size={(sizes ? SIZE_SIZE_PX : NAME_SIZE_PX) / zoom}
        text-anchor="middle"
        dominant-baseline="central"
        class="pointer-events-none fill-slate-700"
      >
        {sizes ? size : item.name}
      </text>
    {/if}
  </g>
{/each}
