import type {
  MaterialCalibration,
  MaterialKind,
  MaterialSpecification,
  MaterialStitchProfile,
  MaterialTechnique,
  MaterialToolSizeSystem,
  PatternMaterialAssignment,
} from '../../../types/materials'

export const MAX_ASSIGNMENTS = 1_000
const MAX_TEXT = 1_000
const MAX_NOTES = 10_000
const MAX_NUMBER = 1_000_000_000
const MATERIAL_KINDS = new Set<MaterialKind>(['yarn', 'thread', 'floss', 'other'])
const TOOL_SIZE_SYSTEMS = new Set<MaterialToolSizeSystem>(['metric', 'us'])
const TECHNIQUES = new Set<MaterialTechnique>(['knitting', 'crochet', 'other'])
const STITCH_PROFILES = new Set<MaterialStitchProfile>([
  'stockinette', 'garter', 'ribbing', 'cables', 'brioche', 'knit-lace',
  'slip-stitch', 'single-crochet', 'half-double-crochet', 'double-crochet', 'treble-crochet', 'open-crochet', 'other',
])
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
  const toolSizeSystem = source.toolSizeSystem ?? 'metric'
  if (!TOOL_SIZE_SYSTEMS.has(toolSizeSystem as MaterialToolSizeSystem)) invalid('toolSizeSystem is unsupported')
  const technique = source.technique ?? (source.recommendedToolType === 'crochet-hook' ? 'crochet' : 'knitting')
  if (!TECHNIQUES.has(technique as MaterialTechnique)) invalid('technique is unsupported')
  const stitchProfile = source.stitchProfile ?? (technique === 'crochet' ? 'single-crochet' : technique === 'knitting' ? 'stockinette' : 'other')
  if (!STITCH_PROFILES.has(stitchProfile as MaterialStitchProfile)) invalid('stitchProfile is unsupported')
  const legacyToolSize = source.recommendedToolSizeMm === undefined ? '' : String(source.recommendedToolSizeMm)
  const specification = {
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
    labelTensionStitches: optionalNumber(source.labelTensionStitches ?? source.labelGaugeStitches, 'labelTensionStitches', { positive: true }),
    labelTensionRows: optionalNumber(source.labelTensionRows ?? source.labelGaugeRows, 'labelTensionRows', { positive: true }),
    labelTensionWidthCm: optionalNumber(source.labelTensionWidthCm ?? source.labelGaugeWidthCm, 'labelTensionWidthCm', { positive: true }),
    labelTensionHeightCm: optionalNumber(source.labelTensionHeightCm ?? source.labelGaugeHeightCm, 'labelTensionHeightCm', { positive: true }),
  }
  return Object.fromEntries(Object.entries({
    ...specification,
    technique,
    stitchProfile,
    toolSizeSystem,
    recommendedToolSizeMin: text(source.recommendedToolSizeMin ?? legacyToolSize, 'recommendedToolSizeMin'),
    recommendedToolSizeMax: text(source.recommendedToolSizeMax ?? legacyToolSize, 'recommendedToolSizeMax'),
    labelTensionToolSize: text(source.labelTensionToolSize ?? '', 'labelTensionToolSize'),
    ...optional,
  }).filter(([, entry]) => entry !== undefined)) as unknown as MaterialSpecification
}

function calibration(value: unknown): MaterialCalibration {
  const source = record(value, 'calibration')
  const normalized: MaterialCalibration = {
    method: 'gauge-comparison',
    plannedToolSize: text(source.plannedToolSize ?? (source.measuredToolSizeMm === undefined ? '' : String(source.measuredToolSizeMm)), 'plannedToolSize'),
    wastePercentage: number(source.wastePercentage, 'wastePercentage'),
  }
  const optional = {
    stitches: optionalNumber(source.stitches ?? source.measuredGaugeStitches, 'stitches', { positive: true, integer: true }),
    rows: optionalNumber(source.rows ?? source.measuredGaugeRows, 'rows', { positive: true, integer: true }),
    widthCm: optionalNumber(source.widthCm ?? source.measuredGaugeWidthCm, 'widthCm', { positive: true }),
    heightCm: optionalNumber(source.heightCm ?? source.measuredGaugeHeightCm, 'heightCm', { positive: true }),
  }
  return Object.fromEntries(Object.entries({ ...normalized, ...optional }).filter(([, entry]) => entry !== undefined)) as unknown as MaterialCalibration
}

export function normalizePatternMaterialAssignments(value: unknown): PatternMaterialAssignment[] {
  if (!Array.isArray(value) || value.length > MAX_ASSIGNMENTS) invalid(`assignments must contain at most ${MAX_ASSIGNMENTS} entries`)
  const colors = new Set<string>()
  return value.map((entry, index) => {
    const source = record(entry, `assignment ${index}`)
    const color = normalizeMaterialColor(source.color)
    if (colors.has(color)) invalid(`assignment color ${color} is duplicated`)
    colors.add(color)
    const specification = asMaterialSpecification(source.specification)
    return {
      color,
      specification,
      calibration: calibration(source.calibration),
    }
  })
}

export const asPatternMaterialAssignments = normalizePatternMaterialAssignments

export function portablePatternMaterialAssignments(value: unknown): PatternMaterialAssignment[] {
  return normalizePatternMaterialAssignments(value)
}
