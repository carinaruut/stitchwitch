import { computed, type Ref } from 'vue'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, type LiveProject } from '../../../types/livePattern'
import { activeLivePart, withActiveLivePart } from '../domain/liveProject'

export function useLivePattern(project: Ref<LiveProject>) {
  const part = computed(() => activeLivePart(project.value))
  const completedRows = computed(() => part.value.completedRows)
  const nextRow = computed(() => completedRows.value + 1)
  const canDecrement = computed(() => completedRows.value > 0)
  const canIncrement = computed(() => completedRows.value < MAX_LIVE_PROJECT_COMPLETED_ROWS)

  function increment() {
    if (!canIncrement.value) return false
    const row = nextRow.value
    const current = part.value
    if (!current.stitchOperations.some(operation => operation.row === row && operation.kind !== 'note')) {
      // Knit all incoming stitches, including when an earlier row is corrected later.
      project.value = withActiveLivePart(project.value, { completedRows: row, stitchOperations: [
        ...current.stitchOperations,
        { id: crypto.randomUUID(), row, kind: 'knitToLast', position: { from: 'sequence' }, quantity: 0 },
      ] })
    } else current.completedRows = row
    return true
  }

  function setCompletedRows(count: number) {
    if (!Number.isSafeInteger(count) || count < 0 || count > MAX_LIVE_PROJECT_COMPLETED_ROWS) return false
    part.value.completedRows = count
    return true
  }

  function decrement() {
    if (!canDecrement.value) return false
    part.value.completedRows -= 1
    return true
  }

  function reset() {
    if (!canDecrement.value) return false
    part.value.completedRows = 0
    return true
  }

  return { completedRows, nextRow, canDecrement, canIncrement, increment, decrement, reset, setCompletedRows }
}

export type LivePatternController = ReturnType<typeof useLivePattern>
