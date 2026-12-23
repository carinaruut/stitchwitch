<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'
import { MAX_LIVE_MIRROR_NOTATION_LENGTH, MAX_LIVE_PROJECT_COMPLETED_ROWS, MAX_LIVE_ROW_NOTE_LENGTH, MAX_LIVE_STITCHES, type LiveStitchOperation } from '../../../types/livePattern'
import { localizedErrorMessage } from '../../../utils/appError'
import type { LiveProjectSession } from '../composables/useLiveProjects'
import { useLiveStitches } from '../composables/useLiveStitches'
import { activeLivePart, withActiveLivePart } from '../domain/liveProject'
import { formatRowNotation, manualRowInstruction, readRowInstructions, reformatRowNotation, rowNotationToken, updateExpandedRows, validManualTotal } from '../domain/rowNotation'
import { readShapingChanges, type ShapingDivision } from '../domain/shaping'
import { evaluateLiveStitchOperations } from '../domain/stitchCounts'
import LiveShapingHelper from './LiveShapingHelper.vue'
import LiveMirrorComparison from './LiveMirrorComparison.vue'
import LiveRowLegend from './LiveRowLegend.vue'
import LiveRowInstructionsField from './LiveRowInstructionsField.vue'
import { legendEntriesUsed } from '../domain/liveLegend'

const props = defineProps<{ session: LiveProjectSession }>()
const { n, t } = useI18n({ useScope: 'global' })
const project = props.session.project
const stitches = useLiveStitches(project)
const part = computed(() => activeLivePart(project.value))
const patternSection = ref<HTMLElement | null>(null)

watch(() => part.value.completedRows, () => {
  const activeRow = patternSection.value?.querySelector('[aria-current="step"]')
  activeRow?.scrollIntoView({
    block: 'center',
    inline: 'nearest',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}, { flush: 'post' })

const nextUnwrittenRow = computed(() => {
  const written = new Set(part.value.stitchOperations.filter(operation => operation.kind !== 'note').map(operation => operation.row))
  let row = part.value.completedRows + 1
  while (written.has(row)) row++
  return row <= MAX_LIVE_PROJECT_COMPLETED_ROWS ? row : undefined
})
const rowEditorOpen = ref(false)
const shapingOpen = ref(false)
const existingDivision = ref<ShapingDivision>()
const rowInstructions = ref<HTMLTextAreaElement | null>(null)
const shapingButton = ref<HTMLButtonElement | null>(null)
const castOnOpen = ref(false)
const mirrorShown = ref(false)
const resetRowsOpen = ref(false)
const writeRowButton = ref<HTMLButtonElement | null>(null)
const setupError = ref('')
const saveError = ref('')
const castOn = ref(0)
const castOnNote = ref('')
const form = reactive({ number: 1, text: '', note: '', groupRepeats: true })
const initialNotation = ref('')
const manualTotal = ref<number | string>('')

function isRowNote(operation: LiveStitchOperation) {
  return operation.kind === 'note' && (!operation.position || operation.position.from === 'sequence')
}

function groupRows(timeline: ReturnType<typeof evaluateLiveStitchOperations>, expandedRows = part.value.expandedRows) {
  const expanded = new Set(expandedRows)
  const groups = new Map<number, typeof timeline>()
  for (const entry of timeline) {
    const group = groups.get(entry.operation.row)
    if (group) group.push(entry)
    else groups.set(entry.operation.row, [entry])
  }
  return Array.from(groups, ([number, entries]) => {
    const steps = entries.map(entry => entry.operation).filter(operation => operation.kind !== 'note')
    const manual = steps.find(operation => operation.kind === 'instruction')
    const tokens = steps.map(rowNotationToken)
    const knitAll = steps.length === 1 && steps[0]?.kind === 'knitToLast' && steps[0].quantity === 0 && tokens[0] !== undefined
    const editable = entries.every(({ operation }) => isRowNote(operation) || (rowNotationToken(operation) !== undefined && !operation.note))
    const remaining = entries[0]!.incoming - entries.reduce((worked, entry) => worked + (entry.cursor - (entry.start ?? entry.cursor)), 0)
    return {
      number, entries, steps, editable, remaining, manual,
      notation: knitAll && entries[0]!.incoming > 0 ? `k${entries[0]!.incoming}`
        : tokens.every(token => token !== undefined) ? formatRowNotation(tokens as string[], !expanded.has(number)) : '',
      knitAll,
      after: entries.at(-1)!.after.active,
      held: entries.at(-1)!.after.held,
      transfers: steps.some(operation => operation.kind === 'hold' || operation.kind === 'resume'),
      partial: !manual && remaining > 0 && entries.some(entry => entry.operation.position?.from === 'sequence'),
    }
  })
}

const rows = computed(() => groupRows(stitches.timeline.value).reverse())
const editingRow = computed(() => rows.value.find(row => row.number === form.number))
const draftInstructions = computed(() => form.text.trim() ? readRowInstructions(form.text, form.number, undefined, project.value.legend) : undefined)
const useManualTotal = computed(() => !!draftInstructions.value && (draftInstructions.value.manual
  || (!!editingRow.value?.manual && form.text.trim() === initialNotation.value)))
const incoming = computed(() => {
  const entries = stitches.timeline.value
  return entries.find(entry => entry.operation.row >= form.number)?.before.active
    ?? entries.at(-1)?.after.active ?? part.value.castOnStitches
})

function existingNote() {
  return editingRow.value?.entries.filter(entry => isRowNote(entry.operation)).map(entry => entry.operation.note).join('\n') ?? ''
}

const rowDraft = computed(() => {
  if (!rowEditorOpen.value) return undefined
  try {
    const old = editingRow.value
    if (!old && !draftInstructions.value?.operations.length && !useManualTotal.value && !form.note.trim()) return undefined
    const total = manualTotal.value
    if (useManualTotal.value && !validManualTotal(total)) return undefined
    const replaceSteps = old?.editable !== false && (form.text.trim() !== initialNotation.value
      || (useManualTotal.value && old?.manual?.quantity !== total))
    const replaceNote = form.note !== existingNote()
    const operations = part.value.stitchOperations.filter(operation => operation.row !== form.number
      || (isRowNote(operation) ? !replaceNote : !replaceSteps))
    if (replaceSteps && form.text.trim()) {
      const steps = useManualTotal.value && validManualTotal(total) ? [manualRowInstruction(form.text, form.number, total)]
        : draftInstructions.value?.operations ?? []
      operations.push(...steps.map((step, index) => ({
        ...step, id: old?.steps[index]?.id ?? crypto.randomUUID(),
      })))
    }
    if (replaceNote && form.note.trim()) {
      operations.push({ id: crypto.randomUUID(), row: form.number, kind: 'note', quantity: 1, note: form.note })
    }
    const validated = activeLivePart(withActiveLivePart(project.value, { stitchOperations: operations }))
    const expandedRows = updateExpandedRows(part.value.expandedRows, form.number, form.groupRepeats)
    const row = groupRows(evaluateLiveStitchOperations(validated.castOnStitches, validated.stitchOperations), expandedRows).find(row => row.number === form.number)
    return { operations: validated.stitchOperations, row, error: '' }
  } catch (error) {
    return { error: localizedErrorMessage(error, t) ?? t('livePattern.stitches.invalidChange') }
  }
})

function openRow(number: number) {
  form.number = number
  form.groupRepeats = !part.value.expandedRows?.includes(number)
  form.text = editingRow.value?.notation ?? ''
  initialNotation.value = form.text
  manualTotal.value = editingRow.value?.manual?.quantity ?? ''
  form.note = existingNote()
  saveError.value = ''
  shapingOpen.value = false
  rowEditorOpen.value = true
}

function toggleRepeats(event: Event) {
  form.groupRepeats = (event.target as HTMLInputElement).checked
  if (useManualTotal.value) return
  const reformat = (text: string) => reformatRowNotation(text, form.number, form.groupRepeats, project.value.legend)
  form.text = reformat(form.text)
  initialNotation.value = reformat(initialNotation.value)
}

function openShaping() {
  const row = rowDraft.value?.row
  const changes = row ? readShapingChanges(row.entries) : []
  existingDivision.value = row && changes.length ? { changes, notation: row.notation || form.text, result: row.after } : undefined
  shapingOpen.value = true
}

async function closeShaping(notation?: string) {
  if (notation !== undefined) {
    form.text = notation
    saveError.value = ''
  }
  shapingOpen.value = false
  await nextTick()
  if (notation === undefined) shapingButton.value?.focus()
  else rowInstructions.value?.focus()
}

function saveRow() {
  const operations = rowDraft.value?.operations
  if (!operations) return
  try {
    stitches.commit(operations, updateExpandedRows(part.value.expandedRows, form.number, form.groupRepeats))
    rowEditorOpen.value = false
  } catch (error) {
    saveError.value = localizedErrorMessage(error, t) ?? t('livePattern.stitches.invalidChange')
  }
}

function removeRow() {
  try {
    stitches.removeRow(form.number)
    rowEditorOpen.value = false
  } catch (error) {
    saveError.value = localizedErrorMessage(error, t) ?? t('livePattern.stitches.invalidChange')
  }
}

async function confirmResetRows() {
  stitches.resetRows()
  resetRowsOpen.value = false
  // Let AppModal finish restoring focus before focusing the next action.
  await nextTick()
  await nextTick()
  writeRowButton.value?.focus()
}

function openCastOn() {
  castOn.value = part.value.castOnStitches
  castOnNote.value = part.value.castOnNote ?? ''
  setupError.value = ''
  castOnOpen.value = true
}

function saveCastOn() {
  try {
    stitches.setCastOn(castOn.value, castOnNote.value)
    castOnOpen.value = false
  } catch (error) {
    setupError.value = localizedErrorMessage(error, t) ?? t('livePattern.stitches.invalidChange')
  }
}

function instruction(operation: LiveStitchOperation) {
  const count = n(operation.quantity, 'integer')
  const text = operation.technique ? (operation.quantity === 1 ? operation.technique : `${operation.technique} × ${count}`)
    : t(`livePattern.stitches.operations.${operation.kind}`, { count, delta: operation.delta ?? 0 })
  const position = operation.position
  return position && position.from !== 'sequence'
    ? `${text} — ${t(`livePattern.stitches.positions.${position.from}`, { count: n(position.count, 'integer') })}`
    : text
}
</script>

<template>
  <section
    ref="patternSection"
    class="card border border-base-300 bg-base-100"
  >
    <div class="card-body app-card-body">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 class="text-xs font-bold uppercase tracking-[0.16em] text-base-content/65">
            {{ t('livePattern.stitches.title') }}
          </h2>
          <div class="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <output
              class="text-3xl font-black tabular-nums"
              :aria-label="t('livePattern.stitches.activeValue', { count: n(stitches.current.value.active, 'integer') })"
            >{{ n(stitches.current.value.active, 'integer') }} <span class="text-sm font-semibold">{{ t('livePattern.stitches.active') }}</span></output>
            <output
              v-if="stitches.current.value.held > 0"
              class="text-lg font-bold tabular-nums"
              :aria-label="t('livePattern.stitches.heldValue', { count: n(stitches.current.value.held, 'integer') })"
            >{{ n(stitches.current.value.held, 'integer') }} <span class="text-sm font-semibold">{{ t('livePattern.stitches.held') }}</span></output>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            class="btn btn-ghost min-h-11 text-error"
            type="button"
            aria-haspopup="dialog"
            :disabled="!stitches.canResetRows.value"
            @click="resetRowsOpen = true"
          >
            {{ t('livePattern.stitches.resetRows') }}
          </button>
          <button
            v-if="nextUnwrittenRow !== undefined"
            ref="writeRowButton"
            class="btn btn-secondary min-h-11"
            type="button"
            @click="openRow(nextUnwrittenRow!)"
          >
            {{ t('livePattern.stitches.writeRow', { row: n(nextUnwrittenRow, 'integer') }) }}
          </button>
        </div>
      </div>

      <LiveMirrorComparison
        v-model:shown="mirrorShown"
        :session="session"
        @edit-original="openRow"
        @edit-cast-on="openCastOn"
      />

      <ol
        v-if="!mirrorShown"
        reversed
        class="grid divide-y divide-base-300 border-t border-base-300"
        :aria-label="t('livePattern.stitches.history')"
      >
        <li
          v-for="row in rows"
          :key="row.number"
          :value="row.number"
          :aria-current="row.number === part.completedRows + 1 ? 'step' : undefined"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 py-3 text-sm sm:grid-cols-[5rem_minmax(0,1fr)_auto]"
          :class="{ 'bg-info/25 inset-shadow-[5px_0_0_var(--color-info)] pl-3': row.number === part.completedRows + 1 }"
        >
          <strong>{{ t('livePattern.counter.rowNumber', { count: n(row.number, 'integer') }) }}</strong>
          <div class="col-span-2 col-start-1 row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <p
              v-if="row.steps.length"
              class="whitespace-pre-wrap break-words"
            >
              {{ row.knitAll && row.after === 0 ? '' : `${row.notation || row.steps.map(instruction).join(', ')} — ` }}{{ row.transfers
                ? t('livePattern.written.transferTotal', { active: n(row.after, 'integer'), held: n(row.held, 'integer') })
                : t('livePattern.stitches.stitchTotal', { count: n(row.after, 'integer') }) }}
            </p>
            <template
              v-for="entry in row.entries"
              :key="entry.operation.id"
            >
              <p
                v-if="entry.operation.note"
                class="whitespace-pre-wrap break-words italic"
              >
                {{ entry.operation.note }}
              </p>
            </template>
            <p
              v-if="row.partial"
              class="text-xs text-base-content/70"
            >
              {{ t('livePattern.stitches.remainingIncoming', { count: n(row.remaining, 'integer') }) }}
            </p>
          </div>
          <div class="col-start-2 row-start-1 flex items-center gap-1 sm:col-start-3">
            <LiveRowLegend :entries="legendEntriesUsed(project.legend, row.steps, t)" />
            <button
              class="btn btn-ghost btn-square btn-sm"
              type="button"
              :aria-label="t('livePattern.stitches.editRow')"
              :title="t('livePattern.stitches.editRow')"
              @click="openRow(row.number)"
            >
              <span
                class="mdi mdi-pencil-outline text-lg"
                aria-hidden="true"
              />
            </button>
          </div>
        </li>
        <li
          value="0"
          class="flex flex-wrap items-baseline gap-x-4 gap-y-2 py-3 text-sm"
        >
          <strong class="min-w-20">{{ t('livePattern.counter.rowNumber', { count: n(0, 'integer') }) }}</strong>
          <span>{{ t('livePattern.stitches.castOn', { count: n(part.castOnStitches, 'integer') }) }}</span>
          <button
            class="btn btn-ghost btn-square btn-sm ml-auto"
            type="button"
            :aria-label="t('livePattern.stitches.editCastOn')"
            :title="t('livePattern.stitches.editCastOn')"
            @click="openCastOn"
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
    </div>
  </section>

  <AppModal
    :open="resetRowsOpen"
    :title="t('livePattern.stitches.confirmResetRowsTitle')"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    :show-close-button="false"
    size="sm"
    @close="resetRowsOpen = false"
  >
    <p>{{ t('livePattern.stitches.confirmResetRowsMessage', { part: part.title }) }}</p>
    <template #actions>
      <button
        class="btn"
        type="button"
        autofocus
        @click="resetRowsOpen = false"
      >
        {{ t('livePattern.common.cancel') }}
      </button>
      <button
        class="btn btn-error"
        type="button"
        @click="confirmResetRows"
      >
        {{ t('livePattern.stitches.resetRows') }}
      </button>
    </template>
  </AppModal>

  <AppModal
    :open="rowEditorOpen"
    :title="t(shapingOpen ? 'livePattern.shaping.title' : 'livePattern.stitches.writeRow', { row: n(form.number, 'integer') })"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    @close="shapingOpen ? closeShaping() : rowEditorOpen = false"
  >
    <LiveShapingHelper
      v-if="shapingOpen"
      :incoming="incoming"
      :legend="project.legend"
      :initial-mode="part.mirror?.mode"
      :existing-division="existingDivision"
      :group-repeats="form.groupRepeats"
      @cancel="closeShaping()"
      @copy="closeShaping"
    />
    <form
      v-else
      id="live-row-notation-form"
      class="app-page-stack"
      @submit.prevent="saveRow"
    >
      <p class="font-semibold">
        {{ t('livePattern.stitches.rowStartsWith', { count: n(incoming, 'integer') }) }}
      </p>
      <p
        v-if="incoming === 0"
        class="text-sm"
      >
        {{ t('livePattern.stitches.zeroIncoming') }}
      </p>
      <LiveRowInstructionsField
        v-if="editingRow?.editable !== false"
        v-slot="{ inputId }"
        v-model:total="manualTotal"
        :legend="project.legend"
        :missing="draftInstructions?.missing"
        :manual="useManualTotal"
      >
        <textarea
          :id="inputId"
          ref="rowInstructions"
          v-model="form.text"
          class="textarea textarea-bordered w-full"
          rows="3"
          :maxlength="MAX_LIVE_MIRROR_NOTATION_LENGTH"
          autofocus
          placeholder="k3, M1L, k3, M1R, k5, YO"
        />
      </LiveRowInstructionsField>
      <p
        v-else
        class="text-sm"
      >
        {{ t('livePattern.stitches.savedSteps') }}
      </p>
      <label class="flex items-center gap-2">
        <input
          :checked="form.groupRepeats"
          class="toggle toggle-sm"
          type="checkbox"
          role="switch"
          @change="toggleRepeats"
        >
        {{ t('livePattern.stitches.groupRepeats') }}
      </label>
      <button
        v-if="editingRow?.editable !== false && incoming > 0 && !useManualTotal"
        ref="shapingButton"
        type="button"
        class="btn btn-outline min-h-11 self-start"
        @click="openShaping"
      >
        {{ t('livePattern.shaping.open') }}
      </button>
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.stitches.rowNote') }}</span>
        <textarea
          v-model="form.note"
          class="textarea textarea-bordered w-full"
          rows="2"
          :maxlength="MAX_LIVE_ROW_NOTE_LENGTH"
        />
      </label>
      <div aria-live="polite">
        <p
          v-if="rowDraft?.error || saveError"
          class="alert alert-error"
        >
          {{ rowDraft?.error || saveError }}
        </p>
        <template v-else-if="rowDraft?.row">
          <p class="font-semibold">
            {{ rowDraft.row.transfers
              ? t('livePattern.written.transferTotal', { active: n(rowDraft.row.after, 'integer'), held: n(rowDraft.row.held, 'integer') })
              : t('livePattern.stitches.result', { count: n(rowDraft.row.after, 'integer') }) }}
          </p>
          <p
            v-if="rowDraft.row.partial"
            class="text-sm"
          >
            {{ t('livePattern.stitches.remainingIncoming', { count: n(rowDraft.row.remaining, 'integer') }) }}
          </p>
        </template>
      </div>
    </form>
    <template
      v-if="!shapingOpen"
      #actions
    >
      <button
        v-if="editingRow"
        type="button"
        class="btn btn-outline btn-error mr-auto"
        @click="removeRow"
      >
        {{ t('livePattern.stitches.removeRow') }}
      </button>
      <button
        type="submit"
        class="btn btn-secondary"
        form="live-row-notation-form"
        :disabled="!rowDraft?.operations"
      >
        {{ t('livePattern.stitches.saveRow') }}
      </button>
    </template>
  </AppModal>

  <AppModal
    :open="castOnOpen"
    :title="t('livePattern.stitches.editCastOn')"
    :close-label="t('livePattern.common.closeDialog')"
    :backdrop-label="t('livePattern.common.close')"
    @close="castOnOpen = false"
  >
    <form
      id="live-cast-on-form"
      class="app-page-stack"
      @submit.prevent="saveCastOn"
    >
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.newProject.castOnStitches') }}</span>
        <input
          v-model.number="castOn"
          class="input input-bordered w-full"
          type="number"
          min="0"
          :max="MAX_LIVE_STITCHES"
          required
          autofocus
        >
      </label>
      <label class="app-field">
        <span class="app-field-label">{{ t('livePattern.stitches.rowNote') }}</span>
        <textarea
          v-model="castOnNote"
          class="textarea textarea-bordered w-full"
          rows="2"
          :maxlength="MAX_LIVE_ROW_NOTE_LENGTH"
        />
      </label>
      <p
        v-if="setupError"
        class="alert alert-error"
        role="alert"
      >
        {{ setupError }}
      </p>
    </form>
    <template #actions>
      <button
        type="submit"
        class="btn btn-secondary"
        form="live-cast-on-form"
      >
        {{ t('livePattern.stitches.saveCastOn') }}
      </button>
    </template>
  </AppModal>
</template>
