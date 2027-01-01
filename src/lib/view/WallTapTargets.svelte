<script lang="ts">
  import { solidSpans, wallFrame, wallPoint } from '../geometry/walls'
  import type { Floor, Wall } from '../model/types'

  interface Props {
    floor: Floor
  }

  let { floor }: Props = $props()

  const WIDTH_PX = 40

  function centreLine(wall: Wall, from: number, to: number) {
    const frame = wallFrame(wall)
    return { from: wallPoint(frame, from, 0), to: wallPoint(frame, to, 0) }
  }

  const wallTargets = $derived(
    floor.walls.flatMap((wall) =>
      solidSpans(wall, floor.openings).map(([from, to]) => ({
        key: `${wall.id} ${from}`,
        wallId: wall.id,
        line: centreLine(wall, from, to),
      })),
    ),
  )

  const openingTargets = $derived(
    floor.openings.flatMap((opening) => {
      const wall = floor.walls.find((w) => w.id === opening.wallId)
      if (!wall) return []
      const line = centreLine(wall, opening.offset, opening.offset + opening.width)
      return [{ openingId: opening.id, line }]
    }),
  )
</script>

<g
  class="pointer-events-none fill-none stroke-transparent pointer-coarse:pointer-events-auto"
  stroke-width={WIDTH_PX}
>
  {#each wallTargets as target (target.key)}
    <line
      data-wall={target.wallId}
      x1={target.line.from.x}
      y1={target.line.from.y}
      x2={target.line.to.x}
      y2={target.line.to.y}
      vector-effect="non-scaling-stroke"
    />
  {/each}
  {#each openingTargets as target (target.openingId)}
    <line
      data-opening={target.openingId}
      x1={target.line.from.x}
      y1={target.line.from.y}
      x2={target.line.to.x}
      y2={target.line.to.y}
      vector-effect="non-scaling-stroke"
    />
  {/each}
</g>
