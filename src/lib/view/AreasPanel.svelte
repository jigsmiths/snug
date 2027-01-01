<script lang="ts">
  import { floorAreas, squareMetres, type Space, type SquareMm } from '../geometry/areas'
  import type { Floor, Plan } from '../model/types'
  import type { Display } from '../state/viewport.svelte'

  interface Props {
    plan: Plan
    floor: Floor
    display: Display
  }

  let { plan, floor, display }: Props = $props()

  const here = $derived(floorAreas(floor, plan.stairs))
  const everyFloor = $derived(plan.floors.map((f) => floorAreas(f, plan.stairs)))

  const names = (space: Space): string => space.rooms.map((room) => room.name).join(' + ')
  const drawingNotes = (space: Space): string =>
    space.rooms
      .map((room) => room.note)
      .filter((note) => note !== '')
      .join(' + ')

  const counted = (space: Space): boolean => !display.spacesLeftOutOfTotal.has(space.id)

  function countOrLeaveOut(space: Space) {
    if (counted(space)) display.spacesLeftOutOfTotal.add(space.id)
    else display.spacesLeftOutOfTotal.delete(space.id)
  }

  const roomTotal = (spaces: Space[]): SquareMm =>
    spaces.reduce(
      (total, space) =>
        space.measure.kind === 'enclosed' && counted(space) ? total + space.measure.area : total,
      0,
    )

  const houseRooms = $derived(roomTotal(everyFloor.flatMap((f) => f.spaces)))
  const houseFootprint = $derived(everyFloor.reduce((total, f) => total + f.footprint, 0))
</script>

<section class="flex flex-col gap-2 text-sm">
  <h2 class="text-xs font-semibold tracking-wide text-slate-500 uppercase">Areas</h2>
  {#each here.spaces as space (space.id)}
    {const notes = $derived(drawingNotes(space))}
    {#if space.measure.kind === 'enclosed'}
      <label class="flex items-start gap-2">
        <input
          type="checkbox"
          class="mt-1"
          checked={counted(space)}
          onchange={() => countOrLeaveOut(space)}
        />
        <span class="flex-1">
          {names(space)}
          {#if notes !== ''}
            <span class="block text-xs text-slate-500">Drawing: {notes}</span>
          {/if}
        </span>
        <span class="tabular-nums">{squareMetres(space.measure.area)}</span>
      </label>
    {:else}
      <p class="flex justify-between gap-2 text-slate-500">
        <span>{names(space)}</span>
        <span class="text-xs">
          {space.measure.kind === 'open' ? 'not walled in' : 'name is inside a wall'}
        </span>
      </p>
    {/if}
  {:else}
    <p class="text-slate-500">This floor has no room names.</p>
  {/each}

  <p class="flex justify-between border-t border-slate-200 pt-1 tabular-nums">
    <span class="text-slate-600">Ticked rooms</span>
    <span>{squareMetres(roomTotal(here.spaces))}</span>
  </p>
  <p class="flex justify-between tabular-nums">
    <span class="text-slate-600">Footprint with walls</span>
    <span>{squareMetres(here.footprint)}</span>
  </p>
  {#if plan.floors.length > 1}
    <p class="flex justify-between border-t border-slate-200 pt-1 tabular-nums">
      <span class="text-slate-600">Ticked rooms, all floors</span>
      <span>{squareMetres(houseRooms)}</span>
    </p>
    <p class="flex justify-between tabular-nums">
      <span class="text-slate-600">Footprint, all floors</span>
      <span>{squareMetres(houseFootprint)}</span>
    </p>
  {/if}
  {#if here.angledWallsLeftOut > 0}
    <p class="rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
      {here.angledWallsLeftOut} angled {here.angledWallsLeftOut === 1 ? 'wall is' : 'walls are'} left
      out, so rooms beside them may read as not walled in.
    </p>
  {/if}
  {#if here.angledStairsLeftOut > 0}
    <p class="rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
      The opening of an angled stair is not taken out of this floor.
    </p>
  {/if}
  <p class="text-xs text-slate-500">
    Rooms are measured between wall faces. Untick a room, such as the garage, to leave it out of the
    totals.
  </p>
</section>
