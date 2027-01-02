<script lang="ts">
  import { findConflicts, obstaclesFor, structureSolids } from '../geometry/conflicts'
  import { clearances } from '../geometry/gaps'
  import { groupBox, itemsTouching, moveItems } from '../geometry/group'
  import { TOUCH_TOLERANCE_MM } from '../geometry/overlap'
  import { itemOutline } from '../geometry/shapes'
  import { EMPTY_PLAN_BOX, houseBox, siteBox } from '../geometry/site'
  import { snapToBoxes } from '../geometry/snap'
  import { boxOf, length, pointInPolygon, sub, type Box } from '../geometry/vec'
  import {
    wallCoordinates,
    nearestWall,
    openingOffset,
    snapPoint,
    squareTo,
    wallSlice,
    axisAlignedSnapLines,
  } from '../geometry/walls'
  import { defaultWidth, labelPrefix, newOpening, nextLabel } from '../model/openings'
  import { ceilingFitting, startsOnCeiling, wallFitting } from '../model/fittings'
  import { liveLinks } from '../model/switching'
  import { hasSite, newId } from '../model/plan'
  import type { Fitting, FittingKind, Item, Opening, Point, Wall } from '../model/types'
  import type { Editor, Selection, Tool } from '../state/editor.svelte'
  import type { Display, TwoFingers, Viewport } from '../state/viewport.svelte'
  import FittingsLayer from './FittingsLayer.svelte'
  import ItemsLayer from './ItemsLayer.svelte'
  import RoomLabels from './RoomLabels.svelte'
  import SiteLayer from './SiteLayer.svelte'
  import StairsLayer from './StairsLayer.svelte'
  import { midpoint, points } from './svg'
  import WallTapTargets from './WallTapTargets.svelte'
  import WallsLayer from './WallsLayer.svelte'

  interface Props {
    editor: Editor
    viewport: Viewport
    display: Display
  }

  let { editor, viewport, display }: Props = $props()

  const SNAP_DISTANCE_PX = 10
  const GRID_MM = 10
  const CLICK_SLOP_PX = 3
  const TOUCH_SLOP_PX = 10
  const LONG_PRESS_MS = 500
  const LONG_PRESS_BOX_HALF_SIDE_PX = 8
  const MIN_WALKWAY_MM = 600
  const SHORT_GAP_PX = 48
  const GAP_LABEL_SHIFT_PX = 22
  const NEW_WALL_THICKNESS_MM = 90
  const MIN_WALL_LENGTH_MM = 100
  const OPENING_REACH_PX = 12
  const TOUCH_OPENING_REACH_PX = 24

  type Gesture =
    | { kind: 'idle' }
    | { kind: 'pan'; lastX: number; lastY: number; travelled: number; tap: 'clears' | 'keeps' }
    | { kind: 'move'; id: string; grab: Point; downX: number; downY: number; started: boolean }
    | { kind: 'marquee'; start: Point }
    | { kind: 'slide'; id: string; grab: number; downX: number; downY: number; started: boolean }
    | { kind: 'draw'; start: Point }
    | { kind: 'fitting'; id: string; downX: number; downY: number; started: boolean }
    | { kind: 'pinch'; first: Finger; second: Finger }

  interface Finger {
    pointerId: number
    at: Point
  }

  type Draft = { kind: 'none' } | { kind: 'wall'; wall: Wall } | { kind: 'marquee'; box: Box }

  let svg: SVGSVGElement
  let gesture: Gesture = { kind: 'idle' }
  let draft = $state<Draft>({ kind: 'none' })
  const pressed: Finger[] = []
  let pressChangedPlan = false
  let beforePress: { selection: Selection; tool: Tool } = {
    selection: { kind: 'none' },
    tool: { kind: 'select' },
  }

  function saveUndoPointForPress() {
    pressChangedPlan = true
    editor.saveUndoPoint()
  }

  const floor = $derived(editor.floor)
  const otherFloors = $derived(editor.plan.floors.filter((f) => f.id !== floor.id))
  const conflicts = $derived(findConflicts(editor.plan, floor))
  const selected = $derived(editor.selectedItem)
  const group = $derived(editor.selectedItems.length > 1 ? editor.selectedItems : [])
  const gaps = $derived(
    selected && selected.category !== 'rug'
      ? clearances(selected, obstaclesFor(editor.plan, floor, selected))
          .filter((gap) => gap.distance > TOUCH_TOLERANCE_MM)
          .map((gap) => {
            const short = gap.distance * viewport.zoom < SHORT_GAP_PX
            const shift = short ? GAP_LABEL_SHIFT_PX / viewport.zoom / gap.distance : 0
            const mid = midpoint(gap.from, gap.to)
            return {
              ...gap,
              narrow: gap.distance < MIN_WALKWAY_MM,
              label: {
                x: mid.x - (gap.to.y - gap.from.y) * shift,
                y: mid.y + (gap.to.x - gap.from.x) * shift,
              },
            }
          })
      : [],
  )
  const structureBoxes = $derived(
    structureSolids(editor.plan, floor).map((solid) => boxOf(solid.polygon)),
  )

  function planBox(): Box {
    return houseBox(editor.plan) ?? EMPTY_PLAN_BOX
  }

  const byFinger = (event: PointerEvent) => event.pointerType === 'touch'
  const slop = (event: PointerEvent) => (byFinger(event) ? TOUCH_SLOP_PX : CLICK_SLOP_PX)
  const openingReach = (event: PointerEvent) =>
    (byFinger(event) ? TOUCH_OPENING_REACH_PX : OPENING_REACH_PX) / viewport.zoom

  const panFrom = (event: PointerEvent, tap: 'clears' | 'keeps'): Gesture => ({
    kind: 'pan',
    lastX: event.clientX,
    lastY: event.clientY,
    travelled: 0,
    tap,
  })

  let longPress: ReturnType<typeof setTimeout> | undefined

  function boxSelectAfterLongPress(event: PointerEvent) {
    const start = planPoint(event)
    const halfSide = LONG_PRESS_BOX_HALF_SIDE_PX / viewport.zoom
    longPress = setTimeout(() => {
      gesture = { kind: 'marquee', start }
      draft = {
        kind: 'marquee',
        box: boxOf([
          { x: start.x - halfSide, y: start.y - halfSide },
          { x: start.x + halfSide, y: start.y + halfSide },
        ]),
      }
    }, LONG_PRESS_MS)
  }

  function pressSite(event: PointerEvent): boolean {
    const id = (event.target as Element).closest<SVGElement>('[data-site]')?.dataset.site
    if (!id) return false
    editor.selectSiteFeature(id)
    gesture = panFrom(event, 'keeps')
    return true
  }

  let framed = 0
  $effect(() => {
    if (viewport.width === 0 || viewport.height === 0 || framed === editor.openCount) return
    framed = editor.openCount
    viewport.fit(planBox())
  })

  $effect(() => {
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const { x, y } = local(event)
      if (event.ctrlKey || event.metaKey) viewport.zoomAt(x, y, Math.exp(-event.deltaY * 0.01))
      else viewport.panBy(event.deltaX, event.deltaY)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  })

  function local(event: MouseEvent): Point {
    const rect = svg.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function planPoint(event: MouseEvent): Point {
    const at = local(event)
    return viewport.toPlan(at.x, at.y)
  }

  function wallPointFor(event: MouseEvent): Point {
    const threshold = event.altKey ? 0 : SNAP_DISTANCE_PX / viewport.zoom
    return snapPoint(planPoint(event), axisAlignedSnapLines(floor.walls), threshold, GRID_MM)
  }

  function draftWall(a: Point, b: Point): Wall {
    return {
      id: newId(),
      role: 'house',
      a,
      b,
      thickness: NEW_WALL_THICKNESS_MM,
      height: { kind: 'full' },
    }
  }

  function placeOpening(at: Point, kind: 'door' | 'window', reach: number) {
    const wall = nearestWall(at, floor.walls, reach)
    if (!wall) return
    const { along, across } = wallCoordinates(wall, at)
    const width = Math.min(defaultWidth(kind), length(sub(wall.b, wall.a)))
    const offset = openingOffset(wall, width, along, GRID_MM)
    const label = nextLabel(editor.plan, labelPrefix(kind))
    const opening: Opening = { ...newOpening(kind, wall.id, offset, label), width }
    if (opening.kind === 'door') opening.opensToward = across >= 0 ? 'right' : 'left'
    pressChangedPlan = true
    editor.addOpening(opening)
    editor.tool = { kind: 'select' }
  }

  const toGrid = (value: number) => Math.round(value / GRID_MM) * GRID_MM

  function placeFitting(at: Point, kind: FittingKind, reach: number) {
    const fitting = newFittingAt(at, kind, reach)
    if (!fitting) return
    pressChangedPlan = true
    editor.addFitting(fitting)
  }

  function newFittingAt(at: Point, kind: FittingKind, reach: number): Fitting | undefined {
    if (startsOnCeiling(kind)) return ceilingFitting(kind, { x: toGrid(at.x), y: toGrid(at.y) })
    const wall = nearestWall(at, floor.walls, reach)
    if (!wall) return undefined
    const { along, across } = wallCoordinates(wall, at)
    return wallFitting(kind, wall.id, toGrid(along), across >= 0 ? 'right' : 'left')
  }

  function dragFitting(fitting: Fitting, to: Point) {
    const mount = fitting.mount
    if (mount.kind === 'ceiling') {
      mount.at = { x: toGrid(to.x), y: toGrid(to.y) }
      return
    }
    const wall = floor.walls.find((w) => w.id === mount.wallId)
    if (!wall) return
    const along = toGrid(wallCoordinates(wall, to).along)
    mount.offset = Math.max(0, Math.min(length(sub(wall.b, wall.a)), along))
  }

  function pressFitting(event: PointerEvent): boolean {
    const hit = (event.target as Element).closest<SVGElement>('[data-fitting]')
    if (!hit?.dataset.fitting) return false
    editor.selectFitting(hit.dataset.fitting)
    if (editor.selectedFitting?.locked) {
      gesture = panFrom(event, 'keeps')
      return true
    }
    gesture = {
      kind: 'fitting',
      id: hit.dataset.fitting,
      downX: event.clientX,
      downY: event.clientY,
      started: false,
    }
    return true
  }

  function pressStructure(event: PointerEvent): boolean {
    const target = event.target as Element
    const openingId = target.closest<SVGElement>('[data-opening]')?.dataset.opening
    const opening = floor.openings.find((o) => o.id === openingId)
    const wallId = opening?.wallId ?? target.closest<SVGElement>('[data-wall]')?.dataset.wall
    const wall = floor.walls.find((w) => w.id === wallId)
    if (!wall) return false
    if (!opening) {
      editor.selectWall(wall.id)
      gesture = panFrom(event, 'keeps')
      return true
    }
    editor.selectOpening(opening.id)
    if (opening.locked) {
      gesture = panFrom(event, 'keeps')
      return true
    }
    gesture = {
      kind: 'slide',
      id: opening.id,
      grab: wallCoordinates(wall, planPoint(event)).along - opening.offset,
      downX: event.clientX,
      downY: event.clientY,
      started: false,
    }
    return true
  }

  function startPinch(first: Finger, second: Finger) {
    if (pressChangedPlan) {
      editor.abandonLastChange()
      editor.selection = beforePress.selection
      editor.tool = beforePress.tool
      pressChangedPlan = false
    }
    clearTimeout(longPress)
    draft = { kind: 'none' }
    gesture = { kind: 'pinch', first, second }
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    svg.setPointerCapture(event.pointerId)
    pressed.push({ pointerId: event.pointerId, at: local(event) })
    if (pressed.length === 2) startPinch(pressed[0], pressed[1])
    if (pressed.length > 1) return
    pressChangedPlan = false
    beforePress = { selection: editor.selection, tool: editor.tool }
    startGesture(event)
    if (byFinger(event) && gesture.kind === 'pan') boxSelectAfterLongPress(event)
  }

  function startGesture(event: PointerEvent) {
    const tool = editor.tool
    if (tool.kind === 'wall') {
      gesture = { kind: 'draw', start: wallPointFor(event) }
      return
    }
    if (tool.kind === 'opening') {
      placeOpening(planPoint(event), tool.opening, openingReach(event))
      return
    }
    if (tool.kind === 'fitting') {
      placeFitting(planPoint(event), tool.fitting, openingReach(event))
      return
    }
    if (tool.kind === 'choose-lights') {
      const fitting = (event.target as Element).closest<SVGElement>('[data-fitting]')
      if (fitting?.dataset.fitting) {
        pressChangedPlan = true
        editor.toggleSwitchLink(tool.switchId, fitting.dataset.fitting)
      } else {
        gesture = panFrom(event, 'keeps')
      }
      return
    }
    const hit = (event.target as Element).closest<SVGElement>('[data-item]')
    const item = hit ? floor.items.find((i) => i.id === hit.dataset.item) : undefined
    if (editor.pressOnItem === 'adds-or-removes-it') {
      if (item) editor.toggleItem(item.id)
      else gesture = panFrom(event, 'keeps')
      return
    }
    if (pressFitting(event)) return
    if (event.shiftKey) {
      if (item) editor.toggleItem(item.id)
      else gesture = { kind: 'marquee', start: planPoint(event) }
      return
    }
    if (!item) {
      if (pressStructure(event) || pressSite(event)) return
      gesture = panFrom(event, 'clears')
      return
    }
    if (!group.includes(item)) editor.select(item.id)
    if (item.locked) {
      gesture = panFrom(event, 'keeps')
      return
    }
    const at = local(event)
    gesture = {
      kind: 'move',
      id: item.id,
      grab: sub(viewport.toPlan(at.x, at.y), item.center),
      downX: event.clientX,
      downY: event.clientY,
      started: false,
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (gesture.kind === 'pinch') {
      const { first, second } = gesture
      const moved = [first, second].find((finger) => finger.pointerId === event.pointerId)
      if (!moved) return
      const before: TwoFingers = [first.at, second.at]
      moved.at = local(event)
      viewport.pinch(before, [first.at, second.at])
    } else if (gesture.kind === 'pan') {
      const dx = event.clientX - gesture.lastX
      const dy = event.clientY - gesture.lastY
      gesture.travelled += Math.hypot(dx, dy)
      gesture.lastX = event.clientX
      gesture.lastY = event.clientY
      if (gesture.travelled >= slop(event)) clearTimeout(longPress)
      viewport.panBy(-dx, -dy)
    } else if (gesture.kind === 'move') {
      const id = gesture.id
      const item = floor.items.find((i) => i.id === id)
      if (!item) return
      if (!gesture.started) {
        const moved = Math.hypot(event.clientX - gesture.downX, event.clientY - gesture.downY)
        if (moved < slop(event)) return
        gesture.started = true
        saveUndoPointForPress()
      }
      const at = local(event)
      const wanted = sub(viewport.toPlan(at.x, at.y), gesture.grab)
      const moving = editor.selectedItems
      const to = event.altKey ? wanted : snapped(item, moving, wanted)
      moveItems(moving, sub(to, item.center))
    } else if (gesture.kind === 'marquee') {
      draft = { kind: 'marquee', box: boxOf([gesture.start, planPoint(event)]) }
    } else if (gesture.kind === 'slide') {
      const id = gesture.id
      const opening = floor.openings.find((o) => o.id === id)
      const wall = floor.walls.find((w) => w.id === opening?.wallId)
      if (!opening || !wall) return
      if (!gesture.started) {
        const moved = Math.hypot(event.clientX - gesture.downX, event.clientY - gesture.downY)
        if (moved < slop(event)) return
        gesture.started = true
        saveUndoPointForPress()
      }
      const centre =
        wallCoordinates(wall, planPoint(event)).along - gesture.grab + opening.width / 2
      opening.offset = openingOffset(wall, opening.width, centre, GRID_MM)
    } else if (gesture.kind === 'fitting') {
      const id = gesture.id
      const fitting = floor.fittings.find((f) => f.id === id)
      if (!fitting) return
      if (!gesture.started) {
        const moved = Math.hypot(event.clientX - gesture.downX, event.clientY - gesture.downY)
        if (moved < slop(event)) return
        gesture.started = true
        saveUndoPointForPress()
      }
      dragFitting(fitting, planPoint(event))
    } else if (gesture.kind === 'draw') {
      const end = squareTo(gesture.start, wallPointFor(event))
      draft = { kind: 'wall', wall: draftWall(gesture.start, end) }
    }
  }

  function onPointerUp(event: PointerEvent) {
    const lifted = pressed.findIndex((finger) => finger.pointerId === event.pointerId)
    if (lifted >= 0) pressed.splice(lifted, 1)
    clearTimeout(longPress)
    if (gesture.kind === 'pinch') {
      const { first, second } = gesture
      const endsThePinch = [first, second].some((finger) => finger.pointerId === event.pointerId)
      if (endsThePinch) gesture = { kind: 'idle' }
      return
    }
    if (gesture.kind === 'pan' && gesture.tap === 'clears' && gesture.travelled < slop(event)) {
      editor.clearSelection()
    }
    if (draft.kind === 'wall') {
      const wall = draft.wall
      if (length(sub(wall.b, wall.a)) >= MIN_WALL_LENGTH_MM) editor.addWall(wall)
    }
    if (draft.kind === 'marquee') {
      const movable = floor.items.filter((i) => !i.locked && !display.hidden.has(i.category))
      editor.selectItems(itemsTouching(movable, draft.box).map((i) => i.id))
    }
    draft = { kind: 'none' }
    gesture = { kind: 'idle' }
  }

  /** Where `item` lands when it and everything moving with it snap as one box. */
  function snapped(item: Item, moving: Item[], wanted: Point): Point {
    const shift = sub(wanted, item.center)
    const before = groupBox(moving)
    const box = {
      minX: before.minX + shift.x,
      minY: before.minY + shift.y,
      maxX: before.maxX + shift.x,
      maxY: before.maxY + shift.y,
    }
    const neighbours = floor.items
      .filter((other) => !moving.includes(other) && other.category !== 'rug')
      .map((other) => boxOf(itemOutline(other)))
    const snap = snapToBoxes(
      box,
      [...structureBoxes, ...neighbours],
      SNAP_DISTANCE_PX / viewport.zoom,
    )
    return {
      x: snap.snappedX ? wanted.x + snap.dx : toGrid(wanted.x),
      y: snap.snappedY ? wanted.y + snap.dy : toGrid(wanted.y),
    }
  }

  function edgeLabels(outline: Point[]) {
    const offset = 12 / viewport.zoom
    const edges = outline.map((from, i) => ({ from, to: outline[(i + 1) % outline.length] }))
    return edges
      .filter(({ from, to }) => length(sub(to, from)) > 0)
      .map(({ from, to }) => edgeLabel(outline, from, to, offset))
  }

  function edgeLabel(outline: Point[], from: Point, to: Point, offset: number) {
    const mid = midpoint(from, to)
    const size = length(sub(to, from))
    const normal = { x: -(to.y - from.y) / size, y: (to.x - from.x) / size }
    const probe = { x: mid.x + normal.x, y: mid.y + normal.y }
    const sign = pointInPolygon(probe, outline) ? -1 : 1
    return {
      at: { x: mid.x + sign * normal.x * offset, y: mid.y + sign * normal.y * offset },
      text: String(Math.round(size)),
    }
  }
</script>

<div
  class="relative h-full w-full overflow-hidden bg-stone-50"
  bind:clientWidth={viewport.width}
  bind:clientHeight={viewport.height}
>
  <svg
    bind:this={svg}
    role="application"
    aria-label="Floor plan"
    viewBox={viewport.viewBox}
    class={[
      'h-full w-full touch-none select-none',
      editor.tool.kind !== 'select' && 'cursor-crosshair',
    ]}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
  >
    {#if display.overlay}
      {#each floor.overlays as overlay (overlay.href)}
        <image
          href={overlay.href}
          x={overlay.x}
          y={overlay.y}
          width={overlay.width}
          height={overlay.height}
          preserveAspectRatio="none"
          class="pointer-events-none opacity-40"
        />
      {/each}
    {/if}

    {#if display.otherFloor}
      {#each otherFloors as other (other.id)}
        <WallsLayer floor={other} ghost />
      {/each}
    {/if}

    {#if display.site}
      <SiteLayer plan={editor.plan} {floor} selection={editor.selection} zoom={viewport.zoom} />
    {/if}

    <StairsLayer plan={editor.plan} {floor} zoom={viewport.zoom} />

    <WallTapTargets {floor} />

    <ItemsLayer {floor} {display} zoom={viewport.zoom} {conflicts} sizes={false} />

    <WallsLayer {floor} selection={editor.selection} zoom={viewport.zoom} />

    {#if display.fittings}
      <FittingsLayer
        {floor}
        switching={liveLinks(editor.plan)}
        selection={editor.selection}
        tool={editor.tool}
        zoom={viewport.zoom}
      />
    {/if}

    {#if draft.kind === 'wall'}
      {const sketch = $derived(draft.wall)}
      {const size = $derived(length(sub(sketch.b, sketch.a)))}
      {const label = $derived(midpoint(sketch.a, sketch.b))}
      {#if size > 0}
        <polygon
          points={points(wallSlice(sketch, 0, size))}
          class="pointer-events-none fill-blue-500/40 stroke-blue-600"
          vector-effect="non-scaling-stroke"
        />
        <text
          x={label.x}
          y={label.y}
          font-size={11 / viewport.zoom}
          text-anchor="middle"
          dominant-baseline="central"
          class="pointer-events-none fill-blue-700 stroke-white font-medium"
          stroke-width={3 / viewport.zoom}
          paint-order="stroke"
        >
          {Math.round(size)}
        </text>
      {/if}
    {/if}

    {#if display.roomLabels}
      <RoomLabels {floor} stairs={editor.plan.stairs} />
    {/if}

    {#each group as member (member.id)}
      <polygon
        points={points(itemOutline(member))}
        class="pointer-events-none fill-none stroke-blue-600"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
    {/each}

    {#if draft.kind === 'marquee'}
      {const box = $derived(draft.box)}
      <rect
        x={box.minX}
        y={box.minY}
        width={box.maxX - box.minX}
        height={box.maxY - box.minY}
        class="pointer-events-none fill-blue-500/10 stroke-blue-600"
        stroke-dasharray="4 3"
        vector-effect="non-scaling-stroke"
      />
    {/if}

    {#if selected}
      {const outline = $derived(itemOutline(selected))}
      <polygon
        points={points(outline)}
        class="pointer-events-none fill-none stroke-blue-600"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
      {#if selected.shape.kind !== 'ellipse'}
        {#each edgeLabels(outline) as label, i (i)}
          <text
            x={label.at.x}
            y={label.at.y}
            font-size={10 / viewport.zoom}
            text-anchor="middle"
            dominant-baseline="central"
            class="pointer-events-none fill-blue-700 stroke-white font-medium"
            stroke-width={3 / viewport.zoom}
            paint-order="stroke"
          >
            {label.text}
          </text>
        {/each}
      {/if}
      {#each gaps as gap, i (i)}
        <g
          class={gap.narrow
            ? 'pointer-events-none fill-amber-700 stroke-amber-600'
            : 'pointer-events-none fill-slate-600 stroke-slate-500'}
        >
          <title>{Math.round(gap.distance)} mm to {gap.what}</title>
          <line
            x1={gap.from.x}
            y1={gap.from.y}
            x2={gap.to.x}
            y2={gap.to.y}
            stroke-dasharray="3 3"
            vector-effect="non-scaling-stroke"
          />
          <circle cx={gap.to.x} cy={gap.to.y} r={2.5 / viewport.zoom} stroke="none" />
          <text
            x={gap.label.x}
            y={gap.label.y}
            font-size={10 / viewport.zoom}
            text-anchor="middle"
            dominant-baseline="central"
            class="stroke-white"
            stroke-width={3 / viewport.zoom}
            paint-order="stroke"
          >
            {Math.round(gap.distance)}
          </text>
        </g>
      {/each}
    {/if}
  </svg>

  <div
    class="absolute right-3 bottom-3 flex overflow-hidden rounded-md border border-slate-300 bg-white text-sm shadow-sm"
  >
    <button
      class="px-3 py-2 hover:bg-slate-100 md:py-1"
      onclick={() => viewport.zoomBy(1 / 1.25)}
      aria-label="Zoom out"
    >
      −
    </button>
    <button
      class="border-x border-slate-300 px-3 py-2 hover:bg-slate-100 md:py-1"
      onclick={() => viewport.fit(planBox())}
    >
      Fit
    </button>
    {#if hasSite(editor.plan)}
      <button
        class="border-r border-slate-300 px-3 py-2 hover:bg-slate-100 md:py-1"
        onclick={() => viewport.fit(siteBox(editor.plan) ?? planBox())}
      >
        Fit site
      </button>
    {/if}
    <button
      class="px-3 py-2 hover:bg-slate-100 md:py-1"
      onclick={() => viewport.zoomBy(1.25)}
      aria-label="Zoom in"
    >
      +
    </button>
  </div>
</div>
