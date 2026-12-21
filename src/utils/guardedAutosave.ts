type MergeSnapshot = (base: string, local: string, remote: string) => string | undefined

/** Track the local draft separately from the value written by a merged save. */
export function guardedAutosave(storage: Storage, key: string, initialStored: string | null, initialDraft: string | null, merge?: MergeSnapshot) {
  let stored = initialStored
  let draft = initialDraft
  let diverged = false
  const isCurrent = () => !diverged && storage.getItem(key) === stored

  return {
    isCurrent,
    backup<T>(local: T, validate: (value: unknown) => T, saveFailed: boolean) {
      if (!saveFailed) {
        try {
          const current = storage.getItem(key)
          if (current !== null) {
            return { document: current === JSON.stringify(local) ? local : validate(JSON.parse(current)), localDraft: false }
          }
        } catch {
          // A local download is still available if the saved copy cannot be read.
        }
      }
      return { document: local, localDraft: true }
    },
    save(next: string) {
      if (next === draft) return 'unchanged'
      const current = storage.getItem(key)
      let output = next
      if (current !== stored || diverged) {
        const merged = draft !== null && current !== null ? merge?.(draft, next, current) : undefined
        if (merged === undefined) return 'conflict'
        output = merged
      }
      if (current !== output) storage.setItem(key, output)
      stored = output
      draft = next
      diverged = output !== next
      return 'saved'
    },
    remove() {
      if (isCurrent()) storage.removeItem(key)
    },
  }
}

/** Register newly opened projects without replacing tabs saved by another page. */
export function mergeAutosaveTabAdditions<T extends { id: string }>(read: (raw: string) => {
  version: 1; activeProjectId: string; projects: T[]
} | null, maxProjects = Infinity): MergeSnapshot {
  return (base, local, remote) => {
    const previous = read(base)
    const next = read(local)
    const latest = read(remote)
    if (!previous || !next || !latest) return
    const known = new Set(previous.projects.map(project => project.id))
    const added = next.projects.filter(project => !known.has(project.id))
    if (!added.length || JSON.stringify(next.projects.filter(project => known.has(project.id))) !== JSON.stringify(previous.projects)) return
    const remoteIds = new Set(latest.projects.map(project => project.id))
    if (added.some(project => remoteIds.has(project.id)) || latest.projects.length + added.length > maxProjects) return
    const projects = [...latest.projects, ...added]
    const activeProjectId = projects.some(project => project.id === next.activeProjectId) ? next.activeProjectId : latest.activeProjectId
    return JSON.stringify({ ...latest, activeProjectId, projects })
  }
}

export function mergeAutosaveRename(location: 'pattern' | 'root', validate: (value: unknown) => unknown): MergeSnapshot {
  return (base, local, remote) => {
    try {
      type NamedDocument = { format: string; version: number; name?: string; pattern?: { name?: string } }
      const original = JSON.parse(base) as NamedDocument
      const edited = JSON.parse(local) as NamedDocument
      const latest = JSON.parse(remote) as NamedDocument
      const named = (document: NamedDocument) => location === 'pattern' ? document.pattern : document
      const originalFields = named(original)
      const editedFields = named(edited)
      const latestFields = named(latest)
      if (!originalFields || !editedFields || !latestFields) return
      const oldName = originalFields.name
      const newName = editedFields.name
      const remoteName = latestFields.name
      if (latest.format !== original.format || latest.version !== original.version
        || typeof newName !== 'string' || (remoteName !== oldName && remoteName !== newName)) return
      editedFields.name = oldName
      if (JSON.stringify(edited) !== base) return
      latestFields.name = newName
      validate(latest)
      return JSON.stringify(latest)
    } catch {
      // Do not replace an unreadable or incompatible saved snapshot.
    }
  }
}
