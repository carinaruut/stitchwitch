<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LiveLegendMeaning } from '../domain/liveLegend'

defineProps<{ entries: LiveLegendMeaning[] }>()
const { t } = useI18n({ useScope: 'global' })
const id = useId()
const open = ref(false)
const hover = ref(false)
const focused = ref(false)
const suppressed = ref(false)

function close() {
  open.value = false
  suppressed.value = true
}
</script>

<template>
  <span
    v-if="entries.length"
    class="relative inline-flex align-middle"
    @mouseenter="hover = true; suppressed = false"
    @mouseleave="hover = false"
  >
    <button
      type="button"
      class="btn btn-ghost btn-circle btn-sm"
      :aria-label="t('livePattern.legend.rowHelp')"
      :aria-describedby="id"
      @focus="focused = true; suppressed = false"
      @blur="focused = false; close()"
      @click="open ? close() : (open = true, suppressed = false)"
      @keydown.esc.stop="close"
    >
      <span
        class="mdi mdi-help-circle-outline text-lg"
        aria-hidden="true"
      />
    </button>
    <span
      :id="id"
      role="tooltip"
      :class="!suppressed && (open || hover || focused) ? 'absolute top-full right-0 z-30 w-56 max-w-[65vw] rounded-box border border-base-300 bg-base-100 p-3 text-left shadow-lg' : 'sr-only'"
    >
      <span
        v-for="entry in entries"
        :key="entry.abbreviation"
        class="block whitespace-pre-wrap break-words"
      >
        <strong>{{ entry.abbreviation }}:</strong> {{ entry.description }}
      </span>
    </span>
  </span>
</template>
