import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { MAX_LIVE_PROJECT_FILE_SIZE, MAX_LIVE_PROJECT_TABS, type LiveProject, type NewLiveProject } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'
import { guardedAutosave, mergeAutosaveRename, mergeAutosaveTabAdditions } from '../../../utils/guardedAutosave'
import { asLiveProject, createLiveProject } from '../domain/liveProject'

export const LIVE_PROJECT_TABS_KEY = 'stitch-live-tabs-v1'
export const LIVE_PROJECT_KEY_PREFIX = 'stitch-live-autosave:'

export type LiveProjectAutosaveStatus = 'saving' | 'saved' | 'error'

export interface LiveProjectSession {
  id: string
  project: Ref<LiveProject>
  autosaveStatus: Ref<LiveProjectAutosaveStatus>
  autosaveConflict: Ref<boolean>
  isAutosaveCurrent: () => boolean
  removeAutosave: () => void
  lastSavedAt: Ref<number | null>
  downloadBackupNeeded: Ref<boolean>
  flushAutosave: () => boolean
  backupProject: () => { document: LiveProject; localDraft: boolean }
  dispose: () => void
}

interface StoredLiveTabs {
  version: 1
  activeProjectId: string
  projects: Array<{ id: string }>
}

interface LiveProjectManagerOptions {
  storage?: Storage
  createId?: () => string
  now?: () => number
  autosaveDelay?: number
  defaultName?: () => string
}

function liveProjectKey(id: string) {
  return `${LIVE_PROJECT_KEY_PREFIX}${id}`
}

type StoredTabsRead =
  | { status: 'absent' | 'unreadable' }
  | { status: 'readable'; tabs: StoredLiveTabs; skippedEntries: boolean }

function readStoredTabs(raw: string | null): StoredTabsRead {
  try {
    if (raw === null) return { status: 'absent' }
    const value = JSON.parse(raw) as Partial<StoredLiveTabs> | null
    if (value?.version !== 1 || typeof value.activeProjectId !== 'string' || !Array.isArray(value.projects)
      || value.projects.length === 0 || value.projects.length > MAX_LIVE_PROJECT_TABS) return { status: 'unreadable' }
    const ids = new Set<string>()
    const projects = value.projects.filter((item): item is { id: string } => {
      if (typeof item?.id !== 'string' || !item.id || item.id.length > 100 || ids.has(item.id)) return false
      ids.add(item.id)
      return true
    })
    return {
      status: 'readable',
      tabs: { version: 1, activeProjectId: value.activeProjectId, projects },
      skippedEntries: projects.length !== value.projects.length,
    }
  } catch {
    return { status: 'unreadable' }
  }
}

function readStoredProject(storage: Storage, id: string): { document: LiveProject; raw: string } | null {
  try {
    const value = storage.getItem(liveProjectKey(id))
    return value && value.length <= MAX_LIVE_PROJECT_FILE_SIZE ? { document: asLiveProject(JSON.parse(value)), raw: value } : null
  } catch {
    return null
  }
}

export function createLiveProjectManager(options: LiveProjectManagerOptions = {}) {
  const storage = options.storage ?? localStorage
  const createId = options.createId ?? (() => crypto.randomUUID())
  const now = options.now ?? Date.now
  const autosaveDelay = options.autosaveDelay ?? 300
  const defaultName = options.defaultName ?? (() => 'My live pattern')
  const sessions = shallowRef<LiveProjectSession[]>([])
  const activeProjectId = ref('')
  let restoredCount = 0
  let tabsPersisted = true
  const tabsSaveFailed = ref(false)
  let initialTabs: string | null = null
  let stored: StoredTabsRead
  try {
    initialTabs = storage.getItem(LIVE_PROJECT_TABS_KEY)
    stored = readStoredTabs(initialTabs)
  } catch {
    stored = { status: 'unreadable' }
  }
  const mergeTabs = mergeAutosaveTabAdditions(raw => {
    const result = readStoredTabs(raw)
    return result.status === 'readable' && !result.skippedEntries ? result.tabs : null
  }, MAX_LIVE_PROJECT_TABS)
  const tabsAutosave = guardedAutosave(storage, LIVE_PROJECT_TABS_KEY, initialTabs, null, mergeTabs)

  function markStorageError() {
    sessions.value.forEach(session => { session.autosaveStatus.value = 'error' })
  }

  function persistTabs() {
    try {
      const value: StoredLiveTabs = {
        version: 1,
        activeProjectId: activeProjectId.value,
        projects: sessions.value.map(session => ({ id: session.id })),
      }
      if (tabsAutosave.save(JSON.stringify(value)) === 'conflict') {
        tabsSaveFailed.value = true
        tabsPersisted = false
        markStorageError()
        return false
      }
      tabsSaveFailed.value = false
      tabsPersisted = true
      return true
    } catch {
      tabsSaveFailed.value = true
      tabsPersisted = false
      markStorageError()
      return false
    }
  }

  function addSession(document: LiveProject, sessionOptions: { id?: string; storedSnapshot?: string; backupNeeded?: boolean } = {}) {
    if (sessions.value.length >= MAX_LIVE_PROJECT_TABS) throw appError('liveProject.tabs')
    const id = sessionOptions.id ?? createId()
    const project = ref(structuredClone(asLiveProject(document)))
    const recovered = sessionOptions.storedSnapshot !== undefined
    const autosaveStatus = ref<LiveProjectAutosaveStatus>(recovered ? 'saved' : 'saving')
    const autosaveConflict = ref(false)
    const lastSavedAt = ref<number | null>(recovered ? now() : null)
    const downloadBackupNeeded = ref(sessionOptions.backupNeeded ?? true)
    let autosaveTimer: ReturnType<typeof setTimeout> | null = null
    let documentSaveFailed = false
    const autosave = guardedAutosave(storage, liveProjectKey(id), sessionOptions.storedSnapshot ?? null,
      recovered ? JSON.stringify(project.value) : null, mergeAutosaveRename('root', asLiveProject))

    function flushAutosave() {
      if (autosaveTimer) clearTimeout(autosaveTimer)
      autosaveTimer = null
      try {
        const validated = asLiveProject(project.value)
        const result = autosave.save(JSON.stringify(validated))
        autosaveConflict.value = result === 'conflict'
        documentSaveFailed = autosaveConflict.value
        if (result === 'saved') lastSavedAt.value = now()
        const saved = tabsPersisted && !autosaveConflict.value
        autosaveStatus.value = saved ? 'saved' : 'error'
        return saved
      } catch {
        documentSaveFailed = true
        autosaveStatus.value = 'error'
        return false
      }
    }

    function backupProject() {
      flushAutosave()
      return autosave.backup(project.value, asLiveProject, documentSaveFailed)
    }

    function scheduleAutosave() {
      autosaveStatus.value = 'saving'
      if (autosaveTimer) clearTimeout(autosaveTimer)
      autosaveTimer = setTimeout(flushAutosave, autosaveDelay)
    }

    const stopAutosave = watch(project, () => {
      downloadBackupNeeded.value = true
      scheduleAutosave()
    }, { deep: true })
    const session: LiveProjectSession = {
      id,
      project,
      autosaveStatus,
      autosaveConflict,
      isAutosaveCurrent: autosave.isCurrent,
      removeAutosave: autosave.remove,
      lastSavedAt,
      downloadBackupNeeded,
      flushAutosave,
      backupProject,
      dispose: () => {
        stopAutosave()
        if (autosaveTimer) clearTimeout(autosaveTimer)
        autosaveTimer = null
      },
    }
    sessions.value = [...sessions.value, session]
    activeProjectId.value = id
    if (!recovered) flushAutosave()
    return session
  }

  if (stored.status === 'readable') {
    const { tabs: storedTabs } = stored
    for (const stored of storedTabs.projects) {
      const document = readStoredProject(storage, stored.id)
      if (!document) continue
      addSession(document.document, { id: stored.id, storedSnapshot: document.raw })
      restoredCount += 1
    }
    if (sessions.value.some(session => session.id === storedTabs.activeProjectId)) activeProjectId.value = storedTabs.activeProjectId
  }
  const restoreWarning = stored.status === 'absent' ? undefined
    : restoredCount === 0 ? 'failed'
      : stored.status === 'readable' && (stored.skippedEntries || restoredCount < stored.tabs.projects.length) ? 'partial'
        : undefined
  if (sessions.value.length === 0) addSession(createLiveProject({ name: defaultName() }))
  persistTabs()

  const activeSession = computed(() => sessions.value.find(session => session.id === activeProjectId.value) ?? sessions.value[0])

  function activate(id: string) {
    if (!sessions.value.some(session => session.id === id)) return false
    activeProjectId.value = id
    persistTabs()
    return true
  }

  function createProject(input: NewLiveProject) {
    const session = addSession(createLiveProject(input))
    persistTabs()
    return session
  }

  function openProject(document: LiveProject) {
    const session = addSession(asLiveProject(document))
    persistTabs()
    return session
  }

  function closeProject(id: string) {
    const index = sessions.value.findIndex(session => session.id === id)
    if (index < 0) return false
    try {
      if (!tabsAutosave.isCurrent() || !sessions.value[index].isAutosaveCurrent()) {
        tabsSaveFailed.value = true
        return false
      }
    } catch {
      tabsSaveFailed.value = true
      return false
    }
    const [session] = sessions.value.splice(index, 1)
    session.dispose()
    sessions.value = [...sessions.value]
    if (activeProjectId.value === id) activeProjectId.value = sessions.value[Math.min(index, sessions.value.length - 1)]?.id ?? ''
    if (sessions.value.length === 0) addSession(createLiveProject({ name: defaultName() }))
    if (persistTabs()) {
      try { session.removeAutosave() } catch { /* Keep the browser copy. */ }
    }
    return true
  }

  function markDownloaded(id = activeProjectId.value) {
    const session = sessions.value.find(candidate => candidate.id === id)
    if (session) session.downloadBackupNeeded.value = false
  }

  function flushAll() {
    const tabsSaved = persistTabs()
    const saved = sessions.value.map(session => session.flushAutosave()).every(Boolean)
    return tabsSaved && saved
  }

  function dispose() {
    flushAll()
    sessions.value.forEach(session => session.dispose())
  }

  return {
    sessions,
    activeProjectId,
    activeSession,
    restoredCount,
    restoreWarning,
    tabsSaveFailed,
    activate,
    createProject,
    openProject,
    closeProject,
    markDownloaded,
    flushAll,
    dispose,
  }
}

export type LiveProjectManager = ReturnType<typeof createLiveProjectManager>

let sharedLiveProjects: LiveProjectManager | undefined

export function useLiveProjects(defaultName?: () => string) {
  sharedLiveProjects ??= createLiveProjectManager({ defaultName })
  return sharedLiveProjects
}
