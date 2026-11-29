import { describe, expect, it } from 'vitest'
import { translate } from '../../../i18n'
import { activeLivePart, createLiveProject, withActiveLivePart } from './liveProject'
import { buildLiveMirror } from './mirror'
import { parseRowNotation, rowNotationToken } from './rowNotation'
import { buildLiveWrittenInstructions, formatLiveWrittenText } from './writtenInstructions'

const glove = (castOnStitches: number) => createLiveProject({ name: 'Glove', castOnStitches })

describe('live mirror', () => {
  it('casts off stitches at the recorded position and preserves the resulting total when mirrored', () => {
    const project = withActiveLivePart(glove(20), {
      mirror: { overrides: [] }, stitchOperations: [
        ...parseRowNotation('k5, cast off 8, k7', 1),
        ...parseRowNotation('bind off 12', 2),
      ],
    })
    const [partial, final] = buildLiveMirror(activeLivePart(project))
    expect(partial?.entries?.[1]).toMatchObject({ operation: { kind: 'castOff', quantity: 8 }, start: 7, cursor: 15 })
    expect(final?.entries?.at(-1)?.after).toEqual({ active: 0, held: 0 })
    const written = buildLiveWrittenInstructions(project, translate)
    expect(written.parts.map(part => part.rows.slice(1).map(row => row.lines))).toEqual([
      [['k5, BO 8, k7 (12)'], ['BO 12 (0)']],
      [['k7, BO 8, k5 (12)'], ['BO 12 (0)']],
    ])
    expect(() => withActiveLivePart(glove(20), { stitchOperations: parseRowNotation('k15, BO 8', 1) }))
      .toThrowError(expect.objectContaining({ translationKey: 'errors.liveProject.rowStitchShortfall' }))
  })

  it('casts new stitches onto the needle without consuming incoming or held stitches', () => {
    const project = withActiveLivePart(glove(20), {
      mirror: { overrides: [] }, stitchOperations: parseRowNotation('k5, cast on 8, k15', 1),
    })
    const [row] = buildLiveMirror(activeLivePart(project))
    expect(row?.original[1]).toMatchObject({ operation: { kind: 'castOn', quantity: 8 }, start: 5, cursor: 5, after: { active: 28, held: 0 } })
    expect(row?.entries?.at(-1)).toMatchObject({ cursor: 20, after: { active: 28, held: 0 } })
    const written = buildLiveWrittenInstructions(project, translate)
    expect(written.parts.map(part => part.rows[1]?.lines)).toEqual([
      ['k5, CO 8, k15 (28)'], ['k15, CO 8, k5 (28)'],
    ])
    expect(parseRowNotation('CO 8', 1)[0]).toMatchObject({ kind: 'castOn', quantity: 8 })
    expect(() => parseRowNotation('CO 0', 1)).toThrow()
  })

  it('reverses consumed stitch positions and swaps directional techniques', () => {
    const part = activeLivePart(withActiveLivePart(glove(18), {
      mirror: { overrides: [] }, stitchOperations: [
        ...parseRowNotation('SSK, k14, K2tog', 23), ...parseRowNotation('k3, M1L, p13', 24),
        { row: 24, kind: 'note', quantity: 1, note: 'Check fit' },
        { row: 25, kind: 'decrease', technique: 'SSK', quantity: 1, position: { from: 'end', count: 6 } },
      ],
    }))
    const [first, second, third] = buildLiveMirror(part)
    expect(first?.operations.map(rowNotationToken)).toEqual(['SSK', 'k14', 'K2tog'])
    expect(first?.entries?.at(-1)?.after).toEqual({ active: 16, held: 0 })
    expect(second?.operations.map(rowNotationToken)).toEqual(['p13', 'M1R', 'k3', undefined])
    expect(second?.operations.at(-1)?.note).toBe('Check fit')
    expect(third?.operations[0]).toMatchObject({ technique: 'K2tog', position: { from: 'start', count: 4 } })
  })

  it('moves a thumb opening and its return to the opposite side and exports both sides', () => {
    const project = withActiveLivePart(glove(32), { mirror: { overrides: [] }, stitchOperations: [
      ...parseRowNotation('k5, hold 8, k19', 1), ...parseRowNotation('k5, resume 8, k19', 2),
    ] })
    const [hold, resume] = buildLiveMirror(activeLivePart(project))
    expect(hold?.operations.map(rowNotationToken)).toEqual(['k19', 'hold 8', 'k5'])
    expect(resume?.operations.map(rowNotationToken)).toEqual(['k19', 'resume 8', 'k5'])
    expect(resume?.entries?.at(-1)?.after).toEqual({ active: 32, held: 0 })
    const text = formatLiveWrittenText(buildLiveWrittenInstructions(project, translate))
    expect(text).toContain('Original: Glove\nRow 0:\n  Cast on 32 stitches\n\nRow 1:\n  k5, hold 8, k19 (24 active, 8 held)')
    expect(text).toContain('Mirror: Glove\nRow 0:\n  Cast on 32 stitches\n\nRow 1:\n  k19, hold 8, k5 (24 active, 8 held)')
  })

  it('keeps the unworked stitches at the mirrored edge and renders the rest as a repeat', () => {
    const project = withActiveLivePart(glove(34), { mirror: { overrides: [] }, stitchOperations: [
      ...parseRowNotation('[k5, YO, k10] × 2', 1),
    ] })
    const [row] = buildLiveMirror(activeLivePart(project))
    expect(row?.entries?.[0]?.start).toBe(4)
    expect(row?.entries?.at(-1)?.after.active).toBe(36)
    expect(buildLiveWrittenInstructions(project, translate).parts[1]?.rows[1]?.lines)
      .toEqual(['Start after 4 stitches: [k10, YO, k5] × 2 (36)'])
  })

  it('moves edge decreases to the middle of a circular mirror without changing the stitch total', () => {
    const flat = withActiveLivePart(glove(36), {
      mirror: { overrides: [] }, stitchOperations: parseRowNotation('SSK, k32, K2tog', 1),
    })
    expect(buildLiveMirror(activeLivePart(flat))[0]?.operations.map(rowNotationToken)).toEqual(['SSK', 'k32', 'K2tog'])
    const circular = withActiveLivePart(flat, { mirror: { mode: 'circular', overrides: [] } })
    expect(buildLiveWrittenInstructions(circular, translate).parts[1]?.rows[1]?.lines)
      .toEqual(['k16, K2tog, SSK, k16 (34)'])
  })

  it('marks a round for review when its new beginning would split a stitch hold', () => {
    const project = withActiveLivePart(glove(32), {
      mirror: { mode: 'circular', overrides: [] }, stitchOperations: parseRowNotation('k12, hold 8, k12', 1),
    })
    const [row] = buildLiveMirror(activeLivePart(project))
    expect(row?.review).toBe(true)
    expect(row?.operations.filter(operation => operation.kind === 'hold')).toMatchObject([{ quantity: 8 }])
  })

  it('keeps stale corrections, propagates review, and regenerates after reset', () => {
    const source = withActiveLivePart(glove(12), {
      mirror: { overrides: [{ row: 2, notation: 'k12' }] },
      stitchOperations: [...parseRowNotation('k6, K2tog, k4', 1), ...parseRowNotation('k10', 2), ...parseRowNotation('k to last 0', 3)],
    })
    const rows = buildLiveMirror(activeLivePart(source))
    expect(rows.map(row => row.review)).toEqual([false, true, true])
    expect(rows[1]?.override).toBe('k12')
    expect(rows[1]?.entries).toBeUndefined()
    const reset = withActiveLivePart(source, { mirror: { overrides: [] } })
    expect(buildLiveMirror(activeLivePart(reset)).map(row => row.review)).toEqual([false, false, false])
  })

  it('retains ambiguous techniques and unpositioned legacy changes for review', () => {
    const project = withActiveLivePart(glove(8), { mirror: { overrides: [] }, stitchOperations: [
      ...parseRowNotation('k1, KFB, k6', 1), { row: 2, kind: 'increase', quantity: 1 },
    ] })
    const [first, second] = buildLiveMirror(activeLivePart(project))
    expect(first?.operations.map(rowNotationToken)).toEqual(['k6', 'KFB', 'k1'])
    expect(first?.review).toBe(true)
    expect(second?.operations[0]?.position).toBeUndefined()
    expect(second?.review).toBe(true)
    expect(formatLiveWrittenText(buildLiveWrittenInstructions(project, translate))).toContain('Review mirror\n  k6, KFB, k1')
  })
})
