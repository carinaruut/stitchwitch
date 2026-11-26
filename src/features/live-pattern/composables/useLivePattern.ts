import { computed, type Ref } from 'vue'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, type LiveProject } from '../../../types/livePattern'

export function useLivePattern(project: Ref<LiveProject>) {
  const completedRows = computed(() => project.value.completedRows)
  const nextRow = computed(() => completedRows.value + 1)
  const canDecrement = computed(() => completedRows.value > 0)
  const canIncrement = computed(() => completedRows.value < MAX_LIVE_PROJECT_COMPLETED_ROWS)

  function increment() {
    if (!canIncrement.value) return false
    project.value.completedRows += 1
    return true
  }

  function decrement() {
    if (!canDecrement.value) return false
    project.value.completedRows -= 1
    return true
  }

  function reset() {
    if (!canDecrement.value) return false
    project.value.completedRows = 0
    return true
  }

  return { completedRows, nextRow, canDecrement, canIncrement, increment, decrement, reset }
}

export type LivePatternController = ReturnType<typeof useLivePattern>
