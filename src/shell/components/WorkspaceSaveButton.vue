<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineEmits<{ save: [] }>()
const { t } = useI18n({ useScope: 'global' })
</script>

<template>
  <div
    class="tooltip"
    :data-tip="t('editor.nav.saveProject')"
  >
    <button
      class="btn btn-ghost btn-sm"
      type="button"
      :aria-label="t('editor.nav.saveProject')"
      aria-keyshortcuts="Control+S Meta+S"
      @click="$emit('save')"
    >
      <span
        class="mdi mdi-content-save-outline text-xl text-success"
        aria-hidden="true"
      />
    </button>
  </div>
</template>
