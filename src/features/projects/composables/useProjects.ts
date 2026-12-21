import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { NewPatternProject } from '../../../types/pattern'
import type { StitchProject } from '../../../types/tracker'
import { asStitchProject } from '../../../utils/project'
import { createStableId } from '../../../utils/validation'
import { createGrid } from '../../../utils/grid'
import { guardedAutosave, mergeAutosaveTabAdditions } from '../../../utils/guardedAutosave'
import { createDefaultProject, createPattern, type PatternState } from '../../editor/composables/usePattern'
import { useTracker, type TrackerController } from '../../tracker/composables/useTracker'

const LEGACY_AUTOSAVE_KEY = 'stitch-project-autosave'
const TABS_KEY = 'stitch-project-tabs-v1'
const PROJECT_KEY_PREFIX = 'stitch-project-autosave:'

export type ProjectWorkspace = 'editor' | 'tracker'
export interface ProjectSession {
  id: string
  pattern: PatternState
  tracker: TrackerController
  workspace: Ref<ProjectWorkspace>
  downloadBackupNeeded: Ref<boolean>
  dispose: () => void
}

interface StoredTabs {
  version: 1
  activeProjectId: string
  projects: Array<{ id: string; workspace: ProjectWorkspace }>
}

function projectKey(id: string) {
  return `${PROJECT_KEY_PREFIX}${id}`
}

function readStoredTabs(raw: string | null): StoredTabs | null {
  try {
    const value = JSON.parse(raw ?? 'null') as Partial<StoredTabs> | null
    if (value?.version !== 1 || typeof value.activeProjectId !== 'string' || !Array.isArray(value.projects)) return null
    const projects = value.projects.filter((item): item is { id: string; workspace: ProjectWorkspace } => (
      typeof item?.id === 'string' && (item.workspace === 'editor' || item.workspace === 'tracker')
    ))
    return projects.length > 0 ? { version: 1, activeProjectId: value.activeProjectId, projects } : null
  } catch {
    return null
  }
}

function readDocument(key: string): { document: StitchProject; raw: string } | null {
  try {
    const value = localStorage.getItem(key)
    return value ? { document: asStitchProject(JSON.parse(value)), raw: value } : null
  } catch {
    return null
  }
}

function newDocument(): StitchProject {
  return { format: 'stitch-project', version: 1, pattern: createDefaultProject() }
}

function documentFromInput(input: NewPatternProject): StitchProject {
  return {
    format: 'stitch-project',
    version: 1,
    pattern: {
      ...input,
      format: 'stitch-pattern',
      version: 1,
      rowIds: Array.from({ length: input.rows }, createStableId),
      columnIds: Array.from({ length: input.columns }, createStableId),
      previewStitch: 'knit',
      recentColors: [],
      swatches: [],
      palette: [],
      materials: [],
      repeatBoxes: [],
      annotations: [],
      cells: createGrid(input.rows, input.columns, input.backgroundColor),
    },
  }
}

function createProjectManager() {
  const sessions = shallowRef<ProjectSession[]>([])
  const activeProjectId = ref('')
  let restoredCount = 0
  const tabsSaveFailed = ref(false)
  let initialTabs: string | null = null
  try { initialTabs = localStorage.getItem(TABS_KEY) } catch { /* Report on save. */ }
  const tabsAutosave = guardedAutosave(localStorage, TABS_KEY, initialTabs, null, mergeAutosaveTabAdditions(readStoredTabs))

  function persistTabs() {
    try {
      const value: StoredTabs = {
        version: 1,
        activeProjectId: activeProjectId.value,
        projects: sessions.value.map((session) => ({ id: session.id, workspace: session.workspace.value })),
      }
      tabsSaveFailed.value = tabsAutosave.save(JSON.stringify(value)) === 'conflict'
    } catch {
      tabsSaveFailed.value = true
    }
    return !tabsSaveFailed.value
  }

  function addSession(document: StitchProject, options: { id?: string; workspace?: ProjectWorkspace; recovered?: boolean; backupNeeded?: boolean; storedSnapshot?: string } = {}) {
    const id = options.id ?? crypto.randomUUID()
    const pattern = createPattern(document, { autosaveKey: projectKey(id), recovered: options.recovered, storedSnapshot: options.storedSnapshot })
    const session: ProjectSession = {
      id,
      pattern,
      tracker: useTracker(pattern.project, pattern.tracker, pattern.scheduleAutosave),
      workspace: ref(options.workspace ?? 'editor'),
      downloadBackupNeeded: ref(options.backupNeeded ?? Boolean(options.recovered)),
      dispose: () => {},
    }
    const stopWorkspace = watch(session.workspace, persistTabs)
    const stopDirty = watch([pattern.project, pattern.tracker], () => {
      session.downloadBackupNeeded.value = true
    }, { deep: true })
    session.dispose = () => {
      stopWorkspace()
      stopDirty()
      pattern.dispose()
    }
    sessions.value = [...sessions.value, session]
    activeProjectId.value = id
    if (!options.recovered) {
      pattern.flushAutosave()
      if (!persistTabs() || pattern.autosaveStatus.value === 'error') session.downloadBackupNeeded.value = true
    }
    return session
  }

  const storedTabs = readStoredTabs(initialTabs)
  if (storedTabs) {
    for (const stored of storedTabs.projects) {
      const document = readDocument(projectKey(stored.id))
      if (document) {
        addSession(document.document, { id: stored.id, workspace: stored.workspace, recovered: true, storedSnapshot: document.raw })
        restoredCount += 1
      }
    }
    if (sessions.value.some((session) => session.id === storedTabs.activeProjectId)) activeProjectId.value = storedTabs.activeProjectId
  }

  if (sessions.value.length === 0) {
    const legacy = readDocument(LEGACY_AUTOSAVE_KEY)
    if (legacy) {
      addSession(legacy.document, { recovered: true })
      restoredCount = 1
      try {
        sessions.value[0].pattern.flushAutosave()
        if (sessions.value[0].pattern.autosaveStatus.value === 'saved') localStorage.removeItem(LEGACY_AUTOSAVE_KEY)
      } catch {
        // Keep the legacy copy if migration cannot complete.
      }
    } else addSession(newDocument())
  }
  persistTabs()

  const activeSession = computed(() => sessions.value.find((session) => session.id === activeProjectId.value) ?? sessions.value[0])

  function activate(id: string) {
    if (!sessions.value.some((session) => session.id === id)) return
    activeProjectId.value = id
    persistTabs()
  }

  function createProject(input: NewPatternProject) {
    return addSession(documentFromInput(input), { backupNeeded: true })
  }

  function openProject(document: StitchProject, options: { backupNeeded?: boolean } = {}) {
    return addSession(document, options)
  }

  function closeProject(id: string) {
    const index = sessions.value.findIndex((session) => session.id === id)
    if (index < 0) return
    try {
      if (!tabsAutosave.isCurrent() || !sessions.value[index].pattern.isAutosaveCurrent()) {
        tabsSaveFailed.value = true
        return
      }
    } catch {
      tabsSaveFailed.value = true
      return
    }
    const [session] = sessions.value.splice(index, 1)
    session.dispose()
    sessions.value = [...sessions.value]
    if (activeProjectId.value === id) {
      activeProjectId.value = sessions.value[Math.min(index, sessions.value.length - 1)]?.id ?? ''
    }
    if (sessions.value.length === 0) addSession(newDocument())
    if (persistTabs()) {
      try { session.pattern.removeAutosave() } catch { /* Keep the browser copy. */ }
    }
  }

  function flushAll() {
    sessions.value.forEach((session) => session.pattern.flushAutosave())
    persistTabs()
  }

  return {
    sessions,
    activeProjectId,
    activeSession,
    restoredCount,
    tabsSaveFailed,
    activate,
    createProject,
    openProject,
    closeProject,
    flushAll,
  }
}

export type ProjectManager = ReturnType<typeof createProjectManager>

let sharedProjects: ProjectManager | undefined

export function useProjects() {
  sharedProjects ??= createProjectManager()
  return sharedProjects
}

export function activePatternProxy(projects: ProjectManager): PatternState {
  return new Proxy({} as PatternState, {
    get(_target, property: keyof PatternState) {
      const value = projects.activeSession.value.pattern[property]
      if (typeof value === 'function') {
        return (...args: unknown[]) => {
          const method = projects.activeSession.value.pattern[property] as (...methodArgs: unknown[]) => unknown
          return method(...args)
        }
      }
      return value
    },
  })
}
