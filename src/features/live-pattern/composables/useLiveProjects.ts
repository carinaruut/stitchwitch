import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { MAX_LIVE_PROJECT_FILE_SIZE, MAX_LIVE_PROJECT_TABS, type LiveProject, type NewLiveProject } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'
import { asLiveProject, createLiveProject } from '../domain/liveProject'

export const LIVE_PROJECT_TABS_KEY = 'stitch-live-tabs-v1'
export const LIVE_PROJECT_KEY_PREFIX = 'stitch-live-autosave:'

export type LiveProjectAutosaveStatus = 'saving' | 'saved' | 'error'

export interface LiveProjectSession {
  id: string
  project: Ref<LiveProject>
  autosaveStatus: Ref<LiveProjectAutosaveStatus>
  lastSavedAt: Ref<number | null>
  downloadBackupNeeded: Ref<boolean>
  flushAutosave: () => boolean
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

function readStoredTabs(storage: Storage): StoredTabsRead {
  try {
    const raw = storage.getItem(LIVE_PROJECT_TABS_KEY)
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

function readStoredProject(storage: Storage, id: string): LiveProject | null {
  try {
    const value = storage.getItem(liveProjectKey(id))
    return value && value.length <= MAX_LIVE_PROJECT_FILE_SIZE ? asLiveProject(JSON.parse(value)) : null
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
      storage.setItem(LIVE_PROJECT_TABS_KEY, JSON.stringify(value))
      tabsPersisted = true
      return true
    } catch {
      tabsPersisted = false
      markStorageError()
      return false
    }
  }

  function addSession(document: LiveProject, sessionOptions: { id?: string; recovered?: boolean; backupNeeded?: boolean } = {}) {
    if (sessions.value.length >= MAX_LIVE_PROJECT_TABS) throw appError('liveProject.tabs')
    const id = sessionOptions.id ?? createId()
    const project = ref(structuredClone(asLiveProject(document)))
    const autosaveStatus = ref<LiveProjectAutosaveStatus>(sessionOptions.recovered ? 'saved' : 'saving')
    const lastSavedAt = ref<number | null>(sessionOptions.recovered ? now() : null)
    const downloadBackupNeeded = ref(sessionOptions.backupNeeded ?? true)
    let autosaveTimer: ReturnType<typeof setTimeout> | null = null

    function flushAutosave() {
      if (autosaveTimer) clearTimeout(autosaveTimer)
      autosaveTimer = null
      try {
        const validated = asLiveProject(project.value)
        storage.setItem(liveProjectKey(id), JSON.stringify(validated))
        lastSavedAt.value = now()
        autosaveStatus.value = tabsPersisted ? 'saved' : 'error'
        return tabsPersisted
      } catch {
        autosaveStatus.value = 'error'
        return false
      }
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
      lastSavedAt,
      downloadBackupNeeded,
      flushAutosave,
      dispose: () => {
        stopAutosave()
        if (autosaveTimer) clearTimeout(autosaveTimer)
        autosaveTimer = null
      },
    }
    sessions.value = [...sessions.value, session]
    activeProjectId.value = id
    if (!sessionOptions.recovered) flushAutosave()
    return session
  }

  const stored = readStoredTabs(storage)
  if (stored.status === 'readable') {
    const { tabs: storedTabs } = stored
    for (const stored of storedTabs.projects) {
      const document = readStoredProject(storage, stored.id)
      if (!document) continue
      addSession(document, { id: stored.id, recovered: true })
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
    const [session] = sessions.value.splice(index, 1)
    session.dispose()
    sessions.value = [...sessions.value]
    try {
      storage.removeItem(liveProjectKey(id))
    } catch {
      // Closing the tab still succeeds when browser storage is unavailable.
    }
    if (activeProjectId.value === id) activeProjectId.value = sessions.value[Math.min(index, sessions.value.length - 1)]?.id ?? ''
    if (sessions.value.length === 0) addSession(createLiveProject({ name: defaultName() }))
    persistTabs()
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
