<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'
import { MAX_LIVE_PART_NOTE_LENGTH, MAX_LIVE_PROJECT_NAME_LENGTH, MAX_LIVE_STITCHES } from '../../../types/livePattern'
import { localizedErrorMessage } from '../../../utils/appError'
import type { LiveProjectSession } from '../composables/useLiveProjects'
import { useLiveParts } from '../composables/useLiveParts'

const props = defineProps<{ session: LiveProjectSession }>()
const { t } = useI18n({ useScope: 'global' })
const project = props.session.project
const { active, canAdd, select, add, edit } = useLiveParts(project)
const mode = ref<'new' | 'edit' | null>(null)
const form = reactive({ title: '', note: '', castOnStitches: 0 })
const error = ref('')

function open(nextMode: 'new' | 'edit') {
  form.title = nextMode === 'edit' ? active.value.title : ''
  form.note = nextMode === 'edit' ? active.value.note : ''
  form.castOnStitches = 0
  error.value = ''
  mode.value = nextMode
}

function save() {
  error.value = ''
  try {
    if (mode.value === 'new') add(form)
    else if (mode.value === 'edit') edit(form.title, form.note)
    mode.value = null
  } catch (cause) {
    error.value = localizedErrorMessage(cause, t) ?? t('errors.liveProject.parts')
  }
}
</script>

<template>
  <section class="rounded-box border border-base-300 bg-base-100 p-4 shadow-sm sm:p-5">
    <div class="flex flex-wrap items-end gap-2">
      <label class="grid min-w-0 flex-1 gap-1 sm:max-w-xs">
        <span class="text-xs font-bold uppercase tracking-wider text-base-content/70">{{ t('livePattern.parts.active') }}</span>
        <select
          class="select w-full"
          :value="active.id"
          @change="select(($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="part in project.parts"
            :key="part.id"
            :value="part.id"
          >{{ part.title }}</option>
        </select>
      </label>
      <button
        type="button"
        class="btn btn-ghost"
        @click="open('edit')"
      >
        {{ t('livePattern.parts.edit') }}
      </button>
      <button
        type="button"
        class="btn btn-secondary"
        :disabled="!canAdd"
        @click="open('new')"
      >
        {{ t('livePattern.parts.new') }}
      </button>
    </div>
    <p
      v-if="active.note"
      class="mt-3 whitespace-pre-wrap break-words text-sm text-base-content/75"
    >
      {{ active.note }}
    </p>
  </section>

  <AppModal
    :open="mode !== null"
    :title="t(mode === 'edit' ? 'livePattern.parts.edit' : 'livePattern.parts.new')"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    size="sm"
    @close="mode = null"
  >
    <form
      id="live-part-form"
      class="app-page-stack"
      @submit.prevent="save"
    >
      <label class="grid gap-1">
        <span>{{ t('livePattern.parts.title') }}</span>
        <input
          v-model="form.title"
          class="input w-full"
          :maxlength="MAX_LIVE_PROJECT_NAME_LENGTH"
          required
          autofocus
        >
      </label>
      <label
        v-if="mode === 'new'"
        class="grid gap-1"
      >
        <span>{{ t('livePattern.parts.startingStitches') }}</span>
        <input
          v-model.number="form.castOnStitches"
          class="input w-full"
          type="number"
          min="0"
          :max="MAX_LIVE_STITCHES"
          aria-describedby="live-part-starting-stitches-help"
          required
        >
      </label>
      <p
        v-if="mode === 'new'"
        id="live-part-starting-stitches-help"
        class="text-sm text-base-content/70"
      >
        {{ t('livePattern.parts.startingStitchesHelp') }}
      </p>
      <label class="grid gap-1">
        <span>{{ t('livePattern.parts.note') }}</span>
        <textarea
          v-model="form.note"
          class="textarea w-full"
          :maxlength="MAX_LIVE_PART_NOTE_LENGTH"
        />
      </label>
      <p
        v-if="error"
        class="alert alert-error text-sm"
        role="alert"
      >
        {{ error }}
      </p>
    </form>
    <template #actions>
      <button
        type="submit"
        form="live-part-form"
        class="btn btn-secondary"
      >
        {{ t('livePattern.parts.save') }}
      </button>
    </template>
  </AppModal>
</template>
