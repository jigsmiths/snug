<script lang="ts">
  import { doorSwing, foldingZigzag } from '../geometry/swing'
  import { openingSlice, solidSpans, wallFrame, wallPoint, wallSlice } from '../geometry/walls'
  import type { Floor, Opening, Wall } from '../model/types'
  import type { Selection } from '../state/editor.svelte'
  import type { PxPerMm } from '../state/viewport.svelte'
  import { points } from './svg'

  interface Props {
    floor: Floor
    ghost?: boolean
    selection?: Selection
    zoom?: PxPerMm
  }

  let { floor, ghost = false, selection = { kind: 'none' }, zoom = 1 }: Props = $props()

  const selectedWall = $derived(
    selection.kind === 'wall' ? floor.walls.find((w) => w.id === selection.id) : undefined,
  )
  const selectedOpening = $derived(
    selection.kind === 'opening' ? floor.openings.find((o) => o.id === selection.id) : undefined,
  )

  function sideLengths(wall: Wall, opening: Opening) {
    const frame = wallFrame(wall)
    const end = opening.offset + opening.width
    return [
      { length: opening.offset, at: wallPoint(frame, opening.offset / 2, 0) },
      { length: frame.length - end, at: wallPoint(frame, (end + frame.length) / 2, 0) },
    ].filter((side) => side.length > 0)
  }

  const wallOf = (opening: Opening): Wall | undefined =>
    floor.walls.find((w) => w.id === opening.wallId)

  function describe(opening: Opening): string {
    const size = `${opening.label} ${opening.width} wide`
    return opening.kind === 'window' ? `${size}, sill at ${opening.sill}` : size
  }

  function faceLines(wall: Wall, opening: Opening) {
    const frame = wallFrame(wall)
    const end = opening.offset + opening.width
    return [-wall.thickness / 2, wall.thickness / 2].map((across) => ({
      from: wallPoint(frame, opening.offset, across),
      to: wallPoint(frame, end, across),
    }))
  }

  function centreLine(wall: Wall, opening: Opening) {
    const frame = wallFrame(wall)
    return {
      from: wallPoint(frame, opening.offset, 0),
      to: wallPoint(frame, opening.offset + opening.width, 0),
    }
  }
</script>

<g class={ghost ? 'pointer-events-none opacity-20' : 'pointer-events-none'}>
  {#each floor.walls as wall (wall.id)}
    {#each solidSpans(wall, floor.openings) as [from, to] (from)}
      <polygon
        points={points(wallSlice(wall, from, to))}
        data-wall={wall.id}
        class={[
          wall.role === 'perimeter'
            ? 'fill-rose-400'
            : wall.height.kind === 'low'
              ? 'fill-slate-400'
              : 'fill-slate-700',
          !ghost && 'pointer-events-auto',
        ]}
      />
    {/each}
  {/each}

  {#if !ghost}
    {#each floor.openings as opening (opening.id)}
      {const wall = $derived(wallOf(opening))}
      {#if wall}
        <g data-opening={opening.id}>
          <title>{describe(opening)}</title>
          {#if opening.kind === 'window'}
            {const line = $derived(centreLine(wall, opening))}
            <polygon
              points={points(openingSlice(wall, opening))}
              class="fill-sky-100 stroke-slate-500"
              vector-effect="non-scaling-stroke"
            />
            <line
              x1={line.from.x}
              y1={line.from.y}
              x2={line.to.x}
              y2={line.to.y}
              class="stroke-slate-500"
              vector-effect="non-scaling-stroke"
            />
          {:else if opening.kind === 'door'}
            {const swing = $derived(doorSwing(wall, opening))}
            <path
              d="M {swing.closedTip.x} {swing.closedTip
                .y} A {opening.width} {opening.width} 0 0 {swing.svgSweepFlag} {swing.openTip
                .x} {swing.openTip.y} L {swing.hinge.x} {swing.hinge.y} Z"
              class="fill-slate-500/5 stroke-slate-400"
              stroke-dasharray="4 3"
              vector-effect="non-scaling-stroke"
            />
            <line
              x1={swing.hinge.x}
              y1={swing.hinge.y}
              x2={swing.openTip.x}
              y2={swing.openTip.y}
              class="stroke-slate-700"
              stroke-width="2"
              vector-effect="non-scaling-stroke"
            />
          {:else if opening.kind === 'folding'}
            <polyline
              points={points(foldingZigzag(wall, opening))}
              class="fill-none stroke-slate-700"
              stroke-width="2"
              vector-effect="non-scaling-stroke"
            />
            {#each faceLines(wall, opening) as line (line.from.x + line.from.y)}
              <line
                x1={line.from.x}
                y1={line.from.y}
                x2={line.to.x}
                y2={line.to.y}
                class="stroke-slate-400"
                stroke-dasharray="4 3"
                vector-effect="non-scaling-stroke"
              />
            {/each}
          {:else}
            {#each opening.kind === 'garage' ? [centreLine(wall, opening)] : faceLines(wall, opening) as line (line.from.x + line.from.y)}
              <line
                x1={line.from.x}
                y1={line.from.y}
                x2={line.to.x}
                y2={line.to.y}
                class="stroke-slate-400"
                stroke-width={opening.kind === 'garage' ? 3 : 1}
                stroke-dasharray="6 4"
                vector-effect="non-scaling-stroke"
              />
            {/each}
          {/if}
          <polygon
            points={points(openingSlice(wall, opening))}
            class="pointer-events-auto cursor-pointer fill-transparent"
          />
        </g>
      {/if}
    {/each}

    {#if selectedWall}
      <polygon
        points={points(wallSlice(selectedWall, 0, wallFrame(selectedWall).length))}
        class="fill-blue-500/30 stroke-blue-600"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
    {/if}
    {#if selectedOpening}
      {const wall = $derived(wallOf(selectedOpening))}
      {#if wall}
        <polygon
          points={points(openingSlice(wall, selectedOpening))}
          class="fill-blue-500/20 stroke-blue-600"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
        {#each sideLengths(wall, selectedOpening) as side, i (i)}
          <text
            x={side.at.x}
            y={side.at.y}
            font-size={10 / zoom}
            text-anchor="middle"
            dominant-baseline="central"
            class="fill-blue-700 stroke-white font-medium"
            stroke-width={3 / zoom}
            paint-order="stroke"
          >
            {Math.round(side.length)}
          </text>
        {/each}
      {/if}
    {/if}
  {/if}
</g>
