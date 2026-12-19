<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'
import { MAX_LIVE_PART_NOTE_LENGTH, MAX_LIVE_PROJECT_NAME_LENGTH, MAX_LIVE_STITCHES } from '../../../types/livePattern'
import { localizedErrorMessage } from '../../../utils/appError'
import type { LiveProjectSession } from '../composables/useLiveProjects'
import { useLiveParts } from '../composables/useLiveParts'

const props = defineProps<{ session: LiveProjectSession }>()
const { t } = useI18n({ useScope: 'global' })
const project = props.session.project
const { active, canAdd, canRemove, select, add, edit, remove } = useLiveParts(project)
const mode = ref<'new' | 'edit' | 'remove' | null>(null)
const removeTarget = ref<{ id: string; title: string }>()
const removeButton = ref<HTMLButtonElement>()
const cancelRemoveButton = ref<HTMLButtonElement>()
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

async function requestRemove() {
  removeTarget.value = { id: active.value.id, title: active.value.title }
  error.value = ''
  mode.value = 'remove'
  await nextTick()
  cancelRemoveButton.value?.focus()
}

async function cancelRemove() {
  mode.value = 'edit'
  error.value = ''
  await nextTick()
  removeButton.value?.focus()
}

function confirmRemove() {
  if (!removeTarget.value) return
  try {
    if (remove(removeTarget.value.id)) mode.value = null
    else error.value = t('errors.liveProject.parts')
  } catch (cause) {
    error.value = localizedErrorMessage(cause, t) ?? t('errors.liveProject.parts')
  }
}
</script>

<template>
  <section class="card border border-base-300 bg-base-100 app-card-body">
    <div class="flex flex-wrap items-end gap-2">
      <label class="grid min-w-0 flex-1 gap-1 sm:max-w-xs">
        <span class="text-xs font-bold uppercase tracking-wider text-base-content/70">{{ t('livePattern.parts.active') }}</span>
        <select
          class="select min-h-11 w-full"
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
        class="btn btn-ghost min-h-11"
        @click="open('edit')"
      >
        {{ t('livePattern.parts.edit') }}
      </button>
      <button
        type="button"
        class="btn btn-secondary min-h-11"
        :disabled="!canAdd"
        @click="open('new')"
      >
        {{ t('livePattern.parts.new') }}
      </button>
    </div>
    <p
      v-if="active.note"
      class="whitespace-pre-wrap break-words text-sm text-base-content/75"
    >
      {{ active.note }}
    </p>
  </section>

  <AppModal
    :open="mode !== null"
    :title="t(mode === 'remove' ? 'livePattern.parts.removeTitle' : mode === 'edit' ? 'livePattern.parts.edit' : 'livePattern.parts.new')"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    size="sm"
    @close="mode === 'remove' ? cancelRemove() : mode = null"
  >
    <p v-if="mode === 'remove'">
      {{ t('livePattern.parts.removeMessage', { name: removeTarget?.title }) }}
    </p>
    <form
      v-else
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
    </form>
    <p
      v-if="error"
      class="alert alert-error mt-3 text-sm"
      role="alert"
    >
      {{ error }}
    </p>
    <template #actions>
      <template v-if="mode === 'remove'">
        <button
          ref="cancelRemoveButton"
          type="button"
          class="btn"
          @click="cancelRemove"
        >
          {{ t('livePattern.common.cancel') }}
        </button>
        <button
          type="button"
          class="btn btn-error"
          @click="confirmRemove"
        >
          {{ t('livePattern.parts.remove') }}
        </button>
      </template>
      <template v-else>
        <button
          v-if="mode === 'edit' && canRemove"
          ref="removeButton"
          type="button"
          class="btn btn-outline btn-error mr-auto"
          @click="requestRemove"
        >
          {{ t('livePattern.parts.remove') }}
        </button>
        <button
          type="submit"
          form="live-part-form"
          class="btn btn-secondary"
        >
          {{ t('livePattern.parts.save') }}
        </button>
      </template>
    </template>
  </AppModal>
</template>
