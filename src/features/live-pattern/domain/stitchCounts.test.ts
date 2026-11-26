import { describe, expect, it } from 'vitest'
import { MAX_LIVE_STITCHES, type LiveStitchOperation } from '../../../types/livePattern'
import { applyLiveStitchOperation, evaluateLiveStitchOperations, liveStitchCountsAtRow } from './stitchCounts'

describe('live stitch counts', () => {
  it('counts positioned increases and a full sequence against the same incoming row', () => {
    const left = { row: 5, kind: 'increase', technique: 'M1L', quantity: 1 } as const
    const right = { row: 5, kind: 'increase', technique: 'M1R', quantity: 1 } as const
    const quick = evaluateLiveStitchOperations(40, [
      { ...left, position: { from: 'start', count: 10 } },
      { ...right, position: { from: 'end', count: 10 } },
    ])
    const sequence = evaluateLiveStitchOperations(40, [
      { row: 5, kind: 'knit', quantity: 10 }, { ...left, position: { from: 'sequence' } },
      { row: 5, kind: 'knit', quantity: 20 }, { ...right, position: { from: 'sequence' } },
      { row: 5, kind: 'knit', quantity: 10 },
    ])
    expect(quick.map(entry => entry.start)).toEqual([10, 30])
    expect(sequence.filter(entry => entry.operation.technique).map(entry => entry.start)).toEqual([10, 30])
    expect(sequence.at(-1)?.cursor).toBe(40)
    expect(sequence.at(-1)?.after.active).toBe(42)
    expect(quick.at(-1)?.after.active).toBe(42)
  })

  it('recalculates end-relative decreases and rejects overlaps', () => {
    const decreases: LiveStitchOperation[] = [
      { row: 11, kind: 'decrease', technique: 'SSK', quantity: 1, position: { from: 'start', count: 2 } },
      { row: 11, kind: 'decrease', technique: 'K2tog', quantity: 1, position: { from: 'end', count: 4 } },
    ]
    expect(evaluateLiveStitchOperations(40, decreases).at(-1)).toMatchObject({ start: 36, after: { active: 38 } })
    const increased = evaluateLiveStitchOperations(40, [
      { row: 5, kind: 'increase', technique: 'YO', quantity: 1, position: { from: 'start', count: 0 } },
      { row: 5, kind: 'increase', technique: 'KFB', quantity: 1, position: { from: 'start', count: 0 } },
      ...decreases,
    ])
    expect(increased.map(entry => entry.after.active)).toEqual([41, 42, 41, 40])
    expect(increased.at(-1)?.start).toBe(38)
    expect(() => evaluateLiveStitchOperations(7, decreases)).toThrowError(expect.objectContaining({ translationKey: 'errors.liveProject.stitchPosition' }))
  })

  it('recomputes the 20 to 24 to 22 shaping journey by row', () => {
    const operations: LiveStitchOperation[] = [
      { row: 11, kind: 'decrease', quantity: 2 },
      { row: 5, kind: 'increase', quantity: 4 },
    ]

    const timeline = evaluateLiveStitchOperations(20, operations)
    expect(timeline.map(entry => ({ row: entry.operation.row, before: entry.before.active, after: entry.after.active }))).toEqual([
      { row: 5, before: 20, after: 24 },
      { row: 11, before: 24, after: 22 },
    ])
    expect(liveStitchCountsAtRow(20, operations, 4)).toEqual({ active: 20, held: 0 })
    expect(liveStitchCountsAtRow(20, operations, 5)).toEqual({ active: 24, held: 0 })
    expect(liveStitchCountsAtRow(20, operations, 11)).toEqual({ active: 22, held: 0 })
  })

  it('tracks active and held stitches independently', () => {
    const timeline = evaluateLiveStitchOperations(20, [
      { row: 2, kind: 'hold', quantity: 6 },
      { row: 4, kind: 'resume', quantity: 2 },
    ])

    expect(timeline[0]?.after).toEqual({ active: 14, held: 6 })
    expect(timeline[1]?.after).toEqual({ active: 16, held: 4 })
  })

  it('rejects impossible negative and oversized totals', () => {
    expect(() => applyLiveStitchOperation({ active: 3, held: 0 }, { row: 1, kind: 'decrease', quantity: 4 })).toThrowError(expect.objectContaining({
      translationKey: 'errors.liveProject.activeStitches',
    }))
    expect(() => applyLiveStitchOperation({ active: 3, held: 1 }, { row: 1, kind: 'resume', quantity: 2 })).toThrowError(expect.objectContaining({
      translationKey: 'errors.liveProject.heldStitches',
    }))
    expect(() => applyLiveStitchOperation({ active: MAX_LIVE_STITCHES, held: 0 }, { row: 1, kind: 'increase', quantity: 1 })).toThrowError(expect.objectContaining({
      translationKey: 'errors.liveProject.stitchLimit',
    }))
  })
})
