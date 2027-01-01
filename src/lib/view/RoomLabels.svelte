<script lang="ts">
  import { areaByFirstRoom, floorAreas, squareMetres } from '../geometry/areas'
  import type { Floor, Stair } from '../model/types'

  interface Props {
    floor: Floor
    stairs: Stair[]
  }

  let { floor, stairs }: Props = $props()

  const areas = $derived(areaByFirstRoom(floorAreas(floor, stairs)))
</script>

{#each floor.rooms as room (room.id)}
  {const area = $derived(areas.get(room.id))}
  <text
    x={room.at.x}
    y={room.at.y}
    font-size="150"
    text-anchor="middle"
    class="pointer-events-none fill-slate-400 font-semibold tracking-wide uppercase"
  >
    {room.name}
    {#if area !== undefined}
      <tspan x={room.at.x} dy="190" class="font-normal normal-case">{squareMetres(area)}</tspan>
    {/if}
  </text>
{/each}
