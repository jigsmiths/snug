<script lang="ts">
  import { fittingPoint } from '../geometry/fittings'
  import { FITTING_CODES, fittingName } from '../model/fittings'
  import type { Fitting, Floor } from '../model/types'
  import type { Selection } from '../state/editor.svelte'
  import type { PxPerMm } from '../state/viewport.svelte'

  interface Props {
    floor: Floor
    selection: Selection
    zoom: PxPerMm
  }

  let { floor, selection, zoom }: Props = $props()

  const RADIUS_PX = 8
  const TOUCH_RADIUS_PX = 20
  /** How far off the wall face a symbol is drawn, so it sits in the room it serves. */
  const STANDOFF_PX = 11

  const placed = $derived(
    floor.fittings.flatMap((fitting) => {
      const at = fittingPoint(floor, fitting, STANDOFF_PX / zoom)
      return at ? [{ fitting, at }] : []
    }),
  )

  function describe(fitting: Fitting): string {
    const name = fittingName(fitting)
    return fitting.mount.kind === 'wall' ? `${name} at ${fitting.mount.height} mm` : name
  }

  const COLOUR: Record<Fitting['kind'], string> = {
    socket: 'stroke-emerald-600 fill-emerald-700',
    'double-socket': 'stroke-emerald-600 fill-emerald-700',
    switch: 'stroke-violet-600 fill-violet-700',
    tv: 'stroke-sky-600 fill-sky-700',
    data: 'stroke-sky-600 fill-sky-700',
    light: 'stroke-amber-500 fill-amber-600',
    'distribution-board': 'stroke-rose-600 fill-rose-700',
    'extractor-fan': 'stroke-teal-600 fill-teal-700',
  }
</script>

<g>
  {#each placed as { fitting, at } (fitting.id)}
    {const chosen = $derived(selection.kind === 'fitting' && selection.id === fitting.id)}
    <g data-fitting={fitting.id} class={['cursor-pointer', COLOUR[fitting.kind]]}>
      <title>{describe(fitting)}</title>
      <circle
        cx={at.x}
        cy={at.y}
        r={TOUCH_RADIUS_PX / zoom}
        class="pointer-events-none fill-transparent stroke-none pointer-coarse:pointer-events-auto"
      />
      <circle
        cx={at.x}
        cy={at.y}
        r={RADIUS_PX / zoom}
        class={chosen ? 'fill-blue-100 stroke-blue-600' : 'fill-white'}
        stroke-width={chosen ? 2.5 : 1.5}
        vector-effect="non-scaling-stroke"
      />
      <text
        x={at.x}
        y={at.y}
        font-size={9 / zoom}
        text-anchor="middle"
        dominant-baseline="central"
        stroke="none"
        class="pointer-events-none font-semibold"
      >
        {FITTING_CODES[fitting.kind]}
      </text>
    </g>
  {/each}
</g>
