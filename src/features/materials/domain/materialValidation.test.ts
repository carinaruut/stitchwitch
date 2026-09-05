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
      notes: '',
    },
    calibration: { method: 'direct', lengthPerStitchMeters: 0.1, wastePercentage: 0 },
    fullUnits: 1,
    partialLengthMeters: 17,
  }
}

describe('materials validation', () => {
  it('clones assignments and normalizes partial units', () => {
    const source = assignment()
    const [result] = normalizePatternMaterialAssignments([source])
    expect(result).not.toBe(source)
    expect(result).toMatchObject({ color: '#aabbcc', fullUnits: 3, partialLengthMeters: 1 })
  })

  it('rejects normalized duplicate colors and unbounded quantities', () => {
    expect(() => normalizePatternMaterialAssignments([assignment('#abc'), assignment('#AABBCC')])).toThrow(/duplicated/)
    expect(() => normalizePatternMaterialAssignments([{ ...assignment(), fullUnits: -1 }])).toThrow(/nonnegative/)
  })
})
