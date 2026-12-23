<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { MAX_LIVE_STITCHES, type LiveLegendEntry } from '../../../types/livePattern'
import { defaultLegendGroups } from '../domain/liveLegend'

const props = defineProps<{ legend?: readonly LiveLegendEntry[]; missing?: readonly string[]; manual?: boolean }>()
const total = defineModel<number | string>('total', { required: true })
const { t } = useI18n({ useScope: 'global' })
const inputId = useId()
const hintId = useId()
const manualId = useId()
const hovered = ref(false)
const focused = ref(false)
const pinned = ref(false)
const dismissed = ref(false)
const showHint = computed(() => !dismissed.value && (hovered.value || focused.value || pinned.value))
const groups = computed(() => [
  { key: 'custom', entries: props.legend?.filter(entry => !entry.builtIn) ?? [] },
  ...defaultLegendGroups(t, props.legend),
].filter(group => group.entries.length))

function hoverHint(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  hovered.value = true
  dismissed.value = false
}

function focusHint(event: FocusEvent) {
  focused.value = (event.target as HTMLElement).matches(':focus-visible')
  dismissed.value = false
}

function dismissHint() {
  pinned.value = false
  dismissed.value = true
}

function escapeHint(event: KeyboardEvent) {
  if (!showHint.value) return
  event.stopPropagation()
  dismissHint()
}
</script>

<template>
  <div
    class="app-field"
    @keydown.esc="escapeHint"
  >
    <div class="relative flex items-center gap-1">
      <label
        :for="inputId"
        class="app-field-label"
      >{{ t('livePattern.stitches.notation') }}</label>
      <span
        class="inline-flex"
        @pointerenter="hoverHint"
        @pointerleave="hovered = false"
      >
        <button
          type="button"
          class="btn btn-ghost btn-circle btn-sm"
          :aria-label="t('livePattern.stitches.notationHelp')"
          :aria-describedby="hintId"
          @focus="focusHint"
          @blur="focused = false; dismissHint()"
          @click="pinned ? dismissHint() : (pinned = true, dismissed = false)"
        >
          <span
            class="mdi mdi-help-circle-outline text-lg"
            aria-hidden="true"
          />
        </button>
        <span
          v-show="showHint"
          :id="hintId"
          role="tooltip"
          class="absolute top-full left-0 z-30 w-full max-w-sm rounded-box border border-base-300 bg-base-100 p-3 text-sm shadow-lg"
        >{{ t('livePattern.stitches.notationHint') }}</span>
      </span>
    </div>
    <slot :input-id="inputId" />
    <div aria-live="polite">
      <p
        v-if="missing?.length"
        class="text-sm wrap-anywhere"
      >
        {{ t('livePattern.stitches.missingLegend', { terms: missing.join(', ') }) }}
      </p>
    </div>
    <label
      v-if="manual"
      class="app-field mt-2"
    >
      <span class="app-field-label">{{ t('livePattern.stitches.manualTotal') }}</span>
      <input
        v-model.number="total"
        class="input w-full"
        type="number"
        min="0"
        :max="MAX_LIVE_STITCHES"
        step="1"
        required
        :aria-describedby="manualId"
      >
      <span
        :id="manualId"
        class="text-sm text-base-content/70"
      >{{ t('livePattern.stitches.manualTotalHint') }}</span>
    </label>
    <details class="mt-2 rounded-box border border-base-300 bg-base-200/50 text-sm">
      <summary class="min-h-11 cursor-pointer rounded-box px-3 py-3 font-semibold">
        {{ t('livePattern.legend.title') }}
      </summary>
      <section
        v-for="group in groups"
        :key="group.key"
        class="space-y-2 border-t border-base-300 p-3"
      >
        <h3 class="font-semibold">
          {{ t(`livePattern.legend.groups.${group.key}`) }}
        </h3>
        <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 wrap-anywhere">
          <template
            v-for="entry in group.entries"
            :key="entry.abbreviation"
          >
            <dt class="font-mono font-semibold">
              {{ entry.abbreviation }}
            </dt>
            <dd class="whitespace-pre-wrap">
              {{ entry.description }}
            </dd>
          </template>
        </dl>
      </section>
    </details>
  </div>
</template>
