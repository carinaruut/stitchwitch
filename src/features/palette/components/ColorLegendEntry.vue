<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { MaterialLengthUnit, MaterialRequirement } from '../../../types/materials'
import type { PaletteEntry } from '../../../types/pattern'
import { contrastColor } from '../../../utils/colors'
import { paletteDetails, paletteLabel, paletteMap } from '../../../utils/palette'
import { metersToYards } from '../../materials/domain/materialCalculations'

const props = defineProps<{
  entry: { color: string; count: number }
  palette: PaletteEntry[]
  symbol?: string
  completedCount: number
  tracksProgress: boolean
  editable: boolean
  selectable: boolean
  selected: boolean
  open: boolean
  dragging: boolean
  dropIndicator: 'before' | 'after' | null
  materialRequirement?: MaterialRequirement
  materialUnit: MaterialLengthUnit
}>()

const emit = defineEmits<{
  edit: []
  move: [direction: -1 | 1]
  select: []
  'update:open': [open: boolean]
  dragStart: [event: DragEvent]
  dragOver: [event: DragEvent]
  drop: [event: DragEvent]
  dragEnd: []
}>()
const { n, t } = useI18n({ useScope: 'global' })
const metadata = computed(() => paletteMap(props.palette))
const entryMetadata = computed(() => metadata.value.get(props.entry.color))
const countLabel = computed(() => props.tracksProgress
  ? t('editor.legend.progress', { done: n(props.completedCount, 'integer'), total: n(props.entry.count, 'integer') })
  : t(props.entry.count === 1 ? 'editor.legend.oneStitch' : 'editor.legend.stitches', { count: n(props.entry.count, 'integer') }))
const materialLabel = computed(() => {
  const requirement = props.materialRequirement
  if (!requirement) return ''
  if (requirement.requiredLengthMeters === undefined) return t('materials.requirements.incomplete')
  const length = props.materialUnit === 'yards' ? metersToYards(requirement.requiredLengthMeters) : requirement.requiredLengthMeters
  const requiredUnits = requirement.requiredUnits
  return t('materials.requirements.legend', {
    length: new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(length),
    unit: t(`materials.units.${props.materialUnit}`),
    units: requiredUnits === undefined
      ? t('materials.common.notAvailable')
      : t(requiredUnits === 1 ? 'materials.requirements.oneUnit' : 'materials.requirements.units', { count: requiredUnits }),
  })
})
const label = computed(() => {
  const details = [entryMetadata.value?.name, paletteDetails(entryMetadata.value), entryMetadata.value?.notes, materialLabel.value].filter(Boolean).join(', ')
  const key = props.symbol
    ? details ? 'editor.legend.entryLabelWithSymbolAndMetadata' : 'editor.legend.entryLabelWithSymbol'
    : details ? 'editor.legend.entryLabelWithMetadata' : 'editor.legend.entryLabel'
  return t(key, { color: props.entry.color.toUpperCase(), stitches: countLabel.value, symbol: props.symbol, metadata: details })
})

function toggleDetails(event: Event) {
  emit('update:open', (event.currentTarget as HTMLDetailsElement).open)
}
</script>

<template>
  <li
    :data-color="entry.color"
    class="relative rounded-box border border-base-300 bg-base-200/50"
    :class="{
      'opacity-50': dragging,
      'ring-2 ring-secondary ring-offset-2 ring-offset-base-100': selected,
    }"
    @dragover="emit('dragOver', $event)"
    @drop="emit('drop', $event)"
  >
    <span
      v-if="dropIndicator"
      class="pointer-events-none absolute inset-x-4 z-20 h-0.5 rounded-full bg-primary"
      :class="dropIndicator === 'after' ? '-bottom-1.25' : '-top-1.25'"
      aria-hidden="true"
    />
    <div
      v-if="editable"
      class="grid min-h-12 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-1"
    >
      <button
        class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-left"
        type="button"
        :aria-label="t('materials.editColor', { color: paletteLabel(entryMetadata, entry.color.toUpperCase()) })"
        :aria-pressed="selectable ? selected : undefined"
        @click="selectable ? emit('select') : emit('edit')"
        @dblclick="selectable && emit('edit')"
      >
        <span
          class="flex size-7 shrink-0 items-center justify-center rounded-md border border-base-content/25 text-base font-bold leading-none shadow-sm"
          :style="{ backgroundColor: entry.color }"
          aria-hidden="true"
        >
          <span
            v-if="symbol"
            :style="{ color: contrastColor(entry.color) }"
          >{{ symbol }}</span>
        </span>
        <span class="min-w-0">
          <strong class="block truncate text-sm">{{ paletteLabel(entryMetadata, entry.color.toUpperCase()) }}</strong>
          <span class="block truncate text-xs text-base-content/60">{{ [entry.color.toUpperCase(), paletteDetails(entryMetadata)].filter(Boolean).join(' · ') }}</span>
          <span
            v-if="materialLabel"
            class="block truncate text-xs font-medium text-primary"
          >{{ materialLabel }}</span>
        </span>
        <span class="whitespace-nowrap text-sm tabular-nums text-base-content/70">{{ countLabel }}</span>
      </button>
      <div class="flex items-center pr-2">
        <button
          class="btn btn-ghost btn-square btn-sm"
          type="button"
          :aria-label="t('materials.editColor', { color: paletteLabel(entryMetadata, entry.color.toUpperCase()) })"
          @click="emit('edit')"
        >
          <span
            class="mdi mdi-pencil-outline"
            aria-hidden="true"
          />
        </button>
        <button
          class="mdi mdi-drag btn btn-ghost btn-square btn-sm cursor-grab text-lg text-base-content/45 active:cursor-grabbing"
          type="button"
          draggable="true"
          :aria-label="t('controls.palette.drag', { color: paletteLabel(entryMetadata, entry.color.toUpperCase()) })"
          @click.stop.prevent
          @dragstart.stop="emit('dragStart', $event)"
          @dragend="emit('dragEnd')"
          @keydown.up.prevent="emit('move', -1)"
          @keydown.down.prevent="emit('move', 1)"
        />
      </div>
    </div>
    <details
      v-else
      :open="open"
      @toggle="toggleDetails"
    >
      <summary
        class="grid min-h-12 cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden"
        :aria-label="label"
        :aria-pressed="selectable ? selected : undefined"
        @click="selectable && emit('select')"
      >
        <span
          class="flex size-7 shrink-0 items-center justify-center rounded-md border border-base-content/25 text-base font-bold leading-none shadow-sm"
          :style="{ backgroundColor: entry.color }"
          aria-hidden="true"
        >
          <span
            v-if="symbol"
            :style="{ color: contrastColor(entry.color) }"
          >{{ symbol }}</span>
        </span>
        <span class="min-w-0">
          <strong class="block truncate text-sm">{{ paletteLabel(entryMetadata, entry.color.toUpperCase()) }}</strong>
          <span class="block truncate text-xs text-base-content/60">{{ [entry.color.toUpperCase(), paletteDetails(entryMetadata)].filter(Boolean).join(' · ') }}</span>
          <span
            v-if="materialLabel"
            class="block truncate text-xs font-medium text-primary"
          >{{ materialLabel }}</span>
        </span>
        <span class="whitespace-nowrap text-sm tabular-nums text-base-content/70">{{ countLabel }}</span>
        <span
          class="mdi mdi-chevron-down text-lg text-base-content/45"
          aria-hidden="true"
        />
      </summary>
      <div class="grid gap-3 border-t border-base-300 px-3 py-3 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <p class="font-semibold">
            {{ paletteLabel(entryMetadata, entry.color.toUpperCase()) }}
          </p>
          <p class="text-sm text-base-content/65">
            {{ [entry.color.toUpperCase(), paletteDetails(entryMetadata)].filter(Boolean).join(' · ') }}
          </p>
          <p
            v-if="entryMetadata?.notes"
            class="mt-2 whitespace-pre-wrap text-sm text-base-content/70"
          >
            {{ entryMetadata.notes }}
          </p>
          <p
            v-if="materialLabel"
            class="mt-2 text-sm font-medium text-primary"
          >
            {{ materialLabel }}
          </p>
        </div>
      </div>
    </details>
  </li>
</template>
