<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { NotificationKind } from '../../../shared/composables/useNotifications'
import AppModal from '../../../shared/ui/AppModal.vue'
import type { MaterialCalibration, MaterialKind, MaterialStitchProfile, MaterialTechnique, MaterialToolSizeSystem, PatternMaterialAssignment } from '../../../types/materials'
import type { PatternGrid } from '../../../types/pattern'
import { paletteLabel, paletteMap } from '../../../utils/palette'
import type { PatternState } from '../../editor/composables/usePattern'
import VisualColorPicker from '../../palette/components/VisualColorPicker.vue'
import { useMaterialUnitPreference } from '../composables/useMaterialUnitPreference'
import { calculateMaterialRequirements, gramsToOunces, metersToYards, ouncesToGrams, yardsToMeters } from '../domain/materialCalculations'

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
const { unit, setUnit, weightUnit, setWeightUnit } = useMaterialUnitPreference()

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
const weightUnitLabel = computed(() => t(`materials.units.${weightUnit.value}`))
const numberFormatter = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
const stitchProfileOptions = computed<MaterialStitchProfile[]>(() => {
  const technique = assignment.value?.specification.technique ?? defaultTechnique()
  if (technique === 'knitting') return ['stockinette', 'garter', 'ribbing', 'cables', 'brioche', 'knit-lace']
  if (technique === 'crochet') return ['slip-stitch', 'single-crochet', 'half-double-crochet', 'double-crochet', 'treble-crochet', 'open-crochet']
  return ['other']
})

watch(() => [props.open, props.color] as const, ([open, color]) => {
  if (open) draftColor.value = color
})

function defaultAssignment(): PatternMaterialAssignment {
  const technique = defaultTechnique()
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
      technique,
      stitchProfile: technique === 'crochet' ? 'single-crochet' : 'stockinette',
      recommendedToolType: '',
      toolSizeSystem: 'metric',
      recommendedToolSizeMin: '',
      recommendedToolSizeMax: '',
      labelTensionToolSize: '',
      notes: paletteEntry.value?.notes ?? '',
    },
    calibration: { method: 'gauge-comparison', plannedToolSize: '', wastePercentage: 0 },
  }
}

function defaultTechnique(): MaterialTechnique {
  return props.pattern.project.value.previewStitch === 'single-crochet' ? 'crochet' : 'knitting'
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

function updateTechnique(event: Event) {
  const technique = (event.target as HTMLSelectElement).value as MaterialTechnique
  const stitchProfile: MaterialStitchProfile = technique === 'knitting' ? 'stockinette' : technique === 'crochet' ? 'single-crochet' : 'other'
  const material = currentAssignment()
  saveAssignment({ ...material, specification: { ...material.specification, technique, stitchProfile } })
}

function changedNumber(event: Event) {
  const value = (event.target as HTMLInputElement).value
  return value === '' ? undefined : Number(value)
}

function updateSpecificationNumber(field: 'unitLengthMeters' | 'unitWeightGrams' | 'labelTensionStitches' | 'labelTensionRows' | 'labelTensionWidthCm' | 'labelTensionHeightCm', event: Event, conversion?: 'length' | 'weight') {
  const value = changedNumber(event)
  updateSpecification(field, value === undefined ? undefined : conversion === 'length' ? storedLength(value) : conversion === 'weight' ? storedWeight(value) : value)
}

function updateCalibration(updates: Partial<MaterialCalibration>) {
  const material = currentAssignment()
  try {
    props.pattern.setMaterialAssignment({ ...material, calibration: { ...material.calibration, ...updates } as MaterialCalibration })
  } catch {
    emit('notify', t('materials.errors.invalidCalibration'), 'error')
  }
}

function updateSwatchMeasurement(field: 'stitches' | 'rows' | 'widthCm' | 'heightCm', event: Event) {
  updateCalibration({ [field]: changedNumber(event) })
}

function displayLength(meters: number) {
  return unit.value === 'yards' ? metersToYards(meters) : meters
}

function storedLength(length: number) {
  return unit.value === 'yards' ? yardsToMeters(length) : length
}

function displayWeight(grams: number) {
  return weightUnit.value === 'ounces' ? gramsToOunces(grams) : grams
}

function storedWeight(weight: number) {
  return weightUnit.value === 'ounces' ? ouncesToGrams(weight) : weight
}

function formatNumber(value: number | undefined) {
  return value === undefined ? t('materials.common.notAvailable') : numberFormatter.value.format(value)
}

function formatLength(value: number | undefined) {
  return value === undefined ? t('materials.common.notAvailable') : `${formatNumber(displayLength(value))} ${unitLabel.value}`
}

function formatWeight(value: number | undefined) {
  return value === undefined ? t('materials.common.notAvailable') : `${formatNumber(displayWeight(value))} ${weightUnitLabel.value}`
}

function removeMaterial() {
  props.pattern.removeMaterialAssignment(props.color)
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
            <div class="flex flex-wrap gap-2">
              <fieldset
                class="join"
                :aria-label="t('materials.units.lengthLabel')"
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
              <fieldset
                class="join"
                :aria-label="t('materials.units.weightLabel')"
              >
                <button
                  v-for="option in (['grams', 'ounces'] as const)"
                  :key="option"
                  class="btn btn-sm join-item"
                  :class="weightUnit === option ? 'btn-primary' : 'btn-ghost border-base-300'"
                  type="button"
                  :aria-pressed="weightUnit === option"
                  @click="setWeightUnit(option)"
                >
                  {{ t(`materials.units.${option}`) }}
                </button>
              </fieldset>
            </div>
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
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.technique') }}</span><select
              class="select select-bordered select-sm w-full"
              :value="assignment?.specification.technique ?? defaultTechnique()"
              @change="updateTechnique"
            ><option
              v-for="technique in (['knitting', 'crochet', 'other'] as MaterialTechnique[])"
              :key="technique"
              :value="technique"
            >{{ t(`materials.techniques.${technique}`) }}</option></select></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.stitchProfile') }}</span><select
              class="select select-bordered select-sm w-full"
              :value="assignment?.specification.stitchProfile ?? stitchProfileOptions[0]"
              @change="updateSpecification('stitchProfile', ($event.target as HTMLSelectElement).value as MaterialStitchProfile)"
            ><option
              v-for="profile in stitchProfileOptions"
              :key="profile"
              :value="profile"
            >{{ t(`materials.stitchProfiles.${profile}`) }}</option></select></label>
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
              @change="updateSpecificationNumber('unitLengthMeters', $event, 'length')"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.unitWeight', { unit: weightUnitLabel }) }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.unitWeightGrams === undefined ? '' : displayWeight(assignment.specification.unitWeightGrams)"
              @change="updateSpecificationNumber('unitWeightGrams', $event, 'weight')"
            ></label>
          </div>

          <h4 class="mt-2 font-bold">
            {{ t('materials.labelTension.title') }}
          </h4>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.toolType') }}</span><select
              class="select select-bordered select-sm w-full"
              :value="assignment?.specification.recommendedToolType ?? ''"
              @change="updateSpecification('recommendedToolType', ($event.target as HTMLSelectElement).value)"
            ><option value="">{{ t('materials.common.notSpecified') }}</option><option value="knitting-needles">{{ t('materials.tools.knittingNeedles') }}</option><option value="crochet-hook">{{ t('materials.tools.crochetHook') }}</option><option value="other">{{ t('materials.tools.other') }}</option></select></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.toolSizeSystem') }}</span><select
              class="select select-bordered select-sm w-full"
              :value="assignment?.specification.toolSizeSystem ?? 'metric'"
              @change="updateSpecification('toolSizeSystem', ($event.target as HTMLSelectElement).value as MaterialToolSizeSystem)"
            ><option value="metric">{{ t('materials.toolSystems.metric') }}</option><option value="us">{{ t('materials.toolSystems.us') }}</option></select></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.recommendedToolMin') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="100"
              :value="assignment?.specification.recommendedToolSizeMin"
              @change="updateSpecification('recommendedToolSizeMin', ($event.target as HTMLInputElement).value)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.fields.recommendedToolMax') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="100"
              :value="assignment?.specification.recommendedToolSizeMax"
              @change="updateSpecification('recommendedToolSizeMax', ($event.target as HTMLInputElement).value)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.labelTension.width') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelTensionWidthCm ?? ''"
              @change="updateSpecificationNumber('labelTensionWidthCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.labelTension.height') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelTensionHeightCm ?? ''"
              @change="updateSpecificationNumber('labelTensionHeightCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.labelTension.stitches') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelTensionStitches ?? ''"
              @change="updateSpecificationNumber('labelTensionStitches', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.labelTension.rows') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.specification.labelTensionRows ?? ''"
              @change="updateSpecificationNumber('labelTensionRows', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.labelTension.toolSize') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="100"
              :value="assignment?.specification.labelTensionToolSize"
              @change="updateSpecification('labelTensionToolSize', ($event.target as HTMLInputElement).value)"
            ></label>
          </div>

          <h4 class="mt-2 font-bold">
            {{ t('materials.calibration.title') }}
          </h4>
          <p class="text-sm text-base-content/65">
            {{ t('materials.calibration.description') }}
          </p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.plannedToolSize') }}</span><input
              class="input input-bordered input-sm w-full"
              maxlength="100"
              :value="assignment?.calibration.plannedToolSize ?? ''"
              @change="updateCalibration({ plannedToolSize: ($event.target as HTMLInputElement).value })"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.swatchWidth') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.widthCm ?? ''"
              @change="updateSwatchMeasurement('widthCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.swatchHeight') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="0"
              step="any"
              :value="assignment?.calibration.heightCm ?? ''"
              @change="updateSwatchMeasurement('heightCm', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.swatchStitches') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="1"
              step="1"
              :value="assignment?.calibration.stitches ?? ''"
              @change="updateSwatchMeasurement('stitches', $event)"
            ></label>
            <label class="app-field"><span class="app-field-label">{{ t('materials.calibration.swatchRows') }}</span><input
              class="input input-bordered input-sm w-full"
              type="number"
              min="1"
              step="1"
              :value="assignment?.calibration.rows ?? ''"
              @change="updateSwatchMeasurement('rows', $event)"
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
            <h5 class="mb-1 flex items-center gap-1 text-sm font-semibold">
              <span>{{ t('materials.requirements.labelEstimate') }}</span>
              <span
                class="tooltip tooltip-right font-normal"
                :data-tip="t('materials.requirements.disclaimer')"
              >
                <button
                  class="btn btn-ghost btn-circle btn-xs text-warning"
                  type="button"
                  :aria-label="t('materials.requirements.estimateWarning')"
                >
                  <span
                    class="mdi mdi-alert-circle-outline text-base"
                    aria-hidden="true"
                  />
                </button>
              </span>
            </h5>
            <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredLength') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatLength(requirement?.labelRequiredLengthMeters) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredUnits') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatNumber(requirement?.labelRequiredUnits) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredWeight') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatWeight(requirement?.labelRequiredWeightGrams) }}
              </dd>
            </dl>
            <h5 class="mb-1 mt-3 flex items-center gap-1 text-sm font-semibold">
              <span>{{ t('materials.requirements.personalEstimate') }}</span>
              <span
                class="tooltip tooltip-right font-normal"
                :data-tip="t('materials.requirements.disclaimer')"
              >
                <button
                  class="btn btn-ghost btn-circle btn-xs text-warning"
                  type="button"
                  :aria-label="t('materials.requirements.estimateWarning')"
                >
                  <span
                    class="mdi mdi-alert-circle-outline text-base"
                    aria-hidden="true"
                  />
                </button>
              </span>
            </h5>
            <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredLength') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatLength(requirement?.personalRequiredLengthMeters) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredUnits') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatNumber(requirement?.personalRequiredUnits) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.requiredWeight') }}
              </dt><dd class="font-medium tabular-nums">
                {{ formatWeight(requirement?.personalRequiredWeightGrams) }}
              </dd>
              <dt class="text-base-content/60">
                {{ t('materials.requirements.gaugeAdjustment') }}
              </dt><dd class="font-medium tabular-nums">
                {{ requirement?.gaugeAdjustmentFactor === undefined ? t('materials.common.notAvailable') : `${formatNumber(requirement.gaugeAdjustmentFactor * 100)}%` }}
              </dd>
            </dl>
            <p
              v-if="requirement?.personalIncompleteReason"
              class="mt-2 text-sm text-base-content/65"
            >
              {{ t(`materials.requirements.personalReasons.${requirement.personalIncompleteReason}`) }}
            </p>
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
