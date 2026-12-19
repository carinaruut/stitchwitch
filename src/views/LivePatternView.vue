<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useI18n } from 'vue-i18n'
import LivePatternNavbar from '../features/live-pattern/components/LivePatternNavbar.vue'
import ProjectExportDropdown from '../features/export/components/ProjectExportDropdown.vue'
import WorkspaceNavigation from '../shell/components/WorkspaceNavigation.vue'
import WorkspaceProjectHeader from '../shell/components/WorkspaceProjectHeader.vue'
import WorkspaceSaveButton from '../shell/components/WorkspaceSaveButton.vue'
import LiveProjectTabs from '../features/live-pattern/components/LiveProjectTabs.vue'
import LivePartPicker from '../features/live-pattern/components/LivePartPicker.vue'
import LiveRowCounter from '../features/live-pattern/components/LiveRowCounter.vue'
import LiveStitchCounter from '../features/live-pattern/components/LiveStitchCounter.vue'
import LiveWrittenInstructionsPrint from '../features/live-pattern/components/LiveWrittenInstructionsPrint.vue'
import NewLiveProjectModal from '../features/live-pattern/components/NewLiveProjectModal.vue'
import { useLiveProjects } from '../features/live-pattern/composables/useLiveProjects'
import { downloadLiveProject, downloadLiveWrittenText, readLiveProjectFile } from '../features/live-pattern/composables/useLiveProjectFiles'
import { buildLiveWrittenInstructions, formatLiveWrittenText, type LiveWrittenInstructions } from '../features/live-pattern/domain/writtenInstructions'
import { asLiveProject } from '../features/live-pattern/domain/liveProject'
import type { NewLiveProject } from '../types/livePattern'
import type { WrittenInstructionFormat } from '../types/pattern'
import { useTheme } from '../shared/composables/useTheme'
import { useNotifications } from '../shared/composables/useNotifications'
import { localizedErrorMessage } from '../utils/appError'
import ConfirmModal from '../shared/ui/ConfirmModal.vue'
import NotificationToast from '../shared/ui/NotificationToast.vue'
import LivePatternGuideModal from '../features/live-pattern/components/LivePatternGuideModal.vue'

const { n, t } = useI18n({ useScope: 'global' })
const projects = useLiveProjects(() => t('livePattern.newProject.defaultName'))
const { theme, toggleTheme } = useTheme()
const { notifications, notify, dismiss } = useNotifications()
const fileInput = ref<HTMLInputElement | null>(null)
const restoreWarning = ref(projects.restoreWarning)
const projectHeader = ref<InstanceType<typeof WorkspaceProjectHeader> | null>(null)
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

function renameProject(name: string) {
  const project = activeSession.value?.project
  if (!project || name === project.value.name) return
  try {
    project.value = asLiveProject({ ...project.value, name })
  } catch (error) {
    notify(localizeError(error, 'livePattern.errors.rename'), 'error')
  }
}

async function saveProject() {
  const session = activeSession.value
  if (!session) return
  projectHeader.value?.saveName()
  // Flush the name edit's autosave watcher before marking the backup downloaded.
  await nextTick()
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

async function exportInstructions(format: WrittenInstructionFormat) {
  projectHeader.value?.saveName()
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
  if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey
    || (!event.metaKey && !event.ctrlKey) || event.key.toLowerCase() !== 's') return
  if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return
  if (document.querySelector('[aria-modal="true"]')) return
  event.preventDefault()
  saveProject()
}

watch(() => activeSession.value?.autosaveStatus.value, status => {
  if (status === 'error' && !autosaveErrorNotified) {
    autosaveErrorNotified = true
    notify(t(activeSession.value?.autosaveConflict.value ? 'editor.notifications.autosaveConflict' : 'livePattern.notifications.autosaveFailed'), 'error', 7000)
  }
  if (status === 'saved') autosaveErrorNotified = false
})
watch(projects.tabsSaveFailed, failed => {
  if (failed) notify(t('editor.notifications.tabsSaveFailed'), 'warning', 9000)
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
  if (projects.restoredCount > 0 && !projects.restoreWarning) notify(t('livePattern.notifications.recovered'), 'success')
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
      @instructions="exportInstructions"
      @guide="guideOpen = true"
      @theme="toggleTheme"
    />
    <div class="flex min-h-[calc(100vh-3.5rem)]">
      <WorkspaceNavigation current="live" />
      <div class="min-w-0 flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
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

        <div
          v-if="activeSession"
          id="live-project-workspace"
          class="app-page min-w-0"
          role="tabpanel"
          tabindex="0"
          :aria-labelledby="`live-project-tab-${activeSession.id}`"
        >
          <main class="app-page-stack mx-auto max-w-360 pb-20">
            <div
              v-if="restoreWarning"
              class="alert alert-warning flex flex-wrap items-center justify-between gap-3"
            >
              <p role="alert">
                {{ t(`livePattern.recovery.${restoreWarning}`) }}
              </p>
              <div class="flex flex-wrap gap-2">
                <button
                  class="btn btn-sm"
                  type="button"
                  @click="fileInput?.click()"
                >
                  {{ t('livePattern.recovery.openBackup') }}
                </button>
                <button
                  class="btn btn-ghost btn-sm"
                  type="button"
                  @click="restoreWarning = undefined"
                >
                  {{ t('livePattern.notifications.dismiss') }}
                </button>
              </div>
            </div>
            <section class="card min-w-0 border border-base-300 bg-base-100">
              <div class="card-body app-card-body">
                <h1 class="sr-only">
                  {{ activeSession.project.value.name }}
                </h1>
                <WorkspaceProjectHeader
                  :key="activeSession.id"
                  ref="projectHeader"
                  :name="activeSession.project.value.name"
                  :autosave-status="activeSession.autosaveStatus.value"
                  :download-backup-needed="activeSession.downloadBackupNeeded.value"
                  status-key="livePattern.autosave"
                  @rename="renameProject"
                >
                  <template #actions>
                    <div
                      class="flex shrink-0 items-center gap-1"
                      role="toolbar"
                      :aria-label="t('livePattern.nav.actions')"
                    >
                      <WorkspaceSaveButton @save="saveProject" />
                      <ProjectExportDropdown
                        variant="workspace"
                        written-only
                        @instructions="exportInstructions"
                      />
                    </div>
                  </template>
                </WorkspaceProjectHeader>
              </div>
            </section>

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
          </main>
        </div>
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
  <LivePatternGuideModal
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
