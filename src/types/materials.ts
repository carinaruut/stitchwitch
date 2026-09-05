export type MaterialKind = 'yarn' | 'thread' | 'floss' | 'other'
export type MaterialLengthUnit = 'meters' | 'yards'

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
  recommendedToolSizeMm?: number
  labelGaugeStitches?: number
  labelGaugeRows?: number
  labelGaugeWidthCm?: number
  labelGaugeHeightCm?: number
  notes: string
}

export interface MaterialCalibrationMeasurements {
  measuredGaugeStitches?: number
  measuredGaugeRows?: number
  measuredGaugeWidthCm?: number
  measuredGaugeHeightCm?: number
  measuredToolType?: string
  measuredToolSizeMm?: number
  strandCount?: number
  wastePercentage: number
}

export interface DirectMaterialCalibration extends MaterialCalibrationMeasurements {
  method: 'direct'
  lengthPerStitchMeters?: number
}

export interface SwatchMaterialCalibration extends MaterialCalibrationMeasurements {
  method: 'swatch'
  stitches: number
  rows: number
  consumedLengthMeters?: number
  consumedWeightGrams?: number
}

export type MaterialCalibration = DirectMaterialCalibration | SwatchMaterialCalibration

export interface PatternMaterialAssignment {
  color: string
  specification: MaterialSpecification
  calibration: MaterialCalibration
  fullUnits: number
  partialLengthMeters: number
}

export interface MaterialRequirement {
  color: string
  stitchCount: number
  assignment: PatternMaterialAssignment
  complete: boolean
  incompleteReason?: 'missing-calibration' | 'missing-weight-conversion' | 'missing-unit-length'
  lengthPerStitchMeters?: number
  baseLengthMeters?: number
  wasteLengthMeters?: number
  requiredLengthMeters?: number
  requiredUnits?: number
  availableLengthMeters?: number
  availableUnits?: number
  shortageLengthMeters?: number
  unitsToAcquire?: number
}
