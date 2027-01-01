<script lang="ts">
  import { edgeLengths } from '../geometry/site'
  import { polygonArea } from '../geometry/vec'
  import { SITE_KIND_NAMES } from '../model/plan'
  import type { SiteFeature } from '../model/types'

  interface Props {
    feature: SiteFeature
  }

  let { feature }: Props = $props()

  const MM2_PER_M2 = 1_000_000

  const lengths = $derived(edgeLengths(feature))
  const area = $derived(
    feature.geometry.kind === 'polygon' ? polygonArea(feature.geometry.points) / MM2_PER_M2 : 0,
  )
</script>

<section class="flex flex-col gap-2">
  <h2 class="font-medium">{feature.name}</h2>
  <p class="text-sm text-slate-500">{SITE_KIND_NAMES[feature.kind]}</p>
  {#if feature.dimensions === 'scaled'}
    <p class="rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
      Measured off the drawing, not a figured dimension. Check it before relying on it.
    </p>
  {/if}
</section>

{#if lengths.length > 0}
  <section class="flex flex-col gap-1 text-sm">
    <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Sides</h2>
    {#each lengths as side, i (i)}
      <p class="flex justify-between tabular-nums">
        <span class="text-slate-600">Side {i + 1}</span>
        <span>{Math.round(side)} mm</span>
      </p>
    {/each}
    <p class="flex justify-between border-t border-slate-200 pt-1 tabular-nums">
      <span class="text-slate-600">Area</span>
      <span>{area.toFixed(1)} m²</span>
    </p>
  </section>
{/if}

<p class="text-xs text-slate-500">
  Site features come from the plan file and can't be edited here. Import site replaces them.
</p>
