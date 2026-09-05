<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { NotificationKind } from '../../../shared/composables/useNotifications'
import AppModal from '../../../shared/ui/AppModal.vue'
import type { MaterialCalibration, MaterialKind, PatternMaterialAssignment } from '../../../types/materials'
import type { PatternGrid } from '../../../types/pattern'
import { paletteLabel, paletteMap } from '../../../utils/palette'
import type { PatternState } from '../../editor/composables/usePattern'
import VisualColorPicker from '../../palette/components/VisualColorPicker.vue'
import { useMaterialUnitPreference } from '../composables/useMaterialUnitPreference'
import { calculateMaterialRequirements, metersToYards, yardsToMeters } from '../domain/materialCalculations'

const props = defineProps<{
  open: boolean
  color: string
  pattern: PatternState
  renderedCells: PatternGrid
}>()
const emit = defineEmits<{
  close: []
  notify: [message: string, kind?: NotificationKind]
  switchColor: [source: string, target: string]
}>()
const { locale, t } = useI18n({ useScope: 'global' })
const draftColor = ref(props.color)
const { unit, setUnit } = useMaterialUnitPreference()

const palette = computed(() => paletteMap(props.pattern.paletteEntries.value))
const paletteEntry = computed(() => palette.value.get(props.color))
const assignment = computed(() => props.pattern.project.value.materials.find(item => item.color === props.color))
const requirement = computed(() => calculateMaterialRequirements({
  renderedCells: props.renderedCells,
  assignments: assignment.value ? [assignment.value] : [],
})[0])
const stitchCount = computed(() => props.renderedCells.reduce((count, row) => count + row.filter(color => color === props.color).length, 0))
const colorTitle = computed(() => paletteLabel(paletteEntry.value, props.color.toUpperCase()))
const unitLabel = computed(() => t(`materials.units.${unit.value}`))
const numberFormatter = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))

watch(() => [props.open, props.color] as const, ([open, color]) => {
  if (open) draftColor.value = color
})

function defaultAssignment(): PatternMaterialAssignment {
  return {
    color: props.color,
    specification: {
      kind: 'yarn',
      brand: paletteEntry.value?.brand ?? '',
      productLine: '',
      productName: '',
      colorName: paletteEntry.value?.name ?? '',
      colorCode: paletteEntry.value?.code ?? '',
      dyeLot: '',
      fiberComposition: '',
      recommendedToolType: '',
      notes: paletteEntry.value?.notes ?? '',
    },
    calibration: { method: 'direct', wastePercentage: 0 },
    fullUnits: 0,
    partialLengthMeters: 0,
  }
}

function currentAssignment() {
  return assignment.value ?? defaultAssignment()
}

function saveAssignment(material: PatternMaterialAssignment) {
  try {
    props.pattern.setMaterialAssignment(material)
    return true
  } catch {
    emit('notify', t('materials.errors.invalidMaterial'), 'error')
    return false
  }
}

function updateColorMetadata(field: 'name' | 'brand' | 'code' | 'notes', event: Event) {
  const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value
  props.pattern.updatePaletteEntry(props.color, { [field]: value })
  if (!assignment.value) return
  const specificationField = field === 'name' ? 'colorName' : field === 'code' ? 'colorCode' : field
  saveAssignment({
    ...assignment.value,
    specification: { ...assignment.value.specification, [specificationField]: value },
  })
}

function updateSpecification(field: keyof PatternMaterialAssignment['specification'], value: unknown) {
  const material = currentAssignment()
  saveAssignment({
    ...material,
    specification: { ...material.specification, [field]: value },
  })
}

function changedNumber(event: Event) {
  const value = (event.target as HTMLInputElement).value
  return value === '' ? undefined : Number(value)
}

function updateSpecificationNumber(field: 'unitLengthMeters' | 'unitWeightGrams' | 'labelGaugeStitches' | 'labelGaugeRows' | 'labelGaugeWidthCm' | 'labelGaugeHeightCm' | 'recommendedToolSizeMm', event: Event, length = false) {
  const value = changedNumber(event)
  updateSpecification(field, value === undefined ? undefined : length ? storedLength(value) : value)
}

function updateQuantity(field: 'fullUnits' | 'partialLengthMeters', event: Event) {
  const material = currentAssignment()
  const value = changedNumber(event) ?? 0
  saveAssignment({ ...material, [field]: field === 'partialLengthMeters' ? storedLength(value) : value })
}

function updateCalibration(updates: Partial<MaterialCalibration>) {
  const material = currentAssignment()
  try {
    props.pattern.setMaterialAssignment({ ...material, calibration: { ...material.calibration, ...updates } as MaterialCalibration })
  } catch {
    emit('notify', t('materials.errors.invalidCalibration'), 'error')
  }
}

function changeCalibrationMethod(event: Event) {
  const previous = currentAssignment().calibration
  const shared = {
    measuredGaugeStitches: previous.measuredGaugeStitches,
    measuredGaugeRows: previous.measuredGaugeRows,
    measuredGaugeWidthCm: previous.measuredGaugeWidthCm,
    measuredGaugeHeightCm: previous.measuredGaugeHeightCm,
    measuredToolType: previous.measuredToolType,
    measuredToolSizeMm: previous.measuredToolSizeMm,
    strandCount: previous.strandCount,
    wastePercentage: previous.wastePercentage,
  }
  const calibration: MaterialCalibration = (event.target as HTMLSelectElement).value === 'direct'
    ? { ...shared, method: 'direct' }
    : { ...shared, method: 'swatch', stitches: 1, rows: 1 }
  saveAssignment({ ...currentAssignment(), calibration })
}

function updateOptionalCalibration(field: 'measuredGaugeStitches' | 'measuredGaugeRows' | 'measuredGaugeWidthCm' | 'measuredGaugeHeightCm' | 'measuredToolSizeMm' | 'strandCount' | 'consumedWeightGrams', event: Event) {
  updateCalibration({ [field]: changedNumber(event) })
}

function updateLengthCalibration(field: 'lengthPerStitchMeters' | 'consumedLengthMeters', event: Event) {
  const value = changedNumber(event)
  updateCalibration({ [field]: value === undefined ? undefined : storedLength(value) })
}

function displayLength(meters: number) {
  return unit.value === 'yards' ? metersToYards(meters) : meters
}

function storedLength(length: number) {
  return unit.value === 'yards' ? yardsToMeters(length) : length
}

function formatNumber(value: number | undefined) {
  return value === undefined ? t('materials.common.notAvailable') : numberFormatter.value.format(value)
}

function formatLength(value: number | undefined) {
  return value === undefined ? t('materials.common.notAvailable') : `${formatNumber(displayLength(value))} ${unitLabel.value}`
}

function removeMaterial() {
  props.pattern.removeMaterialAssignment(props.color)
}

function recordUsage() {
  const material = assignment.value
  if (!material) return
  const input = window.prompt(t('materials.usage.prompt', { unit: unitLabel.value }))
  if (input === null) return
  const amount = Number(input)
  if (!Number.isFinite(amount) || amount <= 0) {
    emit('notify', t('materials.errors.invalidUsage'), 'error')
    return
  }
  const usedMeters = storedLength(amount)
  const unitLength = material.specification.unitLengthMeters ?? 0
  const available = material.fullUnits * unitLength + material.partialLengthMeters
  if (usedMeters > available) {
    emit('notify', t('materials.errors.overuse'), 'error')
    return
  }
  if (!window.confirm(t('materials.confirm.usage', {
    amount: `${formatNumber(amount)} ${unitLabel.value}`,
    name: colorTitle.value,
    before: formatLength(available),
    after: formatLength(available - usedMeters),
  }))) return
  const remaining = available - usedMeters
  saveAssignment({
    ...material,
    fullUnits: unitLength ? Math.floor(remaining / unitLength) : 0,
    partialLengthMeters: unitLength ? remaining % unitLength : remaining,
  })
  emit('notify', t('materials.notifications.usageRecorded'), 'success')
}

function applyColor() {
  if (draftColor.value === props.color) return
  emit('switchColor', props.color, draftColor.value)
  emit('close')
}
</script>

<template>
  <AppModal
    :open="open"
    :title="t('materials.colorTitle', { color: colorTitle })"
    :description="t('materials.colorDescription', { count: stitchCount })"
    :close-label="t('materials.close')"
    size="xl"
    @close="emit('close')"
  >
    <div class="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)] lg:items-start">
      <div class="grid gap-6">
        <section
          class="grid gap-3"
          aria-labelledby="color-details-heading"
        >
          <h3
            id="color-details-heading"
            class="text-lg font-bold"
          >
            {{ t('materials.colorDetails') }}
          </h3>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="app-field"><span class="app-field-label">{{ t('controls.palette.name') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="100"
              :value="paletteEntry?.name"
              @change="updateColorMetadata('name', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('controls.palette.brand') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="100"
              :value="paletteEntry?.brand"
              @change="updateColorMetadata('brand', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('controls.palette.code') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="100"
              :value="paletteEntry?.code"
              @change="updateColorMetadata('code', $event)"
            ></label>
            <label class="app-field sm:col-span-2"><span class="app-field-label">{{ t('controls.palette.notes') }}</span><textarea
              class="textarea textarea-bordered min-h-24 w-full"
              maxlength="1000"
              :value="paletteEntry?.notes"
              @change="updateColorMetadata('notes', $event)"
            /></label>
          </div>
        </section>

        <section
          class="grid gap-3 border-t border-base-300 pt-5"
          aria-labelledby="material-details-heading"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3
              id="material-details-heading"
              class="text-lg font-bold"
            >
              {{ t('materials.materialDetails') }}
            </h3>
            <fieldset
              class="join"
              :aria-label="t('materials.units.label')"
            >
              <button
                v-for="option in (['meters', 'yards'] as const)"
                :key="option"
                class="btn btn-sm join-item"
                :class="unit === option ? 'btn-primary' : 'btn-ghost border-base-300'"
                type="button"
                :aria-pressed="unit === option"
                @click="setUnit(option)"
              >
                {{ t(`materials.units.${option}`) }}
              </button>
            </fieldset>
          </div>
          <p class="text-sm text-base-content/65">
            {{ t('materials.materialDescription') }}
          </p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.kind') }}</span><select
              class="select select-bordered select-sm w-full"
              :value="assignment?.specification.kind ?? 'yarn'"
              @change="updateSpecification('kind', ($event.target as HTMLSelectElement).value)"
            ><option
              v-for="kind in (['yarn', 'thread', 'floss', 'other'] as MaterialKind[])"
              :key="kind"
              :value="kind"
            >{{ t(`materials.kinds.${kind}`) }}</option></select></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.productLine') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="1000"
              :value="assignment?.specification.productLine"
              @change="updateSpecification('productLine', ($event.target as HTMLInputElement).value)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.productName') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="1000"
              :value="assignment?.specification.productName"
              @change="updateSpecification('productName', ($event.target as HTMLInputElement).value)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.dyeLot') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="1000"
              :value="assignment?.specification.dyeLot"
              @change="updateSpecification('dyeLot', ($event.target as HTMLInputElement).value)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.fiberComposition') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="1000"
              :value="assignment?.specification.fiberComposition"
              @change="updateSpecification('fiberComposition', ($event.target as HTMLInputElement).value)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.unitLength', { unit: unitLabel }) }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.unitLengthMeters === undefined ? '' : displayLength(assignment.specification.unitLengthMeters)"
              @change="updateSpecificationNumber('unitLengthMeters', $event, true)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.unitWeight') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.unitWeightGrams ?? ''"
              @change="updateSpecificationNumber('unitWeightGrams', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.fullUnits') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="1"
              :value="assignment?.fullUnits ?? 0"
              @change="updateQuantity('fullUnits', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.partialLengthWithUnit', { unit: unitLabel }) }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment ? displayLength(assignment.partialLengthMeters) : 0"
              @change="updateQuantity('partialLengthMeters', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.gaugeStitches') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelGaugeStitches ?? ''"
              @change="updateSpecificationNumber('labelGaugeStitches', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.gaugeRows') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelGaugeRows ?? ''"
              @change="updateSpecificationNumber('labelGaugeRows', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.gaugeWidth') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelGaugeWidthCm ?? ''"
              @change="updateSpecificationNumber('labelGaugeWidthCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.gaugeHeight') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelGaugeHeightCm ?? ''"
              @change="updateSpecificationNumber('labelGaugeHeightCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.toolType') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="1000"
              :value="assignment?.specification.recommendedToolType"
              @change="updateSpecification('recommendedToolType', ($event.target as HTMLInputElement).value)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.toolSize') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.recommendedToolSizeMm ?? ''"
              @change="updateSpecificationNumber('recommendedToolSizeMm', $event)"
            ></label>
          </div>

          <h4 class="mt-2 font-bold">
            {{ t('materials.calibration.title') }}
          </h4>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.method') }}</span><select
              class="select select-bordered select-sm w-full"
              :value="assignment?.calibration.method ?? 'direct'"
              @change="changeCalibrationMethod"
            ><option value="direct">{{ t('materials.calibration.direct') }}</option><option value="swatch">{{ t('materials.calibration.swatch') }}</option></select></label>
            <label
              v-if="(assignment?.calibration.method ?? 'direct') === 'direct'"
              class="app-field"
            ><span class="app-field-label">{{ t('materials.calibration.lengthPerStitch', { unit: unitLabel }) }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.method === 'direct' && assignment.calibration.lengthPerStitchMeters !== undefined ? displayLength(assignment.calibration.lengthPerStitchMeters) : ''"
              @change="updateLengthCalibration('lengthPerStitchMeters', $event)"
            ></label>
            <template v-else-if="assignment?.calibration.method === 'swatch'">
              <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.swatchStitches') }}</span><input
                class="input input-bordered input-sm w-full"
                type="number"
                min="1"
                step="1"
                :value="assignment.calibration.stitches"
                @change="updateCalibration({ stitches: changedNumber($event) ?? 1 })"
              ></label>
              <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.swatchRows') }}</span><input
                class="input input-bordered input-sm w-full"
                type="number"
                min="1"
                step="1"
                :value="assignment.calibration.rows"
                @change="updateCalibration({ rows: changedNumber($event) ?? 1 })"
              ></label>
              <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.consumedLength', { unit: unitLabel }) }}</span><input
                class="input input-bordered input-sm w-full"
                type="number"
                min="0"
                step="any"
                :value="assignment.calibration.consumedLengthMeters === undefined ? '' : displayLength(assignment.calibration.consumedLengthMeters)"
                @change="updateLengthCalibration('consumedLengthMeters', $event)"
              ></label>
              <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.consumedWeight') }}</span><input
                class="input input-bordered input-sm w-full"
                type="number"
                min="0"
                step="any"
                :value="assignment.calibration.consumedWeightGrams ?? ''"
                @change="updateOptionalCalibration('consumedWeightGrams', $event)"
              ></label>
            </template>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.gaugeStitches') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.measuredGaugeStitches ?? ''"
              @change="updateOptionalCalibration('measuredGaugeStitches', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.gaugeRows') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.measuredGaugeRows ?? ''"
              @change="updateOptionalCalibration('measuredGaugeRows', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.gaugeWidth') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.measuredGaugeWidthCm ?? ''"
              @change="updateOptionalCalibration('measuredGaugeWidthCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.gaugeHeight') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.measuredGaugeHeightCm ?? ''"
              @change="updateOptionalCalibration('measuredGaugeHeightCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.measuredToolType') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="1000"
              :value="assignment?.calibration.measuredToolType ?? ''"
              @change="updateCalibration({ measuredToolType: ($event.target as HTMLInputElement).value || undefined })"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.measuredToolSize') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.measuredToolSizeMm ?? ''"
              @change="updateOptionalCalibration('measuredToolSizeMm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.strandCount') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="1"
              step="1"
              :value="assignment?.calibration.strandCount ?? ''"
              @change="updateOptionalCalibration('strandCount', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.waste') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.wastePercentage ?? 0"
              @change="updateCalibration({ wastePercentage: changedNumber($event) ?? 0 })"
            ></label>
          </div>

          <div
            v-if="assignment"
            class="rounded-box bg-base-200 p-3"
          >
            <h4 class="mb-2 font-semibold">
              {{ t('materials.requirements.title') }}
            </h4>
            <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredLength') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatLength(requirement?.requiredLengthMeters) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredUnits') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatNumber(requirement?.requiredUnits) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.availability') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatLength(requirement?.availableLengthMeters) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.shortageLength') }}
              </dt><dd
                class="font-medium tabular-nums"
                :class="requirement?.shortageLengthMeters ? 'text-error' : ''"
              >
                {{ formatLength(requirement?.shortageLengthMeters) }}
              </dd>
            </dl>
            <p
              v-if="!requirement?.complete"
              class="mt-2 text-sm text-warning"
              role="status"
            >
              {{ t(`materials.requirements.reasons.${requirement?.incompleteReason ?? 'missing-calibration'}`) }}
            </p>
          </div>
          <div
            v-if="assignment"
            class="flex flex-wrap gap-2"
          >
            <button
              class="btn btn-warning btn-sm"
              type="button"
              @click="recordUsage"
            >
              {{ t('materials.usage.record') }}
            </button>
            <button
              class="btn btn-error btn-outline btn-sm"
              type="button"
              @click="removeMaterial"
            >
              {{ t('materials.removeMaterial') }}
            </button>
          </div>
        </section>
      </div>

      <aside
        class="grid gap-4 rounded-box border border-base-300 bg-base-200/40 p-4 lg:sticky lg:top-0"
        aria-labelledby="switch-color-heading"
      >
        <div>
          <h3
            id="switch-color-heading"
            class="text-lg font-bold"
          >
            {{ t('controls.palette.switchColor') }}
          </h3>
          <p class="text-sm text-base-content/65">
            {{ t('materials.switchDescription') }}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="entry in pattern.paletteEntries.value.filter(entry => entry.color !== color)"
            :key="entry.color"
            class="size-10 rounded-box border border-base-content/25 shadow-sm"
            type="button"
            :style="{ backgroundColor: entry.color }"
            :aria-label="t('controls.palette.switchTo', { color: paletteLabel(entry, entry.color.toUpperCase()) })"
            @click="draftColor = entry.color"
          />
        </div>
        <VisualColorPicker v-model="draftColor" />
        <div class="flex items-center gap-2">
          <span
            class="size-9 rounded-box border border-base-content/25"
            :style="{ backgroundColor: draftColor }"
            aria-hidden="true"
          />
          <span class="font-mono text-xs">{{ draftColor.toUpperCase() }}</span>
          <button
            class="btn btn-primary btn-sm ml-auto"
            type="button"
            :disabled="draftColor === color"
            @click="applyColor"
          >
            {{ t('controls.palette.applyColor') }}
          </button>
        </div>
      </aside>
    </div>
  </AppModal>
</template>
