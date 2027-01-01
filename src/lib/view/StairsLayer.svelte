<script lang="ts">
  import { stairArrow, stairTreads, stairVoid } from '../geometry/stairs'
  import type { Floor, Plan } from '../model/types'
  import type { PxPerMm } from '../state/viewport.svelte'
  import { midpoint, points } from './svg'

  interface Props {
    plan: Plan
    floor: Floor
    zoom: PxPerMm
  }

  let { plan, floor, zoom }: Props = $props()

  const stairs = $derived(
    plan.stairs.filter((s) => s.lowerFloorId === floor.id || s.upperFloorId === floor.id),
  )
</script>

<g class="pointer-events-none">
  {#each stairs as stair (stair.id)}
    {const [foot, top] = $derived(stairArrow(stair))}
    {const label = $derived(midpoint(foot, top))}
    {const upper = $derived(stair.upperFloorId === floor.id)}
    {#if upper}
      <polygon
        points={points(stairVoid(stair))}
        class="fill-slate-200/60 stroke-slate-400"
        stroke-dasharray="6 4"
        vector-effect="non-scaling-stroke"
      />
    {/if}
    {#each stairTreads(stair) as tread, i (i)}
      <polygon
        points={points(tread.polygon)}
        class="fill-white stroke-slate-400"
        vector-effect="non-scaling-stroke"
      />
    {/each}
    <line
      x1={foot.x}
      y1={foot.y}
      x2={top.x}
      y2={top.y}
      class="stroke-slate-500"
      vector-effect="non-scaling-stroke"
    />
    <circle cx={foot.x} cy={foot.y} r={4 / zoom} class="fill-slate-500" />
    <text
      x={label.x}
      y={label.y}
      font-size={11 / zoom}
      text-anchor="middle"
      dominant-baseline="central"
      class="fill-slate-600 stroke-white font-medium"
      stroke-width={3 / zoom}
      paint-order="stroke"
    >
      {upper ? 'Down' : 'Up'}, {stair.risers} risers
    </text>
  {/each}
</g>
