import type { MaterialRequirement, PatternMaterialAssignment } from '../../../types/materials'
import { normalizeMaterialColor, normalizePatternMaterialAssignments } from './materialValidation'

export const METERS_PER_YARD = 0.9144

export function yardsToMeters(yards: number): number {
  return yards * METERS_PER_YARD
}

export function metersToYards(meters: number): number {
  return meters / METERS_PER_YARD
}

export type MaterialColorCounts = Readonly<Record<string, number>> | ReadonlyMap<string, number>

export interface CalculateMaterialRequirementsInput {
  renderedCells?: readonly (readonly string[])[]
  colorCounts?: MaterialColorCounts
  assignments: readonly PatternMaterialAssignment[]
}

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

function metersPerStitch(assignment: PatternMaterialAssignment): number | undefined {
  const calibration = assignment.calibration
  if (calibration.method === 'direct') return calibration.lengthPerStitchMeters
  const stitchCount = calibration.stitches * calibration.rows
  if (calibration.consumedLengthMeters !== undefined) return calibration.consumedLengthMeters / stitchCount
  if (calibration.consumedWeightGrams !== undefined && assignment.specification.unitLengthMeters !== undefined && assignment.specification.unitWeightGrams !== undefined) {
    return (calibration.consumedWeightGrams * assignment.specification.unitLengthMeters / assignment.specification.unitWeightGrams) / stitchCount
  }
  return undefined
}

export function calculateMaterialRequirements(input: CalculateMaterialRequirementsInput): MaterialRequirement[] {
  const counts = normalizedCounts(input)
  const assignments = normalizePatternMaterialAssignments(input.assignments)
  return assignments.map((assignment) => {
    const stitchCount = counts.get(assignment.color) ?? 0
    const lengthPerStitchMeters = metersPerStitch(assignment)
    if (lengthPerStitchMeters === undefined) {
      const missingWeightConversion = assignment.calibration.method === 'swatch'
        && assignment.calibration.consumedWeightGrams !== undefined
        && (assignment.specification.unitLengthMeters === undefined || assignment.specification.unitWeightGrams === undefined)
      return {
        color: assignment.color,
        stitchCount,
        assignment,
        complete: false,
        incompleteReason: missingWeightConversion ? 'missing-weight-conversion' : 'missing-calibration',
      }
    }
    const baseLengthMeters = stitchCount * lengthPerStitchMeters
    const wasteLengthMeters = baseLengthMeters * assignment.calibration.wastePercentage / 100
    const requiredLengthMeters = baseLengthMeters + wasteLengthMeters
    const unitLengthMeters = assignment.specification.unitLengthMeters
    const availableLengthMeters = assignment.fullUnits * (unitLengthMeters ?? 0) + assignment.partialLengthMeters
    const shortageLengthMeters = Math.max(0, requiredLengthMeters - availableLengthMeters)
    if (unitLengthMeters === undefined) {
      return {
        color: assignment.color,
        stitchCount,
        assignment,
        complete: false,
        incompleteReason: 'missing-unit-length',
        lengthPerStitchMeters,
        baseLengthMeters,
        wasteLengthMeters,
        requiredLengthMeters,
        availableLengthMeters,
        shortageLengthMeters,
      }
    }
    return {
      color: assignment.color,
      stitchCount,
      assignment,
      complete: true,
      lengthPerStitchMeters,
      baseLengthMeters,
      wasteLengthMeters,
      requiredLengthMeters,
      requiredUnits: Math.ceil(requiredLengthMeters / unitLengthMeters),
      availableLengthMeters,
      availableUnits: availableLengthMeters / unitLengthMeters,
      shortageLengthMeters,
      unitsToAcquire: Math.ceil(shortageLengthMeters / unitLengthMeters),
    }
  })
}
