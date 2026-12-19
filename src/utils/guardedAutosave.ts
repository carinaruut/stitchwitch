type MergeSnapshot = (base: string, local: string, remote: string) => string | undefined

/** Track the local draft separately from the value written by a merged save. */
export function guardedAutosave(storage: Storage, key: string, initialStored: string | null, initialDraft: string | null, merge?: MergeSnapshot) {
  let stored = initialStored
  let draft = initialDraft
  let diverged = false
  const isCurrent = () => !diverged && storage.getItem(key) === stored

  return {
    isCurrent,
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
