import { describe, expect, it } from 'vitest'
import { normalizePatternMaterialAssignments } from './materialValidation'

function assignment(color = '#ABC') {
  return {
    color,
    specification: {
      kind: 'floss',
      brand: 'DMC',
      productLine: '',
      productName: 'Six strand',
      colorName: 'Red',
      colorCode: '321',
      dyeLot: '',
      fiberComposition: 'cotton',
      unitLengthMeters: 8,
      recommendedToolType: 'needle',
      toolSizeSystem: 'metric',
      recommendedToolSizeMin: '2',
      recommendedToolSizeMax: '3',
      labelTensionToolSize: '2.5',
      notes: '',
    },
    calibration: { method: 'gauge-comparison', stitches: 10, rows: 10, widthCm: 10, heightCm: 10, plannedToolSize: '2.5', wastePercentage: 0 },
  }
}

describe('materials validation', () => {
  it('clones assignments and normalizes color keys', () => {
    const source = assignment()
    const [result] = normalizePatternMaterialAssignments([source])
    expect(result).not.toBe(source)
    expect(result).toMatchObject({ color: '#aabbcc', specification: { technique: 'knitting', stitchProfile: 'stockinette' } })
  })

  it('rejects normalized duplicate colors', () => {
    expect(() => normalizePatternMaterialAssignments([assignment('#abc'), assignment('#AABBCC')])).toThrow(/duplicated/)
  })
})
