<script lang="ts">
  interface Props {
    label: string
    value: number
    disabled?: boolean
    step?: number
    min?: number
    unit?: string
    commit: (value: number) => void
  }

  let { label, value, disabled = false, step = 10, min, unit = 'mm', commit }: Props = $props()

  const neverNegative = $derived(min !== undefined && min >= 0)

  function onChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const next = input.valueAsNumber
    if (Number.isNaN(next) || (min !== undefined && next < min)) {
      input.value = String(value)
      return
    }
    commit(next)
  }
</script>

<label class="flex items-center justify-between gap-2 text-sm">
  <span class="text-slate-600">{label}</span>
  <span class="flex items-center gap-1">
    <input
      type="number"
      inputmode={neverNegative ? 'numeric' : undefined}
      class="w-24 rounded border border-slate-300 px-2 py-2 text-right md:py-1 tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
      value={Math.round(value)}
      {step}
      {min}
      {disabled}
      onchange={onChange}
    />
    <span class="w-6 text-xs text-slate-400">{unit}</span>
  </span>
</label>
