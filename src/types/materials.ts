export type MaterialKind = 'yarn' | 'thread' | 'floss' | 'other'
export type MaterialLengthUnit = 'meters' | 'yards'
export type MaterialWeightUnit = 'grams' | 'ounces'
export type MaterialToolSizeSystem = 'metric' | 'us'

export interface MaterialSpecification {
  kind: MaterialKind
  brand: string
  productLine: string
  productName: string
  colorName: string
  colorCode: string
  dyeLot: string
  fiberComposition: string
  unitLengthMeters?: number
  unitWeightGrams?: number
  recommendedToolType: string
  toolSizeSystem: MaterialToolSizeSystem
  recommendedToolSizeMin: string
  recommendedToolSizeMax: string
  labelTensionStitches?: number
  labelTensionRows?: number
  labelTensionWidthCm?: number
  labelTensionHeightCm?: number
  labelTensionToolSize: string
  notes: string
}

export interface MaterialCalibration {
  method: 'gauge-comparison'
  plannedToolSize: string
  stitches?: number
  rows?: number
  widthCm?: number
  heightCm?: number
  wastePercentage: number
}

export interface PatternMaterialAssignment {
  color: string
  specification: MaterialSpecification
  calibration: MaterialCalibration
}

export interface MaterialRequirement {
  color: string
  stitchCount: number
  assignment: PatternMaterialAssignment
  complete: boolean
  incompleteReason?: 'missing-factory-tension' | 'missing-calibration' | 'missing-unit-length'
  personalIncompleteReason?: 'missing-calibration'
  gaugeAdjustmentFactor?: number
  labelRequiredLengthMeters?: number
  labelRequiredWeightGrams?: number
  labelRequiredUnits?: number
  personalRequiredLengthMeters?: number
  personalRequiredWeightGrams?: number
  personalRequiredUnits?: number
  baseLengthMeters?: number
  wasteLengthMeters?: number
  requiredLengthMeters?: number
  requiredUnits?: number
}
