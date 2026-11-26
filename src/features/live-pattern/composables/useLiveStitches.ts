import { computed, type Ref } from 'vue'
import type { LiveProject, LiveStitchOperation } from '../../../types/livePattern'
import { asLiveProject } from '../domain/liveProject'
import { evaluateLiveStitchOperations } from '../domain/stitchCounts'

export function useLiveStitches(project: Ref<LiveProject>) {
  const timeline = computed(() => evaluateLiveStitchOperations(project.value.castOnStitches, project.value.stitchOperations))
  const current = computed(() => {
    const entries = timeline.value
    const completed = project.value.completedRows
    for (let index = entries.length - 1; index >= 0; index--) {
      const entry = entries[index]!
      if (entry.operation.row <= completed) return entry.after
    }
    return { active: project.value.castOnStitches, held: 0 }
  })

  function commit(operations: LiveStitchOperation[]) {
    project.value.stitchOperations = asLiveProject({ ...project.value, stitchOperations: operations }).stitchOperations
  }

  function setCastOn(castOnStitches: number) {
    project.value.castOnStitches = asLiveProject({ ...project.value, castOnStitches }).castOnStitches
  }

  return { current, timeline, commit, setCastOn }
}

export type LiveStitchesController = ReturnType<typeof useLiveStitches>
