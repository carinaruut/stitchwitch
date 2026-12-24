<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'
import { localizedErrorMessage } from '../../../utils/appError'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS } from '../../../types/livePattern'
import type { LiveProjectSession } from '../composables/useLiveProjects'
import { useLivePattern } from '../composables/useLivePattern'
import { liveRowShortcut } from '../domain/shortcuts'
import LiveRecentCompletions from './LiveRecentCompletions.vue'

const props = defineProps<{ session: LiveProjectSession }>()
const { n, t } = useI18n({ useScope: 'global' })
const resetOpen = ref(false)
const editingCount = ref(false)
const countInput = ref<HTMLInputElement | null>(null)
const countTrigger = ref<HTMLButtonElement | null>(null)
const completeError = ref('')
const live = useLivePattern(props.session.project)
const mainCounter = ref<HTMLElement | null>(null)
const showFloating = ref(false)
let observer: IntersectionObserver | undefined

onMounted(() => {
  if (!mainCounter.value) return
  observer = new IntersectionObserver(([entry]) => {
    if (entry) showFloating.value = !entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0)
  })
  observer.observe(mainCounter.value)
})

onBeforeUnmount(() => observer?.disconnect())

function completeRow() {
  completeError.value = ''
  try {
    live.increment()
  } catch (error) {
    completeError.value = localizedErrorMessage(error, t) ?? t('livePattern.stitches.invalidChange')
  }
}

function handleCounterKey(event: KeyboardEvent) {
  const action = liveRowShortcut(event)
  if (!action || editingCount.value || document.querySelector('[aria-modal="true"]')) return
  event.preventDefault()
  if (action === 'increment') completeRow()
  else live.decrement()
}

function confirmReset() {
  live.reset()
  resetOpen.value = false
}

async function editCount() {
  editingCount.value = true
  await nextTick()
  countInput.value?.focus()
  countInput.value?.select()
}

async function finishCountEdit(action: 'enter' | 'blur' | 'cancel') {
  const input = countInput.value
  if (!editingCount.value || !input) return
  if (action !== 'cancel') {
    if (input.validity.valid && live.setCompletedRows(input.valueAsNumber)) {
      completeError.value = ''
    } else if (action === 'enter') {
      input.reportValidity()
      return
    }
  }
  editingCount.value = false
  if (action !== 'blur') {
    await nextTick()
    countTrigger.value?.focus()
  }
}
</script>

<template>
  <section
    ref="mainCounter"
    class="card overflow-hidden border border-base-300 bg-base-100"
    :aria-label="t('livePattern.guide.counter.title')"
    @keydown="handleCounterKey"
  >
    <div class="grid lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.7fr)]">
      <div class="relative overflow-hidden bg-primary p-5 text-primary-content sm:p-8">
        <span
          class="pointer-events-none absolute -right-12 -top-16 size-48 rounded-full border-[2rem] border-primary-content/10"
          aria-hidden="true"
        />
        <div class="relative">
          <p class="text-xs font-bold uppercase tracking-[0.2em] opacity-70">
            {{ t('livePattern.counter.completed') }}
          </p>
          <div class="mt-2 font-mono text-7xl font-black leading-none tracking-tighter tabular-nums sm:text-8xl">
            <input
              v-if="editingCount"
              ref="countInput"
              class="block w-full rounded-sm bg-transparent p-0 leading-none outline-2 outline-primary-content/60 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              type="number"
              inputmode="numeric"
              :aria-label="t('livePattern.counter.countLabel')"
              :value="live.completedRows.value"
              min="0"
              :max="MAX_LIVE_PROJECT_COMPLETED_ROWS"
              step="1"
              required
              @keydown.enter.prevent="finishCountEdit('enter')"
              @keydown.esc.prevent="finishCountEdit('cancel')"
              @blur="finishCountEdit('blur')"
            >
            <button
              v-else
              ref="countTrigger"
              class="block cursor-text rounded-sm text-left decoration-2 underline-offset-8 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
              type="button"
              :aria-label="t('livePattern.counter.editCount', { count: n(live.completedRows.value, 'integer') })"
              :title="t('livePattern.counter.editCount', { count: n(live.completedRows.value, 'integer') })"
              @click="editCount"
            >
              <output :aria-label="t('livePattern.counter.completedRowsValue', { count: n(live.completedRows.value, 'integer') })">{{ n(live.completedRows.value, 'integer') }}</output>
            </button>
          </div>
          <p class="mt-3 text-lg font-semibold opacity-80">
            {{ t('livePattern.counter.rowsWorked') }}
          </p>
        </div>
      </div>

      <div class="flex flex-col justify-between gap-5 p-4 sm:p-8">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-base-content/50">
            {{ t('livePattern.counter.nextRow') }}
          </p>
          <p class="mt-1 text-3xl font-bold">
            {{ t('livePattern.counter.rowNumber', { count: n(live.nextRow.value, 'integer') }) }}
          </p>
        </div>

        <div class="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-2 sm:grid-cols-[4rem_minmax(0,1fr)_4rem]">
          <button
            class="btn btn-lg min-h-16 px-0"
            type="button"
            :disabled="!live.canDecrement.value"
            :aria-label="t('livePattern.counter.decrementRow')"
            aria-keyshortcuts="-"
            @click="live.decrement"
          >
            <span
              class="mdi mdi-minus text-2xl"
              aria-hidden="true"
            />
          </button>
          <button
            class="btn btn-secondary min-h-16 gap-1 px-2 text-sm sm:text-base"
            type="button"
            :disabled="!live.canIncrement.value"
            :aria-label="t('livePattern.counter.incrementRow')"
            aria-keyshortcuts="Plus"
            @click="completeRow"
          >
            <span
              class="mdi mdi-plus text-2xl"
              aria-hidden="true"
            />
            {{ t('livePattern.counter.completeNext') }}
          </button>
          <button
            class="btn btn-ghost btn-lg min-h-16 px-0 text-error"
            type="button"
            :disabled="!live.canDecrement.value"
            :aria-label="t('livePattern.counter.reset')"
            :title="t('livePattern.counter.reset')"
            aria-haspopup="dialog"
            @click="resetOpen = true"
          >
            <span
              class="mdi mdi-restart text-2xl"
              aria-hidden="true"
            />
          </button>
        </div>
        <LiveRecentCompletions :rows="live.recentCompletions.value" />
        <p class="hidden text-xs text-base-content/70 sm:block">
          {{ t('livePattern.counter.keyboardHint') }}
        </p>
        <p
          v-if="completeError && !showFloating"
          class="alert alert-error text-sm"
          role="alert"
        >
          {{ completeError }}
        </p>
      </div>
    </div>
  </section>

  <div
    v-if="showFloating"
    class="screen-only fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 max-w-[calc(100vw-1.5rem)] rounded-box border border-base-300 bg-base-100 p-2 shadow-lg lg:right-5 lg:bottom-5"
    role="group"
    :aria-label="t('livePattern.counter.floating')"
    @keydown="handleCounterKey"
  >
    <div class="flex items-start justify-center gap-2">
      <button
        class="btn btn-square btn-sm min-h-11 min-w-11"
        type="button"
        :disabled="!live.canDecrement.value"
        :aria-label="t('livePattern.counter.undoRow', { count: n(live.completedRows.value, 'integer') })"
        aria-keyshortcuts="-"
        @click="live.decrement"
      >
        <span
          class="mdi mdi-minus text-lg"
          aria-hidden="true"
        />
      </button>
      <div class="min-w-16 text-center tabular-nums">
        <output
          class="block text-xl font-bold leading-tight"
          aria-live="off"
        >
          <span class="sr-only">{{ t('livePattern.counter.completed') }}: </span>{{ n(live.completedRows.value, 'integer') }}
        </output>
        <p class="text-xs text-base-content/70">
          {{ t('livePattern.counter.nextCompact', { count: n(live.nextRow.value, 'integer') }) }}
        </p>
      </div>
      <button
        class="btn btn-secondary btn-square btn-sm min-h-11 min-w-11"
        type="button"
        :disabled="!live.canIncrement.value"
        :aria-label="t('livePattern.counter.completeRow', { count: n(live.nextRow.value, 'integer') })"
        aria-keyshortcuts="Plus"
        @click="completeRow"
      >
        <span
          class="mdi mdi-plus text-lg"
          aria-hidden="true"
        />
      </button>
    </div>
    <LiveRecentCompletions
      :rows="live.recentCompletions.value"
      class="mt-1 text-center"
    />
    <p
      v-if="completeError"
      class="mt-2 max-w-xs text-sm text-error"
      role="alert"
    >
      {{ completeError }}
    </p>
  </div>

  <AppModal
    :open="resetOpen"
    :title="t('livePattern.counter.confirmResetTitle')"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    size="sm"
    :show-close-button="false"
    @close="resetOpen = false"
  >
    <p>{{ t('livePattern.counter.confirmResetMessage') }}</p>
    <template #actions>
      <button
        class="btn"
        type="button"
        @click="resetOpen = false"
      >
        {{ t('livePattern.common.cancel') }}
      </button>
      <button
        class="btn btn-error"
        type="button"
        autofocus
        @click="confirmReset"
      >
        {{ t('livePattern.counter.confirmResetAction') }}
      </button>
    </template>
  </AppModal>
</template>
