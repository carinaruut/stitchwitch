import { computed, type Ref } from 'vue'
import type { LiveProject, LiveStitchOperation } from '../../../types/livePattern'
import { activeLivePart, withActiveLivePart } from '../domain/liveProject'
import { evaluateLiveStitchOperations } from '../domain/stitchCounts'

export function useLiveStitches(project: Ref<LiveProject>) {
  const part = computed(() => activeLivePart(project.value))
  const canResetRows = computed(() => part.value.completedRows > 0 || part.value.stitchOperations.length > 0 || !!part.value.mirror?.overrides.length)
  const timeline = computed(() => evaluateLiveStitchOperations(part.value.castOnStitches, part.value.stitchOperations))
  const current = computed(() => {
    const entries = timeline.value
    const completed = part.value.completedRows
    for (let index = entries.length - 1; index >= 0; index--) {
      const entry = entries[index]!
      if (entry.operation.row <= completed) return entry.after
    }
    return { active: part.value.castOnStitches, held: 0 }
  })

  function commit(operations: LiveStitchOperation[], expandedRows = part.value.expandedRows) {
    project.value = withActiveLivePart(project.value, { stitchOperations: operations, expandedRows })
  }

  function setCastOn(castOnStitches: number, castOnNote = part.value.castOnNote) {
    project.value = withActiveLivePart(project.value, { castOnStitches, castOnNote })
  }

  function removeRow(row: number) {
    const currentPart = part.value
    if (row < 1 || !currentPart.stitchOperations.some(operation => operation.row === row)) return
    project.value = withActiveLivePart(project.value, {
      completedRows: currentPart.completedRows - Number(row <= currentPart.completedRows),
      rowCompletionTimes: currentPart.rowCompletionTimes && Object.fromEntries(Object.entries(currentPart.rowCompletionTimes).flatMap(([key, time]) => {
        const number = Number(key)
        return number === row ? [] : [[number - Number(number > row), time]]
      })),
      expandedRows: currentPart.expandedRows?.filter(number => number !== row).map(number => number - Number(number > row)),
      stitchOperations: currentPart.stitchOperations.flatMap(operation =>
        operation.row === row ? [] : [operation.row > row ? { ...operation, row: operation.row - 1 } : operation],
      ),
      ...(currentPart.mirror && { mirror: { ...currentPart.mirror, overrides: currentPart.mirror.overrides.flatMap(override =>
        override.row === row ? [] : [{ ...override, row: override.row - Number(override.row > row) }],
      ) } }),
    })
  }

  function resetRows() {
    if (!canResetRows.value) return
    project.value = withActiveLivePart(project.value, {
      completedRows: 0, rowCompletionTimes: undefined, stitchOperations: [], ...(part.value.mirror && { mirror: { ...part.value.mirror, overrides: [] } }),
    })
  }

  return { current, timeline, commit, setCastOn, removeRow, canResetRows, resetRows }
}

export type LiveStitchesController = ReturnType<typeof useLiveStitches>
