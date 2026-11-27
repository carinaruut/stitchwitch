<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useI18n } from 'vue-i18n'
import LivePatternNavbar from '../features/live-pattern/components/LivePatternNavbar.vue'
import WorkspaceNavigation from '../shell/components/WorkspaceNavigation.vue'
import LiveProjectTabs from '../features/live-pattern/components/LiveProjectTabs.vue'
import LivePartPicker from '../features/live-pattern/components/LivePartPicker.vue'
import LiveRowCounter from '../features/live-pattern/components/LiveRowCounter.vue'
import LiveStitchCounter from '../features/live-pattern/components/LiveStitchCounter.vue'
import LiveWrittenInstructionsPrint from '../features/live-pattern/components/LiveWrittenInstructionsPrint.vue'
import NewLiveProjectModal from '../features/live-pattern/components/NewLiveProjectModal.vue'
import { useLiveProjects } from '../features/live-pattern/composables/useLiveProjects'
import { downloadLiveProject, downloadLiveWrittenText, readLiveProjectFile } from '../features/live-pattern/composables/useLiveProjectFiles'
import { buildLiveWrittenInstructions, formatLiveWrittenText, type LiveWrittenInstructions } from '../features/live-pattern/domain/writtenInstructions'
import type { NewLiveProject } from '../types/livePattern'
import { useTheme } from '../shared/composables/useTheme'
import { useNotifications } from '../shared/composables/useNotifications'
import { localizedErrorMessage } from '../utils/appError'
import ConfirmModal from '../shared/ui/ConfirmModal.vue'
import NotificationToast from '../shared/ui/NotificationToast.vue'
import UserGuideModal from '../features/help/components/UserGuideModal.vue'

const { n, t } = useI18n({ useScope: 'global' })
const projects = useLiveProjects(t('livePattern.newProject.defaultName'))
const { theme, toggleTheme } = useTheme()
const { notifications, notify, dismiss } = useNotifications()
const fileInput = ref<HTMLInputElement | null>(null)
const newProjectOpen = ref(false)
const guideOpen = ref(false)
const pendingCloseId = ref<string | null>(null)
const printDocument = shallowRef<LiveWrittenInstructions>()
const activeSession = computed(() => projects.activeSession.value)
const closingProjectName = computed(() => projects.sessions.value.find(session => session.id === pendingCloseId.value)?.project.value.name ?? '')
let autosaveErrorNotified = false

function localizeError(error: unknown, fallback: string) {
  return localizedErrorMessage(error, t) ?? t(fallback)
}

function createProject(input: NewLiveProject) {
  try {
    projects.createProject(input)
    newProjectOpen.value = false
    notify(t('livePattern.notifications.created'), 'success')
  } catch (error) {
    notify(localizeError(error, 'livePattern.errors.create'), 'error')
  }
}

async function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    projects.openProject(await readLiveProjectFile(file))
    notify(t('livePattern.notifications.opened'), 'success')
  } catch (error) {
    notify(localizeError(error, 'livePattern.errors.open'), 'error', 6000)
  }
}

function saveProject() {
  const session = activeSession.value
  if (!session) return
  const autosaved = session.flushAutosave()
  try {
    downloadLiveProject(session.project.value)
    projects.markDownloaded(session.id)
    notify(t('livePattern.notifications.saved'), 'success')
    if (!autosaved) notify(t('livePattern.notifications.downloadedAfterAutosaveFailure'), 'warning', 7000)
  } catch (error) {
    notify(localizeError(error, 'livePattern.errors.save'), 'error')
  }
}

async function exportInstructions(format: 'text' | 'print') {
  const project = activeSession.value?.project.value
  if (!project) return
  try {
    const instructions = buildLiveWrittenInstructions(project, t, count => n(count, 'integer'))
    if (format === 'text') {
      downloadLiveWrittenText(project.name, formatLiveWrittenText(instructions))
    } else {
      printDocument.value = instructions
      await nextTick()
      window.print()
    }
  } catch (error) {
    clearPrintDocument()
    notify(localizeError(error, 'livePattern.written.error'), 'error')
  }
}

function clearPrintDocument() {
  printDocument.value = undefined
}

function requestClose(id: string) {
  const session = projects.sessions.value.find(candidate => candidate.id === id)
  if (!session) return
  if (session.downloadBackupNeeded.value) pendingCloseId.value = id
  else projects.closeProject(id)
}

function confirmClose() {
  if (pendingCloseId.value) projects.closeProject(pendingCloseId.value)
  pendingCloseId.value = null
}

function flushHiddenProjects() {
  if (document.visibilityState === 'hidden') projects.flushAll()
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  projects.flushAll()
  if (!projects.sessions.value.some(session => session.downloadBackupNeeded.value)) return
  event.preventDefault()
  event.returnValue = t('livePattern.confirm.leave')
}

function handleKeyboardShortcut(event: KeyboardEvent) {
  if (event.altKey || (!event.metaKey && !event.ctrlKey) || event.key.toLowerCase() !== 's') return
  event.preventDefault()
  saveProject()
}

watch(() => activeSession.value?.autosaveStatus.value, status => {
  if (status === 'error' && !autosaveErrorNotified) {
    autosaveErrorNotified = true
    notify(t('livePattern.notifications.autosaveFailed'), 'error', 7000)
  }
  if (status === 'saved') autosaveErrorNotified = false
})

onBeforeRouteLeave(() => {
  projects.flushAll()
  if (!projects.sessions.value.some(session => session.downloadBackupNeeded.value)) return true
  return window.confirm(t('livePattern.confirm.leave'))
})

onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  window.addEventListener('keydown', handleKeyboardShortcut)
  window.addEventListener('pagehide', projects.flushAll)
  window.addEventListener('afterprint', clearPrintDocument)
  document.addEventListener('visibilitychange', flushHiddenProjects)
  if (projects.restoredCount > 0) notify(t('livePattern.notifications.recovered'), 'success')
})

onBeforeUnmount(() => {
  projects.flushAll()
  window.removeEventListener('beforeunload', warnBeforeUnload)
  window.removeEventListener('keydown', handleKeyboardShortcut)
  window.removeEventListener('pagehide', projects.flushAll)
  window.removeEventListener('afterprint', clearPrintDocument)
  document.removeEventListener('visibilitychange', flushHiddenProjects)
})
</script>

<template>
  <div
    class="min-h-screen bg-base-200 text-base-content"
    :class="{ 'screen-only': printDocument }"
  >
    <LivePatternNavbar
      :theme="theme"
      @new="newProjectOpen = true"
      @open="fileInput?.click()"
      @save="saveProject"
      @guide="guideOpen = true"
      @theme="toggleTheme"
    />
    <div class="flex min-h-[calc(100vh-3.5rem)]">
      <WorkspaceNavigation current="live" />
      <div class="min-w-0 flex-1 pb-16 lg:pb-0">
        <input
          ref="fileInput"
          class="sr-only"
          type="file"
          accept=".stitch-live,application/json"
          tabindex="-1"
          :aria-label="t('livePattern.nav.open')"
          @change="selectFile"
        >

        <LiveProjectTabs
          :sessions="projects.sessions.value"
          :active-project-id="projects.activeProjectId.value"
          @activate="projects.activate"
          @close="requestClose"
          @create="newProjectOpen = true"
        />

        <main
          v-if="activeSession"
          id="live-project-workspace"
          class="app-page"
          role="tabpanel"
          :aria-labelledby="`live-project-tab-${activeSession.id}`"
        >
          <div class="app-page-stack mx-auto max-w-5xl">
            <header class="flex flex-wrap items-start justify-between gap-4 px-1 py-2">
              <div>
                <p class="text-xs font-bold uppercase tracking-[0.2em] text-secondary-content/70">
                  {{ t('livePattern.workspace.eyebrow') }}
                </p>
                <h1 class="mt-1 text-3xl font-black tracking-tight sm:text-4xl">
                  {{ activeSession.project.value.name }}
                </h1>
                <p class="mt-1 max-w-2xl text-sm text-base-content/60">
                  {{ t('livePattern.workspace.description') }}
                </p>
              </div>
              <div class="flex flex-col items-end gap-1">
                <span
                  class="badge gap-1"
                  :class="activeSession.autosaveStatus.value === 'error' ? 'badge-error' : activeSession.autosaveStatus.value === 'saving' ? 'badge-ghost' : 'badge-success badge-outline'"
                  role="status"
                >
                  <span
                    class="mdi"
                    :class="activeSession.autosaveStatus.value === 'error' ? 'mdi-alert-circle-outline' : activeSession.autosaveStatus.value === 'saving' ? 'mdi-loading mdi-spin' : 'mdi-content-save-check-outline'"
                    aria-hidden="true"
                  />
                  {{ t(`livePattern.autosave.${activeSession.autosaveStatus.value}`) }}
                </span>
                <span
                  v-if="activeSession.downloadBackupNeeded.value"
                  class="text-xs text-base-content/55"
                >{{ t('livePattern.autosave.changed') }}</span>
                <div
                  class="mt-2 flex flex-wrap gap-2"
                  role="group"
                  :aria-label="t('livePattern.written.actions')"
                >
                  <button
                    class="btn btn-outline btn-sm"
                    type="button"
                    @click="exportInstructions('text')"
                  >
                    {{ t('livePattern.written.download') }}
                  </button>
                  <button
                    class="btn btn-outline btn-sm"
                    type="button"
                    @click="exportInstructions('print')"
                  >
                    {{ t('livePattern.written.print') }}
                  </button>
                </div>
              </div>
            </header>

            <LivePartPicker
              :key="activeSession.id"
              :session="activeSession"
            />
            <LiveRowCounter
              :key="`counter-${activeSession.id}-${activeSession.project.value.activePartId}`"
              :session="activeSession"
            />
            <LiveStitchCounter
              :key="`stitches-${activeSession.id}-${activeSession.project.value.activePartId}`"
              :session="activeSession"
            />
          </div>
        </main>
      </div>
    </div>
  </div>

  <LiveWrittenInstructionsPrint
    v-if="printDocument"
    :document="printDocument"
  />
  <NewLiveProjectModal
    :open="newProjectOpen"
    @create="createProject"
    @cancel="newProjectOpen = false"
  />
  <UserGuideModal
    :open="guideOpen"
    @close="guideOpen = false"
  />
  <ConfirmModal
    :open="pendingCloseId !== null"
    :title="t('livePattern.confirm.closeTitle')"
    :message="t('livePattern.confirm.closeMessage', { name: closingProjectName })"
    :confirm-label="t('livePattern.confirm.closeAction')"
    destructive
    @confirm="confirmClose"
    @cancel="pendingCloseId = null"
  />
  <NotificationToast
    close-label-key="livePattern.notifications.close"
    dismiss-aria-key="livePattern.notifications.dismiss"
    :notifications="notifications"
    @dismiss="dismiss"
  />
</template>
