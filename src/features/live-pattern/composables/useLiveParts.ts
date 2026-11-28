import { computed, type Ref } from 'vue'
import { MAX_LIVE_PARTS, type LiveProject } from '../../../types/livePattern'
import { activeLivePart, asLiveProject, withActiveLivePart } from '../domain/liveProject'

export function useLiveParts(project: Ref<LiveProject>) {
  const active = computed(() => activeLivePart(project.value))
  const canAdd = computed(() => project.value.parts.length < MAX_LIVE_PARTS)
  const canRemove = computed(() => project.value.parts.length > 1)

  function select(id: string) {
    if (id !== project.value.activePartId && project.value.parts.some(part => part.id === id)) {
      project.value.activePartId = id
    }
  }

  function add(input: { title: string; note: string; castOnStitches: number }) {
    const id = crypto.randomUUID()
    project.value = asLiveProject({
      ...project.value,
      activePartId: id,
      parts: [...project.value.parts, { ...input, id, completedRows: 0, stitchOperations: [] }],
    })
  }

  function edit(title: string, note: string) {
    project.value = withActiveLivePart(project.value, { title, note })
  }

  function remove(id: string) {
    const current = project.value
    const index = current.parts.findIndex(part => part.id === id)
    if (!canRemove.value || index < 0) return false
    const parts = current.parts.filter(part => part.id !== id)
    const activePartId = current.activePartId === id
      ? parts[Math.min(index, parts.length - 1)]!.id
      : current.activePartId
    project.value = asLiveProject({ ...current, parts, activePartId })
    return true
  }

  return { active, canAdd, canRemove, select, add, edit, remove }
}
