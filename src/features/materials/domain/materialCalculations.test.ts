import { describe, expect, it } from 'vitest'
import type { MaterialSpecification, PatternMaterialAssignment } from '../../../types/materials'
import { calculateMaterialRequirements, metersToYards, yardsToMeters } from './materialCalculations'

function specification(overrides: Partial<MaterialSpecification> = {}): MaterialSpecification {
  return {
    kind: 'yarn',
    brand: 'Acme',
    productLine: 'Everyday',
    productName: 'Wool',
    colorName: 'Red',
    colorCode: 'R1',
    dyeLot: '',
    fiberComposition: '100% wool',
    unitLengthMeters: 100,
    unitWeightGrams: 50,
    recommendedToolType: 'needles',
    notes: '',
    ...overrides,
  }
}

function assignment(overrides: Partial<PatternMaterialAssignment> = {}): PatternMaterialAssignment {
  return {
    color: '#AABBCC',
    specification: specification(),
    calibration: { method: 'direct', lengthPerStitchMeters: 0.25, wastePercentage: 10 },
    fullUnits: 0,
    partialLengthMeters: 0,
    ...overrides,
  }
}

describe('material calculations', () => {
  it('converts yards and meters using exactly 0.9144 meters per yard', () => {
    expect(yardsToMeters(1)).toBe(0.9144)
    expect(metersToYards(0.9144)).toBe(1)
    expect(yardsToMeters(metersToYards(123.456))).toBeCloseTo(123.456, 12)
  })

  it('uses already-rendered cells, preserves full precision, and includes only assigned colors', () => {
    const [requirement] = calculateMaterialRequirements({
      renderedCells: [['#abc', '#ffffff'], ['#AABBCC', '#aabbcc']],
      assignments: [assignment()],
    })

    expect(requirement.stitchCount).toBe(3)
    expect(requirement.baseLengthMeters).toBe(0.75)
    expect(requirement.wasteLengthMeters).toBe(0.075)
    expect(requirement.requiredLengthMeters).toBe(0.825)
    expect(requirement.requiredUnits).toBe(1)
    expect(requirement.unitsToAcquire).toBe(1)
  })

  it('accepts repeated color counts and accounts for the color material quantity', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 600, '#ffffff': 500 },
      assignments: [assignment({ fullUnits: 1, partialLengthMeters: 20 })],
    })

    expect(requirement.requiredLengthMeters).toBe(165)
    expect(requirement.availableLengthMeters).toBe(120)
    expect(requirement.shortageLengthMeters).toBe(45)
    expect(requirement.unitsToAcquire).toBe(1)
  })

  it('derives swatch length from consumed weight and unit meters per gram', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: new Map([['#aabbcc', 200]]),
      assignments: [assignment({
        calibration: { method: 'swatch', stitches: 10, rows: 10, consumedWeightGrams: 5, wastePercentage: 0 },
      })],
    })

    expect(requirement.complete).toBe(true)
    expect(requirement.lengthPerStitchMeters).toBe(0.1)
    expect(requirement.requiredLengthMeters).toBe(20)
  })

  it('reports incomplete calibration rather than estimating', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 100 },
      assignments: [assignment({
        specification: specification({ unitWeightGrams: undefined }),
        calibration: { method: 'swatch', stitches: 10, rows: 10, consumedWeightGrams: 5, wastePercentage: 5 },
      })],
    })

    expect(requirement).toMatchObject({ complete: false, incompleteReason: 'missing-weight-conversion' })
    expect(requirement.requiredLengthMeters).toBeUndefined()
  })

  it('does not guess a direct length per stitch', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 100 },
      assignments: [assignment({ calibration: { method: 'direct', wastePercentage: 10 } })],
    })

    expect(requirement).toMatchObject({ complete: false, incompleteReason: 'missing-calibration' })
    expect(requirement.requiredLengthMeters).toBeUndefined()
  })
})
