<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'
import { MAX_LIVE_PROJECT_NAME_LENGTH, MAX_LIVE_STITCHES, type NewLiveProject } from '../../../types/livePattern'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ create: [project: NewLiveProject]; cancel: [] }>()
const { locale, t } = useI18n({ useScope: 'global' })
const defaultName = ref(t('livePattern.newProject.defaultName'))
const form = reactive<Required<NewLiveProject>>({ name: defaultName.value, castOnStitches: 0 })
const error = ref(false)

watch(() => props.open, (open) => {
  if (!open) return
  error.value = false
  form.name = defaultName.value
  form.castOnStitches = 0
})
watch(locale, () => {
  const nextDefault = t('livePattern.newProject.defaultName')
  if (form.name === defaultName.value) form.name = nextDefault
  defaultName.value = nextDefault
})

function submit() {
  const name = form.name.trim()
  if (!name) {
    error.value = true
    return
  }
  emit('create', { name, castOnStitches: form.castOnStitches })
}
</script>

<template>
  <AppModal
    :open="open"
    :title="t('livePattern.newProject.title')"
    :description="t('livePattern.newProject.description')"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    size="base"
    :show-close-button="false"
    @close="$emit('cancel')"
  >
    <form
      id="new-live-project-form"
      class="app-page-stack"
      @submit.prevent="submit"
    >
      <div
        v-if="error"
        class="alert alert-error text-sm"
        role="alert"
      >
        {{ t('livePattern.newProject.nameRequired') }}
      </div>
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.newProject.name') }}</span>
        <input
          v-model="form.name"
          class="input input-bordered w-full"
          type="text"
          required
          :maxlength="MAX_LIVE_PROJECT_NAME_LENGTH"
          autofocus
        >
      </label>
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.newProject.castOnStitches') }}</span>
        <input
          v-model.number="form.castOnStitches"
          class="input input-bordered w-full"
          type="number"
          required
          min="0"
          :max="MAX_LIVE_STITCHES"
          inputmode="numeric"
        >
        <span class="app-toggle-description">{{ t('livePattern.newProject.castOnHint') }}</span>
      </label>
    </form>
    <template #actions>
      <button
        class="btn"
        type="button"
        @click="$emit('cancel')"
      >
        {{ t('livePattern.common.cancel') }}
      </button>
      <button
        class="btn btn-secondary"
        type="submit"
        form="new-live-project-form"
      >
        {{ t('livePattern.newProject.create') }}
      </button>
    </template>
  </AppModal>
</template>
