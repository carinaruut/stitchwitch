import { ref, watch } from 'vue'
import type { PatternCommandContext } from '../domain/patternCommandContext'
import type { StitchProject } from '../../../types/tracker'
import { guardedAutosave, mergeAutosaveRename } from '../../../utils/guardedAutosave'
import { asStitchProject } from '../../../utils/project'

export function usePatternAutosave(context: PatternCommandContext, autosaveKey: string, recovered: boolean, storage: Storage = localStorage, storedSnapshot: string | null = null) {
  const restoredAutosave = ref(recovered)
  const autosaveStatus = ref<'saving' | 'saved' | 'error'>('saving')
  const lastSavedAt = ref<number | null>(recovered ? Date.now() : null)
  const autosaveConflict = ref(false)
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null

  function snapshot() {
    const snapshot: StitchProject = {
      format: 'stitch-project',
      version: 1,
      pattern: {
        ...context.project.value,
        rows: context.project.value.cells.length,
        columns: context.project.value.cells[0].length,
      },
      ...(context.tracker.value ? { tracker: context.tracker.value } : {}),
    }
    return snapshot
  }
  const serialize = () => JSON.stringify(snapshot())
  const autosave = guardedAutosave(storage, autosaveKey, storedSnapshot, recovered && storedSnapshot !== null ? serialize() : null, mergeAutosaveRename('pattern', asStitchProject))

  function flushAutosave() {
    if (autosaveTimer) clearTimeout(autosaveTimer)
    autosaveTimer = null
    try {
      const result = autosave.save(serialize())
      autosaveConflict.value = result === 'conflict'
      if (autosaveConflict.value) {
        autosaveStatus.value = 'error'
        return
      }
      autosaveStatus.value = 'saved'
      if (result === 'saved') lastSavedAt.value = Date.now()
    } catch {
      autosaveStatus.value = 'error'
    }
  }

  function scheduleAutosave() {
    autosaveStatus.value = 'saving'
    if (autosaveTimer) clearTimeout(autosaveTimer)
    autosaveTimer = setTimeout(flushAutosave, 300)
  }

  const stopAutosave = watch([context.project, context.tracker], scheduleAutosave, { deep: true })
  if (recovered && storedSnapshot !== null) autosaveStatus.value = 'saved'
  else scheduleAutosave()

  function dispose() {
    stopAutosave()
    if (autosaveTimer) clearTimeout(autosaveTimer)
    autosaveTimer = null
  }

  function backupProject() {
    flushAutosave()
    return autosave.backup(snapshot(), asStitchProject, autosaveStatus.value === 'error')
  }

  return { restoredAutosave, autosaveStatus, autosaveConflict, lastSavedAt, flushAutosave, backupProject, scheduleAutosave, isAutosaveCurrent: autosave.isCurrent, removeAutosave: autosave.remove, dispose }
}
