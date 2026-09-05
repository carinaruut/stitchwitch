import type {
  MaterialCalibration,
  MaterialKind,
  MaterialSpecification,
  PatternMaterialAssignment,
} from '../../../types/materials'

export const MAX_ASSIGNMENTS = 1_000
const MAX_TEXT = 1_000
const MAX_NOTES = 10_000
const MAX_NUMBER = 1_000_000_000
const MATERIAL_KINDS = new Set<MaterialKind>(['yarn', 'thread', 'floss', 'other'])
const HEX_COLOR = /^#[0-9a-f]{6}$/

function invalid(message: string): never {
  throw new Error(`Invalid materials data: ${message}`)
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${field} must be an object`)
  return value as Record<string, unknown>
}

function text(value: unknown, field: string, maximum = MAX_TEXT): string {
  if (typeof value !== 'string' || value.length > maximum) invalid(`${field} must be a string of at most ${maximum} characters`)
  return value
}

function optionalText(value: unknown, field: string): string | undefined {
  return value === undefined ? undefined : text(value, field)
}

function number(value: unknown, field: string, options: { positive?: boolean; integer?: boolean } = {}): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_NUMBER) invalid(`${field} must be a bounded nonnegative number`)
  if (options.positive && value === 0) invalid(`${field} must be greater than zero`)
  if (options.integer && !Number.isInteger(value)) invalid(`${field} must be an integer`)
  return value
}

function optionalNumber(value: unknown, field: string, options: { positive?: boolean; integer?: boolean } = {}): number | undefined {
  return value === undefined ? undefined : number(value, field, options)
}

export function normalizeMaterialColor(value: unknown): string {
  if (typeof value !== 'string') invalid('color must be a hex color')
  const color = value.trim().toLowerCase()
  if (/^#[0-9a-f]{3}$/.test(color)) return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`
  if (!HEX_COLOR.test(color)) invalid('color must be a hex color')
  return color
}

export function asMaterialSpecification(value: unknown): MaterialSpecification {
  const source = record(value, 'specification')
  if (!MATERIAL_KINDS.has(source.kind as MaterialKind)) invalid('kind is unsupported')
  const specification: MaterialSpecification = {
    kind: source.kind as MaterialKind,
    brand: text(source.brand, 'brand'),
    productLine: text(source.productLine, 'productLine'),
    productName: text(source.productName, 'productName'),
    colorName: text(source.colorName, 'colorName'),
    colorCode: text(source.colorCode, 'colorCode'),
    dyeLot: text(source.dyeLot, 'dyeLot'),
    fiberComposition: text(source.fiberComposition, 'fiberComposition'),
    recommendedToolType: text(source.recommendedToolType, 'recommendedToolType'),
    notes: text(source.notes, 'notes', MAX_NOTES),
  }
  const optional = {
    unitLengthMeters: optionalNumber(source.unitLengthMeters, 'unitLengthMeters', { positive: true }),
    unitWeightGrams: optionalNumber(source.unitWeightGrams, 'unitWeightGrams', { positive: true }),
    recommendedToolSizeMm: optionalNumber(source.recommendedToolSizeMm, 'recommendedToolSizeMm', { positive: true }),
    labelGaugeStitches: optionalNumber(source.labelGaugeStitches, 'labelGaugeStitches', { positive: true }),
    labelGaugeRows: optionalNumber(source.labelGaugeRows, 'labelGaugeRows', { positive: true }),
    labelGaugeWidthCm: optionalNumber(source.labelGaugeWidthCm, 'labelGaugeWidthCm', { positive: true }),
    labelGaugeHeightCm: optionalNumber(source.labelGaugeHeightCm, 'labelGaugeHeightCm', { positive: true }),
  }
  return Object.fromEntries(Object.entries({ ...specification, ...optional }).filter(([, entry]) => entry !== undefined)) as unknown as MaterialSpecification
}

function calibration(value: unknown): MaterialCalibration {
  const source = record(value, 'calibration')
  const shared = {
    measuredGaugeStitches: optionalNumber(source.measuredGaugeStitches, 'measuredGaugeStitches', { positive: true }),
    measuredGaugeRows: optionalNumber(source.measuredGaugeRows, 'measuredGaugeRows', { positive: true }),
    measuredGaugeWidthCm: optionalNumber(source.measuredGaugeWidthCm, 'measuredGaugeWidthCm', { positive: true }),
    measuredGaugeHeightCm: optionalNumber(source.measuredGaugeHeightCm, 'measuredGaugeHeightCm', { positive: true }),
    measuredToolType: optionalText(source.measuredToolType, 'measuredToolType'),
    measuredToolSizeMm: optionalNumber(source.measuredToolSizeMm, 'measuredToolSizeMm', { positive: true }),
    strandCount: optionalNumber(source.strandCount, 'strandCount', { positive: true, integer: true }),
    wastePercentage: number(source.wastePercentage, 'wastePercentage'),
  }
  const cleanShared = Object.fromEntries(Object.entries(shared).filter(([, entry]) => entry !== undefined))
  if (source.method === 'direct') {
    const lengthPerStitchMeters = optionalNumber(source.lengthPerStitchMeters, 'lengthPerStitchMeters', { positive: true })
    return { ...cleanShared, method: 'direct', ...(lengthPerStitchMeters === undefined ? {} : { lengthPerStitchMeters }) } as MaterialCalibration
  }
  if (source.method === 'swatch') {
    const consumedLengthMeters = optionalNumber(source.consumedLengthMeters, 'consumedLengthMeters', { positive: true })
    const consumedWeightGrams = optionalNumber(source.consumedWeightGrams, 'consumedWeightGrams', { positive: true })
    const stitches = number(source.stitches, 'stitches', { positive: true, integer: true })
    const rows = number(source.rows, 'rows', { positive: true, integer: true })
    if (!Number.isSafeInteger(stitches * rows)) invalid('swatch stitch count exceeds the supported maximum')
    return {
      ...cleanShared,
      method: 'swatch',
      stitches,
      rows,
      ...(consumedLengthMeters === undefined ? {} : { consumedLengthMeters }),
      ...(consumedWeightGrams === undefined ? {} : { consumedWeightGrams }),
    } as MaterialCalibration
  }
  return invalid('calibration method is unsupported')
}

export function normalizePatternMaterialAssignments(value: unknown): PatternMaterialAssignment[] {
  if (!Array.isArray(value) || value.length > MAX_ASSIGNMENTS) invalid(`assignments must contain at most ${MAX_ASSIGNMENTS} entries`)
  const colors = new Set<string>()
  return value.map((entry, index) => {
    const source = record(entry, `assignment ${index}`)
    const color = normalizeMaterialColor(source.color)
    if (colors.has(color)) invalid(`assignment color ${color} is duplicated`)
    colors.add(color)
    let fullUnits = number(source.fullUnits ?? 0, 'fullUnits', { integer: true })
    let partialLengthMeters = number(source.partialLengthMeters ?? 0, 'partialLengthMeters')
    const specification = asMaterialSpecification(source.specification)
    if (specification.unitLengthMeters) {
      fullUnits += Math.floor(partialLengthMeters / specification.unitLengthMeters)
      partialLengthMeters %= specification.unitLengthMeters
    }
    return {
      color,
      specification,
      calibration: calibration(source.calibration),
      fullUnits,
      partialLengthMeters,
    }
  })
}

export const asPatternMaterialAssignments = normalizePatternMaterialAssignments

export function portablePatternMaterialAssignments(value: unknown): PatternMaterialAssignment[] {
  return normalizePatternMaterialAssignments(value)
}
