import { describe, expect, it } from 'vitest'
import { translate } from '../../../i18n'
import { asLiveProject } from './liveProject'
import { parseRowNotation } from './rowNotation'
import { buildLiveWrittenInstructions, formatLiveWrittenText } from './writtenInstructions'

describe('live written instructions', () => {
  it('only lists abbreviations used in exported instructions, including mirror corrections', () => {
    const project = asLiveProject({
      format: 'stitch-live', version: 4, name: 'Gloves', activePartId: 'hand',
      legend: [
        { abbreviation: 'KT', description: 'Knit twisted.', consumes: 1, delta: 0 },
        { abbreviation: 'SD', description: 'Slip decrease.', consumes: 2, delta: -1 },
      ],
      parts: [{
        id: 'hand', title: 'Hand', note: '', castOnStitches: 6, completedRows: 1,
        stitchOperations: parseRowNotation('k to last 0', 1), mirror: { overrides: [{ row: 1, notation: 'SD, k4' }] },
      }],
    })
    const document = buildLiveWrittenInstructions(project, translate)
    expect(document.parts[0]?.rows[1]?.lines).toEqual(['k6'])
    expect(document.legend?.entries.map(entry => entry.abbreviation)).toEqual(['k', 'SD'])
  })

  it('exports each part from cast-on, with exact shaping and row and part notes', () => {
    const project = asLiveProject({
      format: 'stitch-live', version: 2, name: 'Cardigan', activePartId: 'sleeve', parts: [
        { id: 'body', title: 'Body', note: 'Work flat.\nUse a marker.', castOnStitches: 20, completedRows: 1, stitchOperations: [
          { row: 2, kind: 'note', quantity: 1, note: 'Check fit.\nMeasure again.' },
          ...parseRowNotation('k7, SSK, k6, K2tog, k7', 2),
          ...parseRowNotation('[k4, M1L] × 4, k4', 1),
        ] },
        { id: 'sleeve', title: 'Sleeve', note: '', castOnStitches: 8, completedRows: 0, stitchOperations: [] },
      ],
    })

    expect(formatLiveWrittenText(buildLiveWrittenInstructions(project, translate))).toBe([
      'Cardigan — Written instructions', '', 'Stitch legend',
      'k — Knit the specified number of stitches.',
      'M1L — Make one left. Lift the strand between stitches from front to back and knit through its back loop.',
      'SSK — Slip two stitches knitwise, one at a time, then knit them together through the back loops.',
      'K2tog — Knit two stitches together to decrease by one.',
      '', 'Part: Body', 'Work flat.', 'Use a marker.', '',
      'Row 0:', '  Cast on 20 stitches', '',
      'Row 1:', '  k4, M1L, k4, M1L, k4, M1L, k4, M1L, k4 (24)', '',
      'Row 2:', '  k7, SSK, k6, K2tog, k7 (22)', '  Note: Check fit.', '  Measure again.',
      '', 'Part: Sleeve', 'Row 0:', '  Cast on 8 stitches', '',
    ].join('\n'))
  })

  it('collapses consecutive plain rows but preserves notes, events, gaps, and part boundaries', () => {
    const plain = (row: number) => parseRowNotation('k to last 0', row)
    const project = asLiveProject({
      format: 'stitch-live', version: 2, name: 'Scarf', activePartId: 'first', parts: [
        { id: 'first', title: 'First', note: '', castOnStitches: 6, completedRows: 12, stitchOperations: [
          ...plain(1), ...plain(2), ...plain(3), { row: 3, kind: 'note', quantity: 1, note: 'Mark this row.' },
          ...plain(4), ...plain(6), ...plain(7),
          { row: 8, kind: 'hold', quantity: 1 }, { row: 8, kind: 'resume', quantity: 1 }, ...plain(8),
          ...plain(9), ...plain(10),
        ] },
        { id: 'second', title: 'Second', note: '', castOnStitches: 6, completedRows: 1, stitchOperations: plain(1) },
      ],
    })
    const [first, second] = buildLiveWrittenInstructions(project, translate).parts
    expect(first?.rows.map(row => row.label)).toEqual(['Row 0', 'Rows 1–2', 'Row 3', 'Row 4', 'Row 5', 'Rows 6–7', 'Row 8', 'Rows 9–10', 'Rows 11–12'])
    expect(first?.rows[1]?.lines).toEqual(['k6'])
    expect(first?.rows.find(row => row.label === 'Row 3')?.lines).toContain('Note: Mark this row.')
    expect(first?.rows.find(row => row.label === 'Row 5')?.lines).toEqual(['No stitch instructions recorded.'])
    expect(first?.rows.find(row => row.label === 'Row 8')?.lines).toEqual([
      'Put 1 on hold — placement not recorded',
      'Return 1 held stitches — placement not recorded', 'k6 (6 active, 0 held)',
    ])
    expect(second?.rows.map(row => row.label)).toEqual(['Row 0', 'Row 1'])
  })

  it('compacts separate mirrored repeat blocks without reordering stitches', () => {
    const original = '[K2tog, k1] × 12'
    const correction = 'k1, K2tog, k1, K2tog, k1, K2tog, k1, K2tog, k1, K2tog, k1, K2tog, K2tog, k1, K2tog, k1, K2tog, k1, K2tog, k1, K2tog, k1, K2tog, k1'
    const project = asLiveProject({
      format: 'stitch-live', version: 3, name: 'Gloves', activePartId: 'hand', parts: [{
        id: 'hand', title: 'Hand', note: '', castOnStitches: 36, completedRows: 16,
        stitchOperations: parseRowNotation(original, 17), mirror: { overrides: [{ row: 17, notation: correction }] },
      }],
    })
    const [part, mirror] = buildLiveWrittenInstructions(project, translate).parts
    expect(part?.rows.at(-1)?.lines).toEqual([`${original} (24)`])
    const mirrored = mirror?.rows.at(-1)?.lines[0]
    const compact = '[k1, K2tog] × 6, [K2tog, k1] × 6'
    expect(mirrored).toBe(`${compact} (24)`)
    expect(parseRowNotation(compact, 17)).toEqual(parseRowNotation(correction, 17))
  })

  it('preserves known placements and identifies missing details without inventing stitches', () => {
    const project = asLiveProject({
      format: 'stitch-live', version: 1, name: 'Legacy', castOnStitches: 20, completedRows: 1, stitchOperations: [
        { row: 1, kind: 'increase', quantity: 3 },
        { row: 1, kind: 'increase', quantity: 1, technique: 'YO', position: { from: 'start', count: 5 } },
        { row: 1, kind: 'custom', quantity: 2, delta: -1, position: { from: 'end', count: 4 }, note: 'Use the sleeve technique.' },
      ],
    })
    expect(buildLiveWrittenInstructions(project, translate).parts[0]?.rows[1]?.lines).toEqual([
      'Increase by 3 (technique not recorded) — placement not recorded',
      'YO — after stitch 5 from the start', 'Custom: use 2 stitches, change by -1 (technique not recorded) — before the last 4 stitches (23)',
      'Note: Use the sleeve technique.',
    ])
  })
})
