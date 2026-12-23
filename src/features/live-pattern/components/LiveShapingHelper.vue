<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LiveLegendEntry, LiveStitchTechnique } from '../../../types/livePattern'
import { localizedErrorMessage } from '../../../utils/appError'
import { distributeShaping, formatShapingRow, isMakeOne, MAX_SHAPING_CHANGES, shapingTechniques, type ShapingChange, type ShapingDivision, type ShapingMode } from '../domain/shaping'

const props = defineProps<{
  incoming: number
  legend?: LiveLegendEntry[]
  initialMode?: ShapingMode
  existingDivision?: ShapingDivision
  groupRepeats?: boolean
}>()
const emit = defineEmits<{ cancel: []; copy: [notation: string] }>()
const { n, t } = useI18n({ useScope: 'global' })
const existing = props.existingDivision
const availableTechniques = computed(() => shapingTechniques.filter(option =>
  !props.legend?.some(entry => !entry.builtIn && entry.abbreviation === option.toUpperCase())))
const count = ref(existing?.changes.length ?? 1)
const countInput = ref<HTMLInputElement | null>(null)
const technique = ref<LiveStitchTechnique>(existing?.changes[0]?.technique ?? 'M1L')
const keepEdges = ref(false)
const hasMakeOneAtMarker = existing?.changes.some(({ after, technique }) =>
  isMakeOne(technique) && (after === 0 || after === props.incoming))
const mode = ref<ShapingMode>(hasMakeOneAtMarker ? 'circular' : (props.initialMode ?? 'flat'))
const changes = ref<ShapingChange[]>(existing?.changes.map(change => ({ ...change })) ?? [])
const layoutError = ref('')

function distribute() {
  try {
    changes.value = distributeShaping(props.incoming, count.value, technique.value, keepEdges.value, mode.value, props.legend)
    layoutError.value = ''
  } catch (error) {
    changes.value = []
    layoutError.value = localizedErrorMessage(error, t) ?? t('errors.liveProject.shapingFit')
  }
}

watch([() => props.incoming, count, technique, keepEdges, mode], distribute, { immediate: !existing })
onMounted(() => countInput.value?.focus())

const preview = computed<
  { notation: string; result: number; error?: never }
  | { error: string; notation?: never; result?: never }
>(() => {
  if (layoutError.value) return { error: layoutError.value }
  if (existing?.notation && changes.value.length === existing.changes.length && changes.value.every((change, index) =>
    change.after === existing.changes[index]?.after && change.technique === existing.changes[index]?.technique)) {
    return { notation: existing.notation, result: existing.result }
  }
  try {
    return formatShapingRow(props.incoming, changes.value, keepEdges.value, mode.value, props.legend, props.groupRepeats)
  } catch (error) {
    return { error: localizedErrorMessage(error, t) ?? t('errors.liveProject.shapingFit') }
  }
})

function copy() {
  if (preview.value.notation) emit('copy', preview.value.notation)
}
</script>

<template>
  <form
    id="live-shaping-form"
    class="app-page-stack"
    @submit.prevent="copy"
  >
    <p class="font-semibold">
      {{ t('livePattern.stitches.rowStartsWith', { count: n(incoming, 'integer') }) }}
    </p>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.shaping.count') }}</span>
        <input
          ref="countInput"
          v-model.number="count"
          type="number"
          class="input w-full"
          min="1"
          :max="MAX_SHAPING_CHANGES"
          required
        >
      </label>
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.shaping.defaultTechnique') }}</span>
        <select
          v-model="technique"
          class="select w-full"
        >
          <option
            v-for="option in availableTechniques"
            :key="option"
            :value="option"
          >{{ option }}</option>
        </select>
      </label>
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.knittingMode.label') }}</span>
        <select
          v-model="mode"
          class="select w-full"
        >
          <option value="flat">{{ t('livePattern.knittingMode.flat') }}</option>
          <option value="circular">{{ t('livePattern.knittingMode.circular') }}</option>
        </select>
      </label>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <label
        v-if="mode === 'flat'"
        class="flex items-center gap-2"
      >
        <input
          v-model="keepEdges"
          class="checkbox"
          type="checkbox"
        >
        {{ t('livePattern.shaping.keepEdges') }}
      </label>
      <button
        class="btn btn-ghost ml-auto min-h-11"
        type="button"
        @click="distribute"
      >
        {{ t('livePattern.shaping.redistribute') }}
      </button>
    </div>
    <p class="text-sm text-base-content/75">
      {{ t(mode === 'circular' ? 'livePattern.shaping.circularPositionHint' : 'livePattern.shaping.positionHint') }}
    </p>
    <ol
      v-if="changes.length"
      class="grid gap-2"
      :aria-label="t('livePattern.shaping.changes')"
    >
      <li
        v-for="(change, index) in changes"
        :key="index"
        class="grid grid-cols-[auto_1fr_1fr] items-end gap-2"
      >
        <span class="pb-2 font-semibold tabular-nums">{{ n(index + 1, 'integer') }}.</span>
        <label class="app-field min-w-0">
          <span class="app-field-label">{{ t('livePattern.shaping.position') }}</span>
          <input
            v-model.number="change.after"
            type="number"
            class="input w-full"
            min="0"
            :max="incoming"
            required
            :aria-label="t('livePattern.shaping.changePosition', { number: n(index + 1, 'integer') })"
          >
        </label>
        <label class="app-field min-w-0">
          <span class="app-field-label">{{ t('livePattern.shaping.technique') }}</span>
          <select
            v-model="change.technique"
            class="select w-full"
            :aria-label="t('livePattern.shaping.changeTechnique', { number: n(index + 1, 'integer') })"
          >
            <option
              v-for="option in availableTechniques"
              :key="option"
              :value="option"
            >{{ option }}</option>
          </select>
        </label>
      </li>
    </ol>
    <div aria-live="polite">
      <p
        v-if="preview.error"
        class="alert alert-error"
      >
        {{ preview.error }}
      </p>
      <div
        v-else-if="preview.notation"
        class="rounded-box bg-base-200 p-3"
      >
        <p class="font-semibold">
          {{ t('livePattern.shaping.preview') }}
        </p>
        <p class="break-words font-mono">
          {{ preview.notation }}
        </p>
        <p class="mt-1 text-sm">
          {{ t('livePattern.stitches.result', { count: n(preview.result, 'integer') }) }}
        </p>
      </div>
    </div>
    <p class="text-sm text-base-content/75">
      {{ t('livePattern.shaping.copyHint') }}
    </p>
    <div class="flex flex-wrap justify-end gap-2">
      <button
        type="button"
        class="btn"
        @click="emit('cancel')"
      >
        {{ t('livePattern.common.cancel') }}
      </button>
      <button
        type="submit"
        class="btn btn-secondary"
        :disabled="!preview.notation"
      >
        {{ t('livePattern.shaping.copy') }}
      </button>
    </div>
  </form>
</template>
