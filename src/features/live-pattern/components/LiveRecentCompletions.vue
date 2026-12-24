<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ rows: { row: number; time: number }[] }>()
const { d, n, t } = useI18n({ useScope: 'global' })
</script>

<template>
  <ul
    v-if="rows.length"
    class="screen-only space-y-0.5 text-xs tabular-nums text-base-content/75"
    :aria-label="t('livePattern.counter.recentCompletions')"
  >
    <li
      v-for="{ row, time } in rows"
      :key="row"
    >
      {{ t('livePattern.counter.rowNumber', { count: n(row, 'integer') }) }} ·
      <time
        :datetime="new Date(time).toISOString()"
        :title="d(time, 'short')"
      >{{ d(time, 'completionTime') }}</time>
    </li>
  </ul>
</template>
