<script lang="ts">
  import type { Floor } from '../model/types'

  interface Props {
    floor: Floor
  }

  let { floor }: Props = $props()
</script>

{#each floor.rooms as room (room.id)}
  <text
    x={room.at.x}
    y={room.at.y}
    font-size="150"
    text-anchor="middle"
    class="pointer-events-none fill-slate-400 font-semibold tracking-wide uppercase"
  >
    {room.name}
    <tspan x={room.at.x} dy="190" class="font-normal normal-case">{room.note}</tspan>
  </text>
{/each}
