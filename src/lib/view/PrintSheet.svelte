<script lang="ts">
  import {
    drawingArea,
    PAGE_MARGIN_MM,
    pageSize,
    scaleBar,
    TITLE_BLOCK_MM,
    type PrintSettings,
    type Sheet,
  } from '../geometry/print'
  import type { Box } from '../geometry/vec'
  import { liveLinks } from '../model/switching'
  import type { Floor, Plan } from '../model/types'
  import type { Display } from '../state/viewport.svelte'
  import FittingsLayer from './FittingsLayer.svelte'
  import ItemsLayer from './ItemsLayer.svelte'
  import RoomLabels from './RoomLabels.svelte'
  import SiteLayer from './SiteLayer.svelte'
  import StairsLayer from './StairsLayer.svelte'
  import WallsLayer from './WallsLayer.svelte'

  interface Props {
    plan: Plan
    floors: Floor[]
    display: Display
    settings: PrintSettings
    sheet: Sheet
  }

  let { plan, floors, display, settings, sheet }: Props = $props()

  const CSS_PX_PER_MM = 96 / 25.4
  const MM_PER_M = 1000
  const NOTHING_SELECTED = { kind: 'none' } as const
  const NO_TOOL_IN_USE = { kind: 'select' } as const
  const NO_CONFLICTS = new Map<string, never[]>()

  const page = $derived(pageSize(settings.paper, settings.orientation))
  const area = $derived(drawingArea(settings.paper, settings.orientation))
  const zoom = $derived(CSS_PX_PER_MM / sheet.oneTo)
  const bar = $derived(scaleBar(sheet.oneTo))
  const sheets = $derived(floors.flatMap((floor) => sheet.pages.map((piece) => ({ floor, piece }))))
  const viewBox = ({ minX, minY, maxX, maxY }: Box) =>
    `${minX} ${minY} ${maxX - minX} ${maxY - minY}`
  const printedOn = new Date().toLocaleDateString()

  $effect(() => {
    const style = document.createElement('style')
    style.textContent = `@page { size: ${page.width}mm ${page.height}mm; margin: 0 }`
    document.head.append(style)
    return () => style.remove()
  })
</script>

<div class="hidden text-slate-800 print:block">
  {#each sheets as { floor, piece }, i (`${floor.id} ${piece.row} ${piece.column}`)}
    <section
      class="box-border flex break-after-page flex-col overflow-hidden last:break-after-auto"
      style:width="{page.width}mm"
      style:height="{page.height}mm"
      style:padding="{PAGE_MARGIN_MM}mm"
      data-print-page={floor.id}
    >
      <svg viewBox={viewBox(piece.view)} width="{area.width}mm" height="{area.height}mm">
        {#if display.site}
          <SiteLayer {plan} {floor} selection={NOTHING_SELECTED} {zoom} />
        {/if}
        <StairsLayer {plan} {floor} {zoom} />
        <ItemsLayer {floor} {display} {zoom} conflicts={NO_CONFLICTS} sizes={settings.itemSizes} />
        <WallsLayer {floor} selection={NOTHING_SELECTED} {zoom} />
        {#if display.fittings}
          <FittingsLayer
            {floor}
            switching={liveLinks(plan)}
            selection={NOTHING_SELECTED}
            tool={NO_TOOL_IN_USE}
            {zoom}
          />
        {/if}
        {#if display.roomLabels}
          <RoomLabels {floor} stairs={plan.stairs} />
        {/if}
      </svg>
      <footer
        class="flex items-end justify-between border-t border-slate-400 text-xs"
        style:height="{TITLE_BLOCK_MM}mm"
      >
        <div>
          <p class="text-sm font-semibold">{plan.name}</p>
          <p>
            {floor.name}{#if sheet.pages.length > 1}, row {piece.row} of {sheet.rows}, column {piece.column}
              of {sheet.columns}{/if}
          </p>
        </div>
        <div class="flex flex-col items-center gap-0.5">
          <div class="h-1.5 border-x border-b border-slate-800" style:width="{bar.paper}mm"></div>
          <p>{bar.plan / MM_PER_M} m</p>
        </div>
        <div class="text-right">
          <p class="font-semibold">
            Scale 1:{sheet.oneTo}{settings.scale.kind === 'fit' ? ' (fitted to the page)' : ''}
          </p>
          <p>Sizes in mm. Printed {printedOn}. Page {i + 1} of {sheets.length}</p>
        </div>
      </footer>
    </section>
  {/each}
</div>
