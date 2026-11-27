<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { WrittenInstructionFormat } from '../../../types/pattern'

defineEmits<{ instructions: [format: WrittenInstructionFormat] }>()
const { t } = useI18n({ useScope: 'global' })
</script>

<template>
  <li class="menu-title mt-1">
    {{ t('editor.print.instructionsTitle') }}
  </li>
  <li>
    <button
      type="button"
      @click="$emit('instructions', 'pdf')"
    >
      <span
        class="mdi mdi-file-pdf-box"
        aria-hidden="true"
      />{{ t('editor.print.instructionsPdf') }}
    </button>
  </li>
  <li>
    <button
      type="button"
      @click="$emit('instructions', 'text')"
    >
      <span
        class="mdi mdi-text-box-outline"
        aria-hidden="true"
      />{{ t('editor.print.instructionsText') }}
    </button>
  </li>
</template>
