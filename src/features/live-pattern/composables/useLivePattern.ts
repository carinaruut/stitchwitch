import { computed, type Ref } from 'vue'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, type LiveProject } from '../../../types/livePattern'
import { asLiveProject } from '../domain/liveProject'

export function useLivePattern(project: Ref<LiveProject>) {
  const completedRows = computed(() => project.value.completedRows)
  const nextRow = computed(() => completedRows.value + 1)
  const canDecrement = computed(() => completedRows.value > 0)
  const canIncrement = computed(() => completedRows.value < MAX_LIVE_PROJECT_COMPLETED_ROWS)

  function increment() {
    if (!canIncrement.value) return false
    const row = nextRow.value
    const current = project.value
    if (!current.stitchOperations.some(operation => operation.row === row && operation.kind !== 'note')) {
      // Knit all incoming stitches, including when an earlier row is corrected later.
      const updated = asLiveProject({ ...current, completedRows: row, stitchOperations: [
        ...current.stitchOperations,
        { id: crypto.randomUUID(), row, kind: 'knitToLast', position: { from: 'sequence' }, quantity: 0 },
      ] })
      current.stitchOperations = updated.stitchOperations
    }
    current.completedRows = row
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
