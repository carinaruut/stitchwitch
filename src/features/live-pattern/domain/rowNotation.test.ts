import { describe, expect, it } from 'vitest'
import { formatRowNotation, parseRowNotation, rowNotationToken } from './rowNotation'
import { evaluateLiveStitchOperations } from './stitchCounts'

describe('live row notation', () => {
  it('reads knitting shorthand and counts shaping without consuming the new stitches', () => {
    const steps = parseRowNotation('k3, m1l, k3, m1r, k5, yo', 1)
    const row = evaluateLiveStitchOperations(11, steps)
    expect(row.at(-1)).toMatchObject({ cursor: 11, after: { active: 14 } })
    expect(formatRowNotation(steps.map(step => rowNotationToken(step)!))).toBe('k3, M1L, k3, M1R, k5, YO')
  })

  it('round-trips repeat shorthand without changing the stitch total', () => {
    const steps = parseRowNotation('[k 1, YO] x 8', 1)
    expect(evaluateLiveStitchOperations(8, steps).at(-1)?.after.active).toBe(16)
    expect(formatRowNotation(steps.map(step => rowNotationToken(step)!))).toBe('[k1, YO] × 8')
  })

  it('groups the repeats on either side of an uneven divider gap', () => {
    const steps = parseRowNotation('[k5, K2tog] × 3, k6, [K2tog, k5] × 3', 1)
    const formatted = formatRowNotation(steps.map(step => rowNotationToken(step)!))
    expect(formatted).toBe('[k5, K2tog] × 3, k6, [K2tog, k5] × 3')
    expect(parseRowNotation(formatted, 1)).toEqual(steps)
    expect(evaluateLiveStitchOperations(48, steps).at(-1)?.after.active).toBe(42)
  })

  it('keeps knit-only rows at the same total and reports an exact shortfall', () => {
    const steps = parseRowNotation('knit 30 sts', 1)
    expect(evaluateLiveStitchOperations(30, steps).at(-1)?.after.active).toBe(30)
    expect(() => evaluateLiveStitchOperations(8, steps)).toThrowError(expect.objectContaining({ translationKey: 'errors.liveProject.rowStitchShortfall' }))
  })

  it('rejects malformed instructions and oversized repeats', () => {
    expect(() => parseRowNotation('k2, [YO, k1', 1)).toThrow()
    expect(() => parseRowNotation('[k1, YO] x 1000000', 1)).toThrow()
  })
})
