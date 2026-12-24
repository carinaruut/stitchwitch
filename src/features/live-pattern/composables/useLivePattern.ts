import { computed, type Ref } from 'vue'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, type LiveProject } from '../../../types/livePattern'
import { activeLivePart, withActiveLivePart } from '../domain/liveProject'

export function useLivePattern(project: Ref<LiveProject>) {
  const part = computed(() => activeLivePart(project.value))
  const completedRows = computed(() => part.value.completedRows)
  const nextRow = computed(() => completedRows.value + 1)
  const canDecrement = computed(() => completedRows.value > 0)
  const canIncrement = computed(() => completedRows.value < MAX_LIVE_PROJECT_COMPLETED_ROWS)
  const recentCompletions = computed(() => [completedRows.value, completedRows.value - 1].flatMap(row => {
    const time = part.value.rowCompletionTimes?.[row]
    return time === undefined ? [] : [{ row, time }]
  }))

  function increment() {
    if (!canIncrement.value) return false
    const row = nextRow.value
    const current = part.value
    const rowCompletionTimes = { ...current.rowCompletionTimes, [row]: Date.now() }
    if (!current.stitchOperations.some(operation => operation.row === row && operation.kind !== 'note')) {
      // Knit all incoming stitches, including when an earlier row is corrected later.
      project.value = withActiveLivePart(project.value, { completedRows: row, rowCompletionTimes, stitchOperations: [
        ...current.stitchOperations,
        { id: crypto.randomUUID(), row, kind: 'knitToLast', position: { from: 'sequence' }, quantity: 0 },
      ] })
    } else project.value = withActiveLivePart(project.value, { completedRows: row, rowCompletionTimes })
    return true
  }

  function setCompletedRows(count: number) {
    if (!Number.isSafeInteger(count) || count < 0 || count > MAX_LIVE_PROJECT_COMPLETED_ROWS) return false
    const current = part.value
    if (count < current.completedRows && current.rowCompletionTimes) {
      const remaining = Object.entries(current.rowCompletionTimes).filter(([row]) => Number(row) <= count)
      current.rowCompletionTimes = remaining.length ? Object.fromEntries(remaining) : undefined
    }
    current.completedRows = count
    return true
  }

  function decrement() {
    if (!canDecrement.value) return false
    return setCompletedRows(completedRows.value - 1)
  }

  function reset() {
    if (!canDecrement.value) return false
    return setCompletedRows(0)
  }

  return { completedRows, nextRow, canDecrement, canIncrement, recentCompletions, increment, decrement, reset, setCompletedRows }
}

export type LivePatternController = ReturnType<typeof useLivePattern>
