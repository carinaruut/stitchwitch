import { describe, expect, it } from 'vitest'
import type { LiveStitchTechnique } from '../../../types/livePattern'
import { parseRowNotation } from './rowNotation'
import { distributeShaping, formatShapingRow } from './shaping'
import { evaluateLiveStitchOperations } from './stitchCounts'

describe('live shaping helper', () => {
  it.each([
    [20, 4, 'M1L', 'k2, M1L, k5, M1L, k5, M1L, k5, M1L, k3', 24],
    [24, 2, 'K2tog', 'k5, K2tog, k10, K2tog, k5', 22],
  ] as const)('balances shaping gaps across the marker in a %i-stitch round', (incoming, count, technique, notation, result) => {
    const changes = distributeShaping(incoming, count, technique, false, 'circular')
    expect(formatShapingRow(incoming, changes, false, 'circular')).toEqual({ notation, result })
    expect(evaluateLiveStitchOperations(incoming, parseRowNotation(notation, 1)).at(-1)).toMatchObject({ cursor: incoming, after: { active: result } })
  })

  it('allows a make-one at the round marker but treats the start and end as the same gap', () => {
    const changes = distributeShaping(2, 2, 'M1R', false, 'circular')
    expect(formatShapingRow(2, changes, false, 'circular')).toEqual({ notation: '[M1R, k1] × 2', result: 4 })
    expect(() => formatShapingRow(2, changes, false)).toThrow()
    expect(() => formatShapingRow(2, [{ after: 0, technique: 'M1L' }, { after: 2, technique: 'M1R' }], false, 'circular')).toThrow()
  })

  it.each([
    [20, 4, 'M1L', 24, 'k4, M1L, k4, M1L, k4, M1L, k4, M1L, k4'],
    [24, 2, 'K2tog', 22, 'k7, K2tog, k6, K2tog, k7'],
    [11, 3, 'KFB', 14, 'k2, KFB, k2, KFB, k2, KFB, k2'],
    [12, 3, 'SSK', 9, 'k2, SSK, k1, SSK, k2, SSK, k1'],
  ] as const)('works the entire %i-stitch row with %i %s changes', (incoming, count, technique, result, notation) => {
    const layout = distributeShaping(incoming, count, technique, false)
    expect(formatShapingRow(incoming, layout, false)).toEqual({ notation, result })
    expect(evaluateLiveStitchOperations(incoming, parseRowNotation(notation, 1)).at(-1)).toMatchObject({ cursor: incoming, after: { active: result } })
  })

  it('reserves both plain edge stitches when requested', () => {
    expect(formatShapingRow(5, distributeShaping(5, 2, 'KFB', true), true).notation).toBe('k1, KFB, k1, KFB, k1')
    expect(distributeShaping(3, 2, 'KFB', false).map(change => change.after)).toEqual([0, 2])
    expect(() => distributeShaping(3, 2, 'KFB', true)).toThrow()
  })

  it('uses edited positions and techniques in stitch order and allows mixed shaping', () => {
    const preview = formatShapingRow(20, [
      { after: 16, technique: 'P2tog' }, { after: 3, technique: 'KFB' }, { after: 0, technique: 'YO' }, { after: 12, technique: 'M1R' },
    ], false)
    expect(preview).toEqual({ notation: 'YO, k3, KFB, k8, M1R, k4, P2tog, k2', result: 22 })
    expect(evaluateLiveStitchOperations(20, parseRowNotation(preview.notation, 2)).at(-1)).toMatchObject({ cursor: 20, after: { active: 22 } })
  })

  it.each([
    [0, 'M1L', 3, 'KFB'], [4, 'K2tog', 5, 'SSK'], [3, 'M1L', 3, 'M1R'], [8, 'K2tog', 7, 'KFB'],
  ] as const)('rejects conflicting or invalid positions (%i %s, %i %s)', (after, technique, second, other) => {
    expect(() => formatShapingRow(9, [{ after, technique }, { after: second, technique: other }], false)).toThrow()
  })

  it.each<[number, number, LiveStitchTechnique]>([[2, 2, 'M1R'], [5, 3, 'P2tog'], [5, 0, 'YO'], [5, 1.5, 'KFB']])('rejects impossible layouts (%i stitches, %i changes, %s)', (incoming, count, technique) => {
    expect(() => distributeShaping(incoming, count, technique, false)).toThrow()
  })
})
