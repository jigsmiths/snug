<script lang="ts">
  import { siteOn } from '../geometry/site'
  import type { Floor, Plan, SiteKind } from '../model/types'
  import type { Selection } from '../state/editor.svelte'
  import type { PxPerMm } from '../state/viewport.svelte'
  import { points } from './svg'

  interface Props {
    plan: Plan
    floor: Floor
    selection: Selection
    zoom: PxPerMm
  }

  let { plan, floor, selection, zoom }: Props = $props()

  const DRAW_ORDER: SiteKind[] = [
    'paving',
    'boundary',
    'building-line',
    'pergola',
    'post',
    'service',
  ]
  const OUTLINE_ONLY = new Set<SiteKind>(['boundary', 'building-line'])
  const OUTLINE_HIT_WIDTH_PX = 12
  const SERVICE_RADIUS_PX = 5
  const SERVICE_LABEL_MIN_ZOOM: PxPerMm = 0.05

  const STYLE: Record<SiteKind, { shape: string; dash: string; width: number }> = {
    paving: { shape: 'fill-stone-200/50 stroke-stone-300', dash: '', width: 1 },
    boundary: { shape: 'fill-none stroke-red-500', dash: '10 6', width: 2 },
    'building-line': { shape: 'fill-none stroke-violet-500', dash: '8 5', width: 1.5 },
    pergola: { shape: 'fill-slate-400/10 stroke-slate-500', dash: '4 4', width: 1 },
    post: { shape: 'fill-slate-600 stroke-slate-700', dash: '', width: 1 },
    service: { shape: 'fill-orange-100 stroke-orange-500', dash: '', width: 1.5 },
  }

  const features = $derived(
    siteOn(plan, floor).toSorted((a, b) => DRAW_ORDER.indexOf(a.kind) - DRAW_ORDER.indexOf(b.kind)),
  )
  const chosen = (id: string) => selection.kind === 'site' && selection.id === id
</script>

<g>
  {#each features as feature (feature.id)}
    {const style = $derived(STYLE[feature.kind])}
    {const geometry = $derived(feature.geometry)}
    <g data-site={feature.id} class="cursor-pointer">
      <title>{feature.name}</title>
      {#if geometry.kind === 'polygon'}
        <polygon
          points={points(geometry.points)}
          class={chosen(feature.id) ? 'fill-blue-500/15 stroke-blue-600' : style.shape}
          stroke-dasharray={style.dash}
          stroke-width={chosen(feature.id) ? 2.5 : style.width}
          vector-effect="non-scaling-stroke"
        />
        {#if OUTLINE_ONLY.has(feature.kind)}
          <polygon
            points={points(geometry.points)}
            class="fill-none stroke-transparent"
            stroke-width={OUTLINE_HIT_WIDTH_PX}
            pointer-events="stroke"
            vector-effect="non-scaling-stroke"
          />
        {/if}
      {:else}
        <circle
          cx={geometry.at.x}
          cy={geometry.at.y}
          r={SERVICE_RADIUS_PX / zoom}
          class={chosen(feature.id) ? 'fill-blue-100 stroke-blue-600' : style.shape}
          stroke-width={style.width}
          vector-effect="non-scaling-stroke"
        />
        {#if zoom >= SERVICE_LABEL_MIN_ZOOM}
          <text
            x={geometry.at.x + (SERVICE_RADIUS_PX + 4) / zoom}
            y={geometry.at.y}
            font-size={9 / zoom}
            dominant-baseline="central"
            class="pointer-events-none fill-orange-700"
          >
            {feature.name}
          </text>
        {/if}
      {/if}
    </g>
  {/each}
</g>
