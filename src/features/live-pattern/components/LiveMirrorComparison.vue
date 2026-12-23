<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'
import ConfirmModal from '../../../shared/ui/ConfirmModal.vue'
import { MAX_LIVE_MIRROR_NOTATION_LENGTH, type LiveMirrorMode, type LivePart } from '../../../types/livePattern'
import { localizedErrorMessage } from '../../../utils/appError'
import type { LiveProjectSession } from '../composables/useLiveProjects'
import { activeLivePart, withActiveLivePart } from '../domain/liveProject'
import { buildLiveMirror, type LiveMirrorRow } from '../domain/mirror'
import { formatRowNotation, parseRowNotation, readRowInstructions, reformatRowNotation, rowNotationToken, updateExpandedRows, validManualTotal } from '../domain/rowNotation'
import { readShapingChanges, type ShapingDivision } from '../domain/shaping'
import { evaluateLiveStitchOperations } from '../domain/stitchCounts'
import { liveInstructionFormatter } from '../domain/writtenInstructions'
import LiveShapingHelper from './LiveShapingHelper.vue'
import LiveRowLegend from './LiveRowLegend.vue'
import LiveRowInstructionsField from './LiveRowInstructionsField.vue'
import { legendEntriesUsed } from '../domain/liveLegend'

const props = defineProps<{ session: LiveProjectSession }>()
const shown = defineModel<boolean>('shown', { required: true })
defineEmits<{ editOriginal: [row: number]; editCastOn: [] }>()
const { n, t } = useI18n({ useScope: 'global' })
const project = props.session.project
const part = computed(() => activeLivePart(project.value))
const rows = computed(() => shown.value ? buildLiveMirror(part.value, project.value.legend).reverse() : [])
const editing = ref<number>()
const notation = ref('')
const initialNotation = ref('')
const manualTotal = ref<number | string>('')
const groupRepeats = ref(true)
const notationInput = ref<HTMLTextAreaElement | null>(null)
const shapingButton = ref<HTMLButtonElement | null>(null)
const shapingOpen = ref(false)
const existingDivision = ref<ShapingDivision>()
const editorError = ref('')
const actionError = ref('')
const removing = ref(false)
const editingRow = computed(() => rows.value.find(row => row.number === editing.value))
const draftInstructions = computed(() => editing.value !== undefined && notation.value.trim()
  ? readRowInstructions(notation.value, editing.value, undefined, project.value.legend) : undefined)
const useManualTotal = computed(() => !!draftInstructions.value && (draftInstructions.value.manual || !editingRow.value?.before
  || (editingRow.value.manualTotal !== undefined && notation.value.trim() === initialNotation.value)))
const formatter = liveInstructionFormatter(t, count => n(count, 'integer'))
const expandedRows = computed(() => new Set(part.value.expandedRows))


function setMirror(mirror: LivePart['mirror']) {
  project.value = withActiveLivePart(project.value, { mirror })
}

const mode = computed({
  get: (): LiveMirrorMode => part.value.mirror?.mode ?? 'flat',
  set: (value: LiveMirrorMode) => {
    const mirror = part.value.mirror
    if (!mirror) return
    actionError.value = ''
    try {
      setMirror({ ...mirror, mode: value })
    } catch (error) {
      actionError.value = localizedErrorMessage(error, t) ?? t('livePattern.mirror.error')
    }
  },
})

function changeMirror(enable: boolean) {
  actionError.value = ''
  try {
    setMirror(enable ? { overrides: [] } : undefined)
    shown.value = false
    removing.value = false
  } catch (error) {
    removing.value = false
    actionError.value = localizedErrorMessage(error, t) ?? t('livePattern.mirror.error')
  }
}

function mirrorNotation(row: LiveMirrorRow) {
  const tokens = row.operations.filter(operation => operation.kind !== 'note').map(rowNotationToken)
  if (expandedRows.value.has(row.number) && tokens.every(token => token !== undefined)) return formatRowNotation(tokens, false)
  return row.override ?? (tokens.every(token => token !== undefined) ? formatRowNotation(tokens) : '')
}

function edit(row: LiveMirrorRow) {
  notation.value = mirrorNotation(row)
  initialNotation.value = notation.value
  manualTotal.value = row.manualTotal ?? ''
  groupRepeats.value = !expandedRows.value.has(row.number)
  editorError.value = ''
  shapingOpen.value = false
  editing.value = row.number
}

function toggleRepeats(event: Event) {
  groupRepeats.value = (event.target as HTMLInputElement).checked
  if (editing.value === undefined || useManualTotal.value) return
  const row = editing.value
  const reformat = (text: string) => reformatRowNotation(text, row, groupRepeats.value, project.value.legend)
  notation.value = reformat(notation.value)
  initialNotation.value = reformat(initialNotation.value)
}

function openShaping() {
  const row = editingRow.value
  if (!row?.before) return
  const text = notation.value.trim()
  existingDivision.value = undefined
  try {
    // Use the evaluated mirror when the draft still matches it, including positioned steps without shorthand.
    const entries = text === initialNotation.value ? row.entries
      : text ? evaluateLiveStitchOperations(row.before, parseRowNotation(text, row.number, undefined, project.value.legend)) : undefined
    const result = entries?.at(-1)?.after.active
    const changes = entries ? readShapingChanges(entries) : []
    if (changes.length && result !== undefined) existingDivision.value = { changes, notation: reformatRowNotation(text, row.number, groupRepeats.value, project.value.legend), result }
  } catch {
    // An invalid draft can still be replaced with instructions from the helper.
  }
  shapingOpen.value = true
}

async function closeShaping(text?: string) {
  if (text !== undefined) {
    notation.value = text
    editorError.value = ''
  }
  shapingOpen.value = false
  await nextTick()
  if (text === undefined) shapingButton.value?.focus()
  else notationInput.value?.focus()
}

function save(reset = false) {
  const row = editingRow.value
  if (!row || !part.value.mirror) return
  editorError.value = ''
  try {
    const mirror = part.value.mirror
    const overrides = mirror.overrides.filter(override => override.row !== row.number)
    if (!reset && useManualTotal.value) {
      if (!validManualTotal(manualTotal.value)) return
      overrides.push({ row: row.number, notation: notation.value.trim(), manualTotal: manualTotal.value })
    } else if (!reset && notation.value.trim() !== initialNotation.value) {
      const text = notation.value.trim()
      const operations = parseRowNotation(text, row.number, undefined, project.value.legend)
      if (!operations.length) return
      if (row.before) evaluateLiveStitchOperations(row.before, operations)
      overrides.push({ row: row.number, notation: text })
    } else if (!reset && row.override !== undefined) {
      overrides.push({ row: row.number, notation: row.override })
    }
    project.value = withActiveLivePart(project.value, {
      mirror: { ...mirror, overrides },
      expandedRows: updateExpandedRows(part.value.expandedRows, row.number, groupRepeats.value),
    })
    editing.value = undefined
  } catch (error) {
    editorError.value = localizedErrorMessage(error, t) ?? t('livePattern.mirror.error')
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <button
      v-if="!part.mirror"
      class="btn btn-outline min-h-11"
      type="button"
      @click="changeMirror(true)"
    >
      {{ t('livePattern.mirror.create') }}
    </button>
    <template v-else>
      <button
        class="btn btn-outline min-h-11"
        type="button"
        :aria-expanded="shown"
        @click="shown = !shown"
      >
        {{ t(shown ? 'livePattern.mirror.hide' : 'livePattern.mirror.show') }}
      </button>
      <button
        class="btn btn-ghost min-h-11 text-error"
        type="button"
        aria-haspopup="dialog"
        @click="removing = true"
      >
        {{ t('livePattern.mirror.remove') }}
      </button>
      <label
        v-if="shown"
        class="flex items-center gap-2 text-sm"
      >
        <span>{{ t('livePattern.knittingMode.label') }}</span>
        <select
          v-model="mode"
          class="select select-bordered select-sm w-auto"
        >
          <option value="flat">{{ t('livePattern.knittingMode.flat') }}</option>
          <option value="circular">{{ t('livePattern.knittingMode.circular') }}</option>
        </select>
      </label>
    </template>
    <p
      v-if="actionError"
      role="alert"
    >
      {{ actionError }}
    </p>
  </div>

  <div
    v-if="shown && rows.length"
    class="flex text-sm font-semibold sm:grid sm:grid-cols-2"
  >
    <span class="py-1 pr-3">{{ t('livePattern.mirror.original') }}</span>
    <span class="border-l border-base-300 py-1 pl-3">{{ t('livePattern.mirror.side') }}</span>
  </div>

  <ol
    v-if="shown"
    reversed
    class="grid divide-y divide-base-300 border-t border-base-300"
    :aria-label="t('livePattern.mirror.comparison')"
  >
    <li
      v-for="row in rows"
      :key="row.number"
      :value="row.number"
      :aria-current="row.number === part.completedRows + 1 ? 'step' : undefined"
      class="grid gap-2 py-3 text-sm"
      :class="{ 'bg-info/25 inset-shadow-[5px_0_0_var(--color-info)] pl-3': row.number === part.completedRows + 1 }"
    >
      <strong>{{ t('livePattern.counter.rowNumber', { count: n(row.number, 'integer') }) }}</strong>
      <div class="grid sm:grid-cols-2">
        <div
          class="min-w-0 pb-2 sm:pr-3 sm:pb-0"
          role="group"
          :aria-label="t('livePattern.mirror.original')"
        >
          <div class="mb-1 flex items-center justify-end gap-1">
            <LiveRowLegend :entries="legendEntriesUsed(project.legend, row.original.map(entry => entry.operation), t)" />
            <button
              class="btn btn-ghost btn-square btn-sm"
              type="button"
              :aria-label="t('livePattern.stitches.editRow')"
              :title="t('livePattern.stitches.editRow')"
              @click="$emit('editOriginal', row.number)"
            >
              <span
                class="mdi mdi-pencil-outline text-lg"
                aria-hidden="true"
              />
            </button>
          </div>
          <p
            v-for="(line, index) in row.original.length ? formatter.formatRow(row.original, true, false, !expandedRows.has(row.number)).lines : [formatter.label('unrecorded')]"
            :key="index"
            class="whitespace-pre-wrap break-words"
          >
            {{ line }}
          </p>
        </div>
        <div
          class="min-w-0 border-t border-base-300 pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3"
          role="group"
          :aria-label="t('livePattern.mirror.side')"
        >
          <div class="mb-1 flex flex-wrap items-center gap-1">
            <span
              v-if="row.override !== undefined"
              class="badge badge-sm"
            >{{ t('livePattern.mirror.custom') }}</span>
            <div class="ml-auto flex items-center gap-1">
              <LiveRowLegend :entries="legendEntriesUsed(project.legend, row.operations, t)" />
              <button
                class="btn btn-ghost btn-square btn-sm"
                type="button"
                :aria-label="t('livePattern.mirror.edit')"
                :title="t('livePattern.mirror.edit')"
                @click="edit(row)"
              >
                <span
                  class="mdi mdi-pencil-outline text-lg"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
          <p
            v-for="(line, index) in formatter.formatMirrorRow(row, !expandedRows.has(row.number)).lines"
            :key="index"
            class="whitespace-pre-wrap break-words"
            :class="{ 'font-semibold text-warning-content bg-warning rounded px-1': index === 0 && row.review }"
          >
            {{ line }}
          </p>
        </div>
      </div>
    </li>
    <li
      value="0"
      class="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
    >
      <p>
        <strong>{{ t('livePattern.counter.rowNumber', { count: n(0, 'integer') }) }}:</strong>
        {{ t('livePattern.stitches.castOn', { count: n(part.castOnStitches, 'integer') }) }}
      </p>
      <button
        class="btn btn-ghost btn-square btn-sm ml-auto"
        type="button"
        :aria-label="t('livePattern.stitches.editCastOn')"
        :title="t('livePattern.stitches.editCastOn')"
        @click="$emit('editCastOn')"
      >
        <span
          class="mdi mdi-pencil-outline text-lg"
          aria-hidden="true"
        />
      </button>
      <p
        v-if="part.castOnNote"
        class="w-full whitespace-pre-wrap break-words italic"
      >
        {{ part.castOnNote }}
      </p>
    </li>
  </ol>

  <AppModal
    :open="editing !== undefined"
    :title="t(shapingOpen ? 'livePattern.shaping.title' : 'livePattern.mirror.editTitle', { row: n(editing ?? 0, 'integer') })"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    @close="shapingOpen ? closeShaping() : editing = undefined"
  >
    <LiveShapingHelper
      v-if="shapingOpen && editingRow?.before"
      :incoming="editingRow.before.active"
      :legend="project.legend"
      :initial-mode="mode"
      :existing-division="existingDivision"
      :group-repeats="groupRepeats"
      @cancel="closeShaping()"
      @copy="closeShaping"
    />
    <form
      v-else
      id="live-mirror-form"
      class="app-page-stack"
      @submit.prevent="save()"
    >
      <LiveRowInstructionsField
        v-slot="{ inputId }"
        v-model:total="manualTotal"
        :legend="project.legend"
        :manual="useManualTotal"
        :missing="draftInstructions?.missing"
      >
        <textarea
          :id="inputId"
          ref="notationInput"
          v-model="notation"
          class="textarea textarea-bordered w-full"
          :maxlength="MAX_LIVE_MIRROR_NOTATION_LENGTH"
          rows="3"
          autofocus
          required
        />
      </LiveRowInstructionsField>
      <label class="flex items-center gap-2">
        <input
          :checked="groupRepeats"
          class="toggle toggle-sm"
          type="checkbox"
          role="switch"
          @change="toggleRepeats"
        >
        {{ t('livePattern.stitches.groupRepeats') }}
      </label>
      <button
        v-if="editingRow?.before && editingRow.before.active > 0 && !useManualTotal"
        ref="shapingButton"
        class="btn btn-outline min-h-11 self-start"
        type="button"
        @click="openShaping"
      >
        {{ t('livePattern.shaping.open') }}
      </button>
      <p
        v-if="editingRow?.review"
        class="text-sm"
      >
        {{ t('livePattern.mirror.reviewHelp') }}
      </p>
      <p
        v-if="editorError"
        class="alert alert-error"
        role="alert"
      >
        {{ editorError }}
      </p>
    </form>
    <template
      v-if="!shapingOpen"
      #actions
    >
      <button
        v-if="editingRow?.override !== undefined"
        class="btn btn-outline"
        type="button"
        @click="save(true)"
      >
        {{ t('livePattern.mirror.reset') }}
      </button>
      <button
        class="btn btn-secondary"
        type="submit"
        form="live-mirror-form"
        :disabled="draftInstructions && !draftInstructions.operations.length && !useManualTotal"
      >
        {{ t('livePattern.mirror.save') }}
      </button>
    </template>
  </AppModal>
  <ConfirmModal
    :open="removing"
    :title="t('livePattern.mirror.removeTitle')"
    :message="t('livePattern.mirror.removeMessage')"
    :confirm-label="t('livePattern.mirror.remove')"
    destructive
    @confirm="changeMirror(false)"
    @cancel="removing = false"
  />
</template>
