import { LIVE_STITCH_TECHNIQUES, MAX_LIVE_STITCHES, type LiveStitchOperation } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'

export interface LiveStitchCounts {
  active: number
  held: number
}

export interface EvaluatedLiveStitchOperation {
  operation: LiveStitchOperation
  before: LiveStitchCounts
  after: LiveStitchCounts
  incoming: number
  start?: number
  cursor: number
}

function copyCounts(counts: LiveStitchCounts): LiveStitchCounts {
  return { active: counts.active, held: counts.held }
}

export function applyLiveStitchOperation(counts: LiveStitchCounts, operation: LiveStitchOperation): LiveStitchCounts {
  const next = copyCounts(counts)
  if (operation.kind === 'instruction') next.active = operation.quantity
  else if (operation.stitchRule) next.active += operation.stitchRule.delta * operation.quantity
  else if (operation.technique) next.active += LIVE_STITCH_TECHNIQUES[operation.technique].delta * operation.quantity
  else if (operation.kind === 'increase' || operation.kind === 'castOn') next.active += operation.quantity
  else if (operation.kind === 'decrease' || operation.kind === 'castOff') next.active -= operation.quantity
  if (operation.kind === 'custom') next.active += operation.delta ?? 0
  if (operation.kind === 'hold') {
    next.active -= operation.quantity
    next.held += operation.quantity
  }
  if (operation.kind === 'resume') {
    next.active += operation.quantity
    next.held -= operation.quantity
  }
  if (next.active < 0) throw appError('liveProject.activeStitches')
  if (next.held < 0) throw appError('liveProject.heldStitches')
  if (next.active > MAX_LIVE_STITCHES || next.held > MAX_LIVE_STITCHES) throw appError('liveProject.stitchLimit')
  return next
}

export function evaluateLiveStitchOperations(castOnStitches: number | LiveStitchCounts, operations: readonly LiveStitchOperation[]): EvaluatedLiveStitchOperation[] {
  let counts = typeof castOnStitches === 'number' ? { active: castOnStitches, held: 0 } : castOnStitches
  let row = 0
  let incoming = counts.active
  let cursor = 0
  return operations
    .map((operation, index) => ({ operation, index }))
    .sort((left, right) => left.operation.row - right.operation.row || left.index - right.index)
    .map(({ operation }) => {
      if (operation.row !== row) {
        row = operation.row
        incoming = counts.active
        cursor = 0
      }
      const { kind, quantity, technique, position } = operation
      const toLast = kind === 'knitToLast' || kind === 'purlToLast'
      const work = kind === 'knit' || kind === 'purl' || toLast
      const consumes = technique ? (operation.stitchRule?.consumes ?? LIVE_STITCH_TECHNIQUES[technique].consumes) * quantity
        : work || kind === 'hold' || kind === 'custom' || kind === 'decrease' || kind === 'castOff' ? quantity : 0
      // Unpositioned legacy changes affect totals without claiming a location in the row.
      let start: number | undefined
      if (position || work) {
        start = position?.from === 'start' ? position.count
          : position?.from === 'end' ? incoming - position.count : cursor
        const end = toLast ? incoming - quantity : start + consumes
        if (position?.from === 'sequence' && end > incoming) throw appError('liveProject.rowStitchShortfall', { row, needed: end, available: incoming })
        if (start < cursor || end < start || end > incoming) throw appError('liveProject.stitchPosition', { row })
        cursor = end
      } else if ((technique || kind === 'custom') && consumes > counts.active) {
        throw appError('liveProject.stitchPosition', { row })
      }
      const before = copyCounts(counts)
      counts = applyLiveStitchOperation(counts, operation)
      return { operation, before, after: copyCounts(counts), incoming, start, cursor }
    })
}

export function liveStitchCountsAtRow(castOnStitches: number, operations: readonly LiveStitchOperation[], row: number): LiveStitchCounts {
  const evaluated = evaluateLiveStitchOperations(castOnStitches, operations.filter(operation => operation.row <= row))
  return evaluated.at(-1)?.after ?? { active: castOnStitches, held: 0 }
}
