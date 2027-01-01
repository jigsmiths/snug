<script lang="ts">
  import { PAGE_OVERLAP_MM, type Paper, type PrintSettings, type Sheet } from '../geometry/print'

  interface Props {
    settings: PrintSettings
    sheet: Sheet
    hasSite: boolean
    close: () => void
  }

  let { settings = $bindable(), sheet, hasSite, close }: Props = $props()

  const FIT = 'fit'
  const TRUE_SCALES = [50, 100, 200]
  const PAPER_NAMES: Record<Paper, string> = { a4: 'A4', a3: 'A3' }

  let dialog: HTMLDialogElement

  $effect(() => {
    dialog.showModal()
  })

  function setScale(value: string) {
    settings.scale = value === FIT ? { kind: 'fit' } : { kind: 'fixed', oneTo: Number(value) }
  }

  const field = 'flex items-center justify-between gap-4'
  const select = 'rounded border border-slate-300 px-2 py-1'
  const button = 'rounded border border-slate-300 px-3 py-1 hover:bg-slate-100'
</script>

<dialog
  bind:this={dialog}
  onclose={close}
  class="m-auto w-80 rounded-lg p-5 text-sm text-slate-800 shadow-xl backdrop:bg-slate-900/30 print:hidden"
>
  <h2 class="mb-3 text-base font-semibold">Print or save as PDF</h2>
  <div class="flex flex-col gap-2">
    <label class={field}>
      Floors
      <select class={select} bind:value={settings.floors}>
        <option value="current">This floor</option>
        <option value="all">All floors</option>
      </select>
    </label>
    <label class={field}>
      Show
      <select class={select} bind:value={settings.extent} disabled={!hasSite}>
        <option value="house">House only</option>
        <option value="site">Whole site</option>
      </select>
    </label>
    <label class={field}>
      Scale
      <select
        class={select}
        value={settings.scale.kind === 'fit' ? FIT : String(settings.scale.oneTo)}
        onchange={(e) => setScale(e.currentTarget.value)}
      >
        <option value={FIT}>Fit to page</option>
        {#each TRUE_SCALES as oneTo (oneTo)}
          <option value={String(oneTo)}>1:{oneTo}</option>
        {/each}
      </select>
    </label>
    <label class={field}>
      Paper
      <select class={select} bind:value={settings.paper}>
        {#each Object.entries(PAPER_NAMES) as [paper, name] (paper)}
          <option value={paper}>{name}</option>
        {/each}
      </select>
    </label>
    <label class={field}>
      Orientation
      <select class={select} bind:value={settings.orientation}>
        <option value="landscape">Landscape</option>
        <option value="portrait">Portrait</option>
      </select>
    </label>
    <label class="flex items-center gap-2">
      <input type="checkbox" bind:checked={settings.itemSizes} />
      Print furniture sizes
    </label>
  </div>

  <p class="mt-3 text-xs text-slate-500">
    Prints at 1:{sheet.oneTo}. What is ticked under Show on the right is what prints. In the print
    window choose "Save as PDF" for a file, and keep its scale at 100%.
  </p>
  {#if sheet.pages.length > 1}
    <p class="mt-2 rounded bg-sky-50 px-2 py-1 text-xs text-sky-900" role="status">
      The plan is bigger than the paper at 1:{sheet.oneTo}, so each floor prints on
      {sheet.pages.length} pages, {sheet.columns} across and {sheet.rows} down. Neighbouring pages repeat
      a {PAGE_OVERLAP_MM} mm strip for lining them up.
    </p>
  {/if}

  <div class="mt-4 flex justify-end gap-2">
    <button class={button} onclick={() => dialog.close()}>Cancel</button>
    <button
      class="rounded bg-slate-800 px-3 py-1 text-white hover:bg-slate-700"
      onclick={() => window.print()}
    >
      Print
    </button>
  </div>
</dialog>
