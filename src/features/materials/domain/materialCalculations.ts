import type { MaterialRequirement, PatternMaterialAssignment } from '../../../types/materials'
import { normalizeMaterialColor, normalizePatternMaterialAssignments } from './materialValidation'

export const METERS_PER_YARD = 0.9144
export const GRAMS_PER_OUNCE = 28.349523125

export function yardsToMeters(yards: number): number {
  return yards * METERS_PER_YARD
}

export function metersToYards(meters: number): number {
  return meters / METERS_PER_YARD
}

export function ouncesToGrams(ounces: number): number {
  return ounces * GRAMS_PER_OUNCE
}

export function gramsToOunces(grams: number): number {
  return grams / GRAMS_PER_OUNCE
}

export type MaterialColorCounts = Readonly<Record<string, number>> | ReadonlyMap<string, number>

export interface CalculateMaterialRequirementsInput {
  renderedCells?: readonly (readonly string[])[]
  colorCounts?: MaterialColorCounts
  assignments: readonly PatternMaterialAssignment[]
}

function estimatedMetersPerStitch(widthCm: number, heightCm: number, stitches: number, rows: number) {
  const stitchWidthCm = widthCm / stitches
  const rowHeightCm = heightCm / rows
  // A loop is approximated as one stitch width plus two row heights.
  return (stitchWidthCm + 2 * rowHeightCm) / 100
}

const STITCH_PROFILE_FACTORS = {
  stockinette: 1,
  garter: 1.05,
  ribbing: 1.15,
  cables: 1.25,
  brioche: 1.3,
  'knit-lace': 0.85,
  'slip-stitch': 1.45,
  'single-crochet': 1.35,
  'half-double-crochet': 1.22,
  'double-crochet': 1.1,
  'treble-crochet': 1,
  'open-crochet': 0.85,
  other: 1,
} as const

function normalizedCounts(input: CalculateMaterialRequirementsInput): Map<string, number> {
  const counts = new Map<string, number>()
  const add = (colorValue: string, count: number) => {
    if (!Number.isInteger(count) || count < 0 || !Number.isSafeInteger(count) || count > 1_000_000_000) throw new Error('Invalid material color count')
    const color = normalizeMaterialColor(colorValue)
    const next = (counts.get(color) ?? 0) + count
    if (!Number.isSafeInteger(next)) throw new Error('Material color count exceeds the supported maximum')
    counts.set(color, next)
  }
  if (input.renderedCells !== undefined) {
    for (const row of input.renderedCells) {
      if (!Array.isArray(row)) throw new Error('Invalid rendered material cells')
      for (const color of row) add(color, 1)
    }
    return counts
  }
  if (input.colorCounts instanceof Map) input.colorCounts.forEach((count, color) => add(color, count))
  else if (input.colorCounts) Object.entries(input.colorCounts).forEach(([color, count]) => add(color, count))
  else throw new Error('Rendered cells or color counts are required')
  return counts
}

export function calculateMaterialRequirements(input: CalculateMaterialRequirementsInput): MaterialRequirement[] {
  const counts = normalizedCounts(input)
  const assignments = normalizePatternMaterialAssignments(input.assignments)
  return assignments.map((assignment) => {
    const stitchCount = counts.get(assignment.color) ?? 0
    const specification = assignment.specification
    const calibration = assignment.calibration
    const unitLengthMeters = specification.unitLengthMeters
    const stitchProfileFactor = STITCH_PROFILE_FACTORS[specification.stitchProfile]
    const factoryTension = specification.labelTensionStitches !== undefined
      && specification.labelTensionRows !== undefined
      && specification.labelTensionWidthCm !== undefined
      && specification.labelTensionHeightCm !== undefined
    if (!factoryTension) {
      return { color: assignment.color, stitchCount, assignment, complete: false, incompleteReason: 'missing-factory-tension' }
    }
    const wasteFactor = 1 + calibration.wastePercentage / 100
    const labelMetersPerStitch = estimatedMetersPerStitch(
      specification.labelTensionWidthCm!,
      specification.labelTensionHeightCm!,
      specification.labelTensionStitches!,
      specification.labelTensionRows!,
    )
    const labelRequiredLengthMeters = stitchCount * labelMetersPerStitch * stitchProfileFactor * wasteFactor
    const labelRequiredWeightGrams = unitLengthMeters === undefined || specification.unitWeightGrams === undefined
      ? undefined
      : labelRequiredLengthMeters / unitLengthMeters * specification.unitWeightGrams
    const labelRequiredUnits = unitLengthMeters === undefined ? undefined : Math.ceil(labelRequiredLengthMeters / unitLengthMeters)
    const userTension = calibration.stitches !== undefined
      && calibration.rows !== undefined
      && calibration.widthCm !== undefined
      && calibration.heightCm !== undefined
    const personalIncompleteReason = userTension ? undefined : 'missing-calibration'
    const personalMetersPerStitch = userTension
      ? estimatedMetersPerStitch(calibration.widthCm!, calibration.heightCm!, calibration.stitches!, calibration.rows!)
      : undefined
    const gaugeAdjustmentFactor = personalMetersPerStitch === undefined ? undefined : personalMetersPerStitch / labelMetersPerStitch
    const personalRequiredLengthMeters = personalMetersPerStitch === undefined ? undefined : stitchCount * personalMetersPerStitch * stitchProfileFactor * wasteFactor
    const personalRequiredWeightGrams = personalRequiredLengthMeters === undefined || unitLengthMeters === undefined || specification.unitWeightGrams === undefined
      ? undefined
      : personalRequiredLengthMeters / unitLengthMeters * specification.unitWeightGrams
    const personalRequiredUnits = personalRequiredLengthMeters === undefined || unitLengthMeters === undefined
      ? undefined
      : Math.ceil(personalRequiredLengthMeters / unitLengthMeters)
    const baseLengthMeters = (personalRequiredLengthMeters ?? labelRequiredLengthMeters) / wasteFactor
    const wasteLengthMeters = baseLengthMeters * calibration.wastePercentage / 100
    const requiredLengthMeters = personalRequiredLengthMeters ?? labelRequiredLengthMeters
    if (unitLengthMeters === undefined) {
      return {
        color: assignment.color,
        stitchCount,
        assignment,
        complete: false,
        incompleteReason: 'missing-unit-length',
        ...(personalIncompleteReason ? { personalIncompleteReason } : {}),
        gaugeAdjustmentFactor,
        labelRequiredLengthMeters,
        labelRequiredWeightGrams,
        personalRequiredLengthMeters,
        personalRequiredWeightGrams,
        baseLengthMeters,
        wasteLengthMeters,
        requiredLengthMeters,
      }
    }
    return {
      color: assignment.color,
      stitchCount,
      assignment,
      complete: true,
      ...(personalIncompleteReason ? { personalIncompleteReason } : {}),
      gaugeAdjustmentFactor,
      labelRequiredLengthMeters,
      labelRequiredWeightGrams,
      labelRequiredUnits,
      personalRequiredLengthMeters,
      personalRequiredWeightGrams,
      personalRequiredUnits,
      baseLengthMeters,
      wasteLengthMeters,
      requiredLengthMeters,
      requiredUnits: Math.ceil(requiredLengthMeters / unitLengthMeters),
    }
  })
}
