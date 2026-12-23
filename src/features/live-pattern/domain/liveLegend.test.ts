import { describe, expect, it } from 'vitest'
import { asLiveProject, createLiveProject, restartLiveProject, withActiveLivePart } from './liveProject'
import { asLiveLegendFile, defaultLegendGroups } from './liveLegend'
import { previewLegendTotals, withLiveLegend } from './legendPreview'
import { parseRowNotation } from './rowNotation'

const sd = { abbreviation: 'SD', description: 'Slip 1, knit 2 together, pass the slipped stitch over.', consumes: 3, delta: -2 }

describe('Live Pattern stitch legends', () => {
  it('uses two stitches for SKP and recalculates recorded repeats when its rule is edited or reset', () => {
    const project = withActiveLivePart(createLiveProject({ name: 'Glove', castOnStitches: 10 }), {
      stitchOperations: parseRowNotation('skp × 2, k6', 1),
    })
    const changed = withLiveLegend(project, [{ abbreviation: 'SKP', description: 'Custom SKP', consumes: 2, delta: -2, builtIn: true }])
    expect(previewLegendTotals(project, changed)).toMatchObject([{ row: 1, before: 8, total: 6 }])
    const restored = asLiveProject(JSON.parse(JSON.stringify(changed)))
    expect(previewLegendTotals(restored, withLiveLegend(restored, []))).toMatchObject([{ row: 1, before: 6, total: 8 }])
  })

  it('preserves older rows that used SKP as a custom abbreviation', () => {
    const project = createLiveProject({ name: 'Glove', castOnStitches: 10 })
    const restored = asLiveProject({ ...project, version: 4, legend: [{ ...sd, abbreviation: 'SKP' }], parts: [{
      ...project.parts[0], stitchOperations: [{ row: 1, kind: 'custom', abbreviation: 'SKP', quantity: 3, delta: -2, position: { from: 'sequence' } }],
    }] })
    expect(restored.legend?.[0]).toMatchObject({ abbreviation: 'SKP', builtIn: true })
    expect(restored.parts[0]?.stitchOperations[0]).toMatchObject({ technique: 'SKP', quantity: 1, stitchRule: { consumes: 3, delta: -2 } })
  })

  it('keeps an existing custom rule when its name becomes a default stitch', () => {
    const custom = { ...sd, abbreviation: 'PFB' }
    const project = createLiveProject({ name: 'Glove', castOnStitches: 10 })
    const restored = asLiveProject({ ...project, version: 4, legend: [custom], parts: [{
      ...project.parts[0], stitchOperations: [{ row: 1, kind: 'custom', abbreviation: 'PFB', quantity: 3, delta: -2, position: { from: 'sequence' } }],
      mirror: { overrides: [{ row: 1, notation: 'k7, PFB' }] },
    }] })
    expect(restored.legend).toEqual([custom])
    expect(restored.parts[0]?.stitchOperations[0]).toMatchObject({ kind: 'custom', abbreviation: 'PFB', quantity: 3, delta: -2 })
    expect(parseRowNotation('pfb', 1, undefined, restored.legend)[0]).toMatchObject({ kind: 'custom', abbreviation: 'PFB', quantity: 3, delta: -2 })
    expect(defaultLegendGroups(key => key, restored.legend).flatMap(group => group.entries)).not.toContainEqual(expect.objectContaining({ abbreviation: 'PFB' }))
    expect(() => withLiveLegend(withActiveLivePart(restored, { stitchOperations: [] }), [])).toThrow()
  })

  it('applies custom repeats, recalculates downstream counts and retains the legend in a replayed backup', () => {
    const project = withLiveLegend(createLiveProject({ name: 'Glove', castOnStitches: 20 }), [sd])
    const recorded = withActiveLivePart(project, {
      completedRows: 2,
      stitchOperations: parseRowNotation('[sd] × 2, k14', 1, undefined, project.legend).concat(parseRowNotation('k to last 0', 2)),
      mirror: { overrides: [{ row: 1, notation: 'k14, [SD] × 2' }] },
    })
    const restored = asLiveProject(JSON.parse(JSON.stringify(recorded)))
    const replay = restartLiveProject(restored, 'Again')
    expect(replay.legend).toEqual([sd])
    expect(replay.parts[0]?.completedRows).toBe(0)
    const changed = withLiveLegend(restored, [{ ...sd, delta: -1 }])
    expect(previewLegendTotals(restored, changed)).toEqual([
      { part: 'Glove', row: 1, mirror: false, before: 16, total: 18 },
      { part: 'Glove', row: 2, mirror: false, before: 16, total: 18 },
      { part: 'Glove', row: 1, mirror: true, before: 16, total: 18 },
      { part: 'Glove', row: 2, mirror: true, before: 16, total: 18 },
    ])
    expect(() => withLiveLegend(restored, [{ ...sd, consumes: 4 }])).toThrow()
    expect(() => withLiveLegend(restored, [])).toThrow()
  })

  it('validates legend files and keeps default abbreviations reserved', () => {
    const file = (entries: unknown) => ({ format: 'stitch-legend', version: 1, entries })
    expect(asLiveLegendFile(file([{ ...sd, abbreviation: ' sd ' }]))).toEqual([sd])
    expect(() => asLiveLegendFile(file([sd, { ...sd, abbreviation: 'sd' }]))).toThrow()
    expect(() => asLiveLegendFile(file([{ ...sd, abbreviation: 'K2tog' }]))).toThrow()
    expect(() => asLiveLegendFile(file([{ ...sd, abbreviation: 'p20' }]))).toThrow()
    expect(() => asLiveLegendFile(file([{ ...sd, delta: -4 }]))).toThrow()
  })
})
