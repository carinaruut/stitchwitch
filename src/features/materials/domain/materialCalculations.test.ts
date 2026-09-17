import { describe, expect, it } from 'vitest'
import type { MaterialSpecification, PatternMaterialAssignment } from '../../../types/materials'
import { calculateMaterialRequirements, gramsToOunces, metersToYards, ouncesToGrams, yardsToMeters } from './materialCalculations'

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
    technique: 'knitting',
    stitchProfile: 'stockinette',
    recommendedToolType: 'needles',
    toolSizeSystem: 'metric',
    recommendedToolSizeMin: '4',
    recommendedToolSizeMax: '5',
    labelTensionStitches: 10,
    labelTensionRows: 10,
    labelTensionWidthCm: 10,
    labelTensionHeightCm: 10,
    labelTensionToolSize: '4',
    notes: '',
    ...overrides,
  }
}

function assignment(overrides: Partial<PatternMaterialAssignment> = {}): PatternMaterialAssignment {
  return {
    color: '#AABBCC',
    specification: specification(),
    calibration: { method: 'gauge-comparison', stitches: 10, rows: 10, widthCm: 10, heightCm: 10, plannedToolSize: '4.5', wastePercentage: 10 },
    ...overrides,
  }
}

describe('material calculations', () => {
  it('converts yards and meters using exactly 0.9144 meters per yard', () => {
    expect(yardsToMeters(1)).toBe(0.9144)
    expect(metersToYards(0.9144)).toBe(1)
    expect(yardsToMeters(metersToYards(123.456))).toBeCloseTo(123.456, 12)
  })

  it('converts ounces and grams without losing stored precision', () => {
    expect(ouncesToGrams(1)).toBe(28.349523125)
    expect(gramsToOunces(28.349523125)).toBe(1)
    expect(ouncesToGrams(gramsToOunces(123.456))).toBeCloseTo(123.456, 12)
  })

  it('uses the factory-tension pattern reference amount and includes only assigned colors', () => {
    const [requirement] = calculateMaterialRequirements({
      renderedCells: [['#abc', '#ffffff'], ['#AABBCC', '#aabbcc']],
      assignments: [assignment()],
    })

    expect(requirement.stitchCount).toBe(3)
    expect(requirement.baseLengthMeters).toBeCloseTo(0.09, 12)
    expect(requirement.wasteLengthMeters).toBeCloseTo(0.009, 12)
    expect(requirement.requiredLengthMeters).toBeCloseTo(0.099, 12)
    expect(requirement.labelRequiredLengthMeters).toBeCloseTo(0.099, 12)
    expect(requirement.personalRequiredLengthMeters).toBeCloseTo(0.099, 12)
    expect(requirement.requiredUnits).toBe(1)
  })

  it('accepts repeated color counts with a factory-tension reference amount', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 600, '#ffffff': 500 },
      assignments: [assignment({
        calibration: { method: 'gauge-comparison', stitches: 10, rows: 10, widthCm: 10, heightCm: 10, plannedToolSize: '4.5', wastePercentage: 10 },
      })],
    })

    expect(requirement.requiredLengthMeters).toBeCloseTo(19.8, 12)
    expect(requirement.requiredUnits).toBe(1)
  })

  it('applies a crochet stitch profile separately from knitting', () => {
    const [knitting] = calculateMaterialRequirements({ colorCounts: { '#aabbcc': 100 }, assignments: [assignment()] })
    const [crochet] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 100 },
      assignments: [assignment({ specification: specification({ technique: 'crochet', stitchProfile: 'single-crochet' }) })],
    })

    expect(crochet.requiredLengthMeters).toBeCloseTo(knitting.requiredLengthMeters! * 1.35, 12)
  })

  it('calculates a separate estimate from the personal tension', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: new Map([['#aabbcc', 200]]),
      assignments: [assignment({
        calibration: { method: 'gauge-comparison', stitches: 5, rows: 5, widthCm: 10, heightCm: 10, plannedToolSize: '4', wastePercentage: 0 },
      })],
    })

    expect(requirement.complete).toBe(true)
    expect(requirement.requiredLengthMeters).toBe(12)
    expect(requirement.gaugeAdjustmentFactor).toBe(2)
    expect(requirement.personalRequiredWeightGrams).toBe(6)
    expect(requirement.assignment.calibration).toMatchObject({ widthCm: 10, heightCm: 10, plannedToolSize: '4' })
  })

  it('keeps a length estimate when package weight is unavailable', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 100 },
      assignments: [assignment({
        specification: specification({ unitWeightGrams: undefined }),
        calibration: { method: 'gauge-comparison', stitches: 10, rows: 10, widthCm: 10, heightCm: 10, plannedToolSize: '', wastePercentage: 5 },
      })],
    })

    expect(requirement.complete).toBe(true)
    expect(requirement.requiredLengthMeters).toBeCloseTo(3.15, 12)
    expect(requirement.labelRequiredWeightGrams).toBeUndefined()
  })

  it('keeps the label estimate available without measuring a personal swatch', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 100 },
      assignments: [assignment({ calibration: { method: 'gauge-comparison', plannedToolSize: '', wastePercentage: 10 } })],
    })

    expect(requirement).toMatchObject({ complete: true, personalIncompleteReason: 'missing-calibration' })
    expect(requirement.labelRequiredLengthMeters).toBeCloseTo(3.3, 12)
    expect(requirement.requiredLengthMeters).toBeCloseTo(3.3, 12)
    expect(requirement.personalRequiredLengthMeters).toBeUndefined()
  })

  it('calculates required balls or skeins from package length', () => {
    const [requirement] = calculateMaterialRequirements({
      colorCounts: { '#aabbcc': 4_000 },
      assignments: [assignment({
        calibration: { method: 'gauge-comparison', plannedToolSize: '', wastePercentage: 10 },
      })],
    })

    expect(requirement).toMatchObject({ complete: true, labelRequiredUnits: 2, personalIncompleteReason: 'missing-calibration' })
    expect(requirement.labelRequiredLengthMeters).toBeCloseTo(132, 12)
  })
})
