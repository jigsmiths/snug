<script lang="ts">
  import { fittingPoint } from '../geometry/fittings'
  import { FITTING_CODES, fittingName } from '../model/fittings'
  import type { Fitting, Floor, SwitchLink } from '../model/types'
  import type { Selection, Tool } from '../state/editor.svelte'
  import type { PxPerMm } from '../state/viewport.svelte'

  interface Props {
    floor: Floor
    switching: SwitchLink[]
    selection: Selection
    tool: Tool
    zoom: PxPerMm
  }

  let { floor, switching, selection, tool, zoom }: Props = $props()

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

  const inFocus = $derived(
    tool.kind === 'choose-lights'
      ? [tool.switchId]
      : selection.kind === 'fitting'
        ? [selection.id]
        : [],
  )

  const wires = $derived(
    switching.flatMap((link) => {
      const from = placed.find((p) => p.fitting.id === link.switchId)
      const to = placed.find((p) => p.fitting.id === link.lightId)
      if (!from || !to) return []
      const focused = inFocus.includes(link.switchId) || inFocus.includes(link.lightId)
      return [{ link, from: from.at, to: to.at, focused }]
    }),
  )

  const beingChosen = (fitting: Fitting): boolean =>
    tool.kind === 'choose-lights' &&
    switching.some((l) => l.switchId === tool.switchId && l.lightId === fitting.id)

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
  {#each wires as { link, from, to, focused } (`${link.switchId} ${link.lightId}`)}
    <line
      data-wire
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
      class={['pointer-events-none', focused ? 'stroke-violet-600' : 'stroke-violet-300']}
      stroke-width={focused ? 2 : 1}
      stroke-dasharray="4 3"
      vector-effect="non-scaling-stroke"
    />
  {/each}
  {#each placed as { fitting, at } (fitting.id)}
    {const chosen = $derived(
      (selection.kind === 'fitting' && selection.id === fitting.id) || beingChosen(fitting),
    )}
    <g
      data-fitting={fitting.id}
      class={[fitting.locked ? 'cursor-pointer' : 'cursor-move', COLOUR[fitting.kind]]}
    >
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
