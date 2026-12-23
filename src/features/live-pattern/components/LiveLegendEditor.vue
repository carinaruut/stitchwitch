<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import AppModal from '../../../shared/ui/AppModal.vue'
import { MAX_LIVE_STITCHES, type LiveLegendEntry, type LiveProject } from '../../../types/livePattern'
import { localizedErrorMessage } from '../../../utils/appError'
import { downloadLiveLegend, readLiveLegendFile } from '../composables/useLiveProjectFiles'
import type { LiveProjectSession } from '../composables/useLiveProjects'
import { asLiveLegend, defaultLegendEntry, defaultLegendGroups, isNamedTechnique, isReferenceTerm, MAX_LEGEND_DESCRIPTION, MAX_LEGEND_ENTRIES } from '../domain/liveLegend'
import { previewLegendTotals, withLiveLegend } from '../domain/legendPreview'

const props = defineProps<{ session: LiveProjectSession }>()
const { t, n } = useI18n({ useScope: 'global' })
const project = props.session.project
const legend = computed(() => project.value.legend ?? [])
const defaultGroups = computed(() => defaultLegendGroups(t, legend.value).map(group => ({
  key: group.key,
  entries: group.entries.map(entry => defaultLegendEntry(entry, legend.value)),
})).filter(group => group.entries.length))
const custom = computed(() => legend.value.filter(entry => !entry.builtIn))
const hasOverrides = computed(() => legend.value.some(entry => entry.builtIn))
const open = ref(false)
const draft = ref<LiveLegendEntry>()
const editing = ref(false)
const imported = ref<LiveLegendEntry[]>()
const replacements = ref<string[]>([])
const preview = shallowRef<{ project: LiveProject; rows: ReturnType<typeof previewLegendTotals>; reset: boolean }>()
const error = ref('')
const status = ref('')
const fileInput = ref<HTMLInputElement>()
const firstField = ref<HTMLElement>()
const listHeading = ref<HTMLElement>()
const conflicts = computed(() => (imported.value ?? []).flatMap(entry => {
  const matches = (item: LiveLegendEntry) => item.abbreviation.toUpperCase() === entry.abbreviation.toUpperCase()
  const existing = legend.value.find(matches) ?? defaultGroups.value.flatMap(group => group.entries).find(matches)
  return existing && !sameEntry(existing, entry) ? [{ entry, existing }] : []
}))

function sameEntry(a: LiveLegendEntry, b: LiveLegendEntry) {
  return a.abbreviation === b.abbreviation && a.description === b.description && a.consumes === b.consumes && a.delta === b.delta
}

function showError(cause: unknown) {
  error.value = localizedErrorMessage(cause, t) ?? t('errors.liveProject.legendInvalid')
}

async function back() {
  if (preview.value) preview.value = undefined
  else if (draft.value || imported.value) {
    draft.value = undefined
    imported.value = undefined
  } else open.value = false
  error.value = ''
  status.value = ''
  if (open.value) {
    await nextTick()
    ;(firstField.value ?? listHeading.value)?.focus()
  }
}

async function edit(entry?: LiveLegendEntry) {
  error.value = ''
  status.value = ''
  editing.value = Boolean(entry)
  draft.value = entry ? { ...entry } : { abbreviation: '', description: '', consumes: 1, delta: 0 }
  await nextTick()
  firstField.value?.focus()
}

async function commit(next: LiveProject) {
  project.value = next
  draft.value = undefined
  imported.value = undefined
  preview.value = undefined
  status.value = t('livePattern.legend.saved')
  await nextTick()
  listHeading.value?.focus()
}

async function stage(entries: LiveLegendEntry[], review: boolean, reset = false) {
  const next = withLiveLegend(project.value, entries)
  if (!review) return commit(next)
  preview.value = { project: next, rows: previewLegendTotals(project.value, next), reset }
  await nextTick()
  firstField.value?.focus()
}

async function saveEntry() {
  const value = draft.value
  if (!value) return
  error.value = ''
  try {
    const [entry] = asLiveLegend([value])
    if (!editing.value && entry && (entry.builtIn || defaultGroups.value.some(group => group.entries.some(item =>
      isNamedTechnique(item.abbreviation) && item.abbreviation.toUpperCase() === entry.abbreviation)))) {
      error.value = t('errors.liveProject.legendAbbreviation')
      return
    }
    const entries = editing.value ? [...legend.value.filter(item => item.abbreviation !== entry!.abbreviation), entry!] : [...legend.value, entry!]
    await stage(entries, editing.value)
  } catch (cause) { showError(cause) }
}

async function resetDefaults() {
  error.value = ''
  status.value = ''
  try { await stage(custom.value, true, true) }
  catch (cause) { showError(cause) }
}

function removeEntry() {
  if (!draft.value || !editing.value) return
  error.value = ''
  try { commit(withLiveLegend(project.value, legend.value.filter(entry => entry.abbreviation !== draft.value?.abbreviation))) }
  catch { error.value = t('livePattern.legend.inUse') }
}

async function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = ''
  status.value = ''
  try {
    imported.value = await readLiveLegendFile(file)
    replacements.value = []
    await nextTick()
    firstField.value?.focus()
  } catch (cause) { showError(cause) }
}

async function applyImport() {
  if (!imported.value) return
  error.value = ''
  const entries = new Map(legend.value.map(entry => [entry.abbreviation.toUpperCase(), entry]))
  for (const entry of imported.value) {
    const key = entry.abbreviation.toUpperCase()
    if ((!entry.builtIn && !entries.has(key) && !conflicts.value.some(conflict => conflict.entry === entry)) || replacements.value.includes(entry.abbreviation)) entries.set(key, entry)
  }
  if (entries.size === legend.value.length && !replacements.value.length) {
    imported.value = undefined
    status.value = t('livePattern.legend.noChanges')
    await nextTick()
    listHeading.value?.focus()
    return
  }
  try { await stage([...entries.values()], replacements.value.length > 0) }
  catch (cause) { showError(cause) }
}

function exportLegend() {
  try { downloadLiveLegend(project.value.name, legend.value) }
  catch (cause) { showError(cause) }
}

function total(value: number | undefined) {
  return value === undefined ? t('livePattern.legend.unavailable') : n(value, 'integer')
}
</script>

<template>
  <button
    class="btn btn-outline btn-sm min-h-11"
    type="button"
    aria-haspopup="dialog"
    @click="open = true"
  >
    {{ t('livePattern.legend.title') }}
  </button>
  <AppModal
    :open="open"
    :title="t('livePattern.legend.title')"
    :close-label="t('livePattern.common.closeDialog')"
    @close="back"
  >
    <div class="app-page-stack">
      <p
        v-if="error"
        class="alert alert-error"
        role="alert"
      >
        {{ error }}
      </p>
      <p
        v-if="status"
        role="status"
      >
        {{ status }}
      </p>

      <template v-if="preview">
        <h3
          ref="firstField"
          tabindex="-1"
          class="font-bold"
        >
          {{ t('livePattern.legend.preview') }}
        </h3>
        <p v-if="preview.reset">
          {{ t('livePattern.legend.resetHint') }}
        </p>
        <ul
          v-if="preview.rows.length"
          class="divide-y divide-base-300"
        >
          <li
            v-for="(row, index) in preview.rows"
            :key="index"
            class="py-2"
          >
            {{ row.part }} · {{ t('livePattern.counter.rowNumber', { count: n(row.row, 'integer') }) }}{{ row.mirror ? ` · ${t('livePattern.mirror.side')}` : '' }}:
            {{ total(row.before) }} → {{ total(row.total) }}
          </li>
        </ul>
        <p v-else>
          {{ t('livePattern.legend.noTotalChanges') }}
        </p>
        <button
          class="btn btn-secondary self-start"
          type="button"
          @click="commit(preview.project)"
        >
          {{ t('livePattern.legend.apply') }}
        </button>
      </template>

      <template v-else-if="imported">
        <h3
          ref="firstField"
          tabindex="-1"
          class="font-bold"
        >
          {{ t('livePattern.legend.importTitle') }}
        </h3>
        <p>{{ t('livePattern.legend.importHint') }}</p>
        <label
          v-for="{ entry, existing } in conflicts"
          :key="entry.abbreviation"
          class="flex items-start gap-3 rounded-box border border-base-300 p-3"
        >
          <input
            v-model="replacements"
            type="checkbox"
            class="checkbox"
            :value="entry.abbreviation"
          >
          <span class="min-w-0 break-words">
            <strong>{{ t('livePattern.legend.replace', { abbreviation: entry.abbreviation }) }}</strong>
            <span class="block">{{ t('livePattern.legend.existing') }}: {{ existing.description }} ({{ existing.consumes }}, {{ existing.delta }})</span>
            <span class="block">{{ t('livePattern.legend.imported') }}: {{ entry.description }} ({{ entry.consumes }}, {{ entry.delta }})</span>
          </span>
        </label>
        <button
          class="btn btn-secondary self-start"
          type="button"
          @click="applyImport"
        >
          {{ t('livePattern.legend.import') }}
        </button>
      </template>

      <form
        v-else-if="draft"
        class="app-page-stack"
        @submit.prevent="saveEntry"
      >
        <label class="app-field">
          <span class="app-field-label">{{ t('livePattern.legend.abbreviation') }}</span>
          <input
            ref="firstField"
            v-model="draft.abbreviation"
            class="input w-full"
            maxlength="16"
            :readonly="editing"
            required
          >
        </label>
        <label class="app-field">
          <span class="app-field-label">{{ t('livePattern.legend.description') }}</span>
          <textarea
            v-model="draft.description"
            class="textarea w-full"
            :maxlength="MAX_LEGEND_DESCRIPTION"
            required
          />
        </label>
        <div
          v-if="!draft.builtIn || isNamedTechnique(draft.abbreviation)"
          class="grid gap-3 sm:grid-cols-2"
        >
          <label class="app-field">
            <span class="app-field-label">{{ t('livePattern.legend.consumes') }}</span>
            <input
              v-model.number="draft.consumes"
              class="input w-full"
              type="number"
              min="0"
              :max="MAX_LIVE_STITCHES"
              step="1"
              required
            >
          </label>
          <label class="app-field">
            <span class="app-field-label">{{ t('livePattern.legend.delta') }}</span>
            <input
              v-model.number="draft.delta"
              class="input w-full"
              type="number"
              :min="-MAX_LIVE_STITCHES"
              :max="MAX_LIVE_STITCHES"
              step="1"
              required
            >
          </label>
        </div>
        <p
          v-if="!draft.builtIn || isNamedTechnique(draft.abbreviation)"
          class="text-sm"
        >
          {{ t('livePattern.legend.deltaHint') }}
        </p>
        <p
          v-else
          class="text-sm"
        >
          {{ t(isReferenceTerm(draft.abbreviation) ? 'livePattern.legend.referenceHint' : 'livePattern.legend.fixedRule') }}
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            class="btn btn-secondary"
            type="submit"
          >
            {{ t('livePattern.legend.save') }}
          </button>
          <button
            v-if="editing && !draft.builtIn"
            class="btn btn-ghost text-error"
            type="button"
            @click="removeEntry"
          >
            {{ t('livePattern.legend.remove') }}
          </button>
        </div>
      </form>

      <template v-else>
        <p
          ref="listHeading"
          tabindex="-1"
        >
          {{ t('livePattern.legend.intro') }}
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            class="btn btn-secondary"
            type="button"
            :disabled="legend.length >= MAX_LEGEND_ENTRIES"
            @click="edit()"
          >
            {{ t('livePattern.legend.add') }}
          </button>
          <button
            class="btn"
            type="button"
            @click="fileInput?.click()"
          >
            {{ t('livePattern.legend.import') }}
          </button>
          <button
            class="btn"
            type="button"
            :disabled="!legend.length"
            @click="exportLegend"
          >
            {{ t('livePattern.legend.export') }}
          </button>
          <button
            class="btn"
            type="button"
            :disabled="!hasOverrides"
            @click="resetDefaults"
          >
            {{ t('livePattern.legend.resetDefaults') }}
          </button>
          <input
            ref="fileInput"
            hidden
            type="file"
            accept=".stitch-legend,application/json"
            @change="importFile"
          >
        </div>
        <ul
          v-if="custom.length"
          class="divide-y divide-base-300"
        >
          <li
            v-for="entry in custom"
            :key="entry.abbreviation"
            class="flex items-start justify-between gap-2 py-2"
          >
            <div class="min-w-0 break-words">
              <strong>{{ entry.abbreviation }}</strong>
              <p class="whitespace-pre-wrap">
                {{ entry.description }}
              </p>
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-square btn-sm shrink-0"
              :aria-label="t('livePattern.legend.edit', { abbreviation: entry.abbreviation })"
              :title="t('livePattern.legend.edit', { abbreviation: entry.abbreviation })"
              @click="edit(entry)"
            >
              <span
                class="mdi mdi-pencil-outline text-lg"
                aria-hidden="true"
              />
            </button>
          </li>
        </ul>
        <section>
          <h3 class="font-bold">
            {{ t('livePattern.legend.builtIn') }}
          </h3>
        </section>
        <section
          v-for="group in defaultGroups"
          :key="group.key"
        >
          <h4 class="font-semibold">
            {{ t(`livePattern.legend.groups.${group.key}`) }}
          </h4>
          <dl class="mt-2 grid gap-2 sm:grid-cols-2">
            <div
              v-for="entry in group.entries"
              :key="entry.abbreviation"
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-box bg-base-200 p-3"
            >
              <dt class="font-semibold">
                {{ entry.abbreviation }}
              </dt>
              <dd class="col-start-2 row-start-1">
                <button
                  type="button"
                  class="btn btn-ghost btn-square btn-sm"
                  :aria-label="t('livePattern.legend.edit', { abbreviation: entry.abbreviation })"
                  :title="t('livePattern.legend.edit', { abbreviation: entry.abbreviation })"
                  @click="edit(entry)"
                >
                  <span
                    class="mdi mdi-pencil-outline text-lg"
                    aria-hidden="true"
                  />
                </button>
              </dd>
              <dd class="col-span-2 whitespace-pre-wrap break-words text-sm">
                {{ entry.description }}
              </dd>
            </div>
          </dl>
        </section>
      </template>
    </div>
    <template
      v-if="draft || imported || preview"
      #actions
    >
      <button
        class="btn"
        type="button"
        @click="back"
      >
        {{ t('livePattern.legend.back') }}
      </button>
    </template>
  </AppModal>
</template>
