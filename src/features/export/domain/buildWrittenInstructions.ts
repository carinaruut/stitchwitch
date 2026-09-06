import type { PaletteEntry, PatternProject } from '../../../types/pattern'
import type { TrackerDirection, TrackerStartRow } from '../../../types/tracker'
import { colorSymbolMap, describeColor, hexToRgb } from '../../../utils/colors'
import type { RenderedGrid } from '../../../utils/grid'
import { orderedColorCounts, paletteDetails, paletteMap } from '../../../utils/palette'
import { calculateMaterialRequirements } from '../../materials/domain/materialCalculations'

export interface WrittenInstructionOrder {
  startRow: TrackerStartRow
  firstRowDirection: TrackerDirection
  alternateRows: boolean
}

export interface WrittenInstructionLegendEntry {
  color: string
  count: number
  symbol: string
  customName: string
  details: string
  description: ReturnType<typeof describeColor>
  material?: {
    name: string
    dyeLot: string
    wastePercentage: number
    requiredLengthMeters?: number
    requiredUnits?: number
    incompleteReason?: string
  }
}

export interface WrittenInstructionRun {
  color: string
  count: number
}

export interface WrittenInstructionRow {
  number: number
  direction: TrackerDirection
  runs: WrittenInstructionRun[]
}

export interface WrittenInstructionDocument {
  projectName: string
  columns: number
  rows: number
  totalStitches: number
  order: WrittenInstructionOrder
  horizontalRepeats: number
  verticalRepeats: number
  usesRepeatBoxes: boolean
  repeatBoxCount: number
  legend: WrittenInstructionLegendEntry[]
  instructionRows: WrittenInstructionRow[]
}

export const defaultWrittenInstructionOrder: WrittenInstructionOrder = {
  startRow: 'top',
  firstRowDirection: 'left-to-right',
  alternateRows: false,
}

export type InstructionTranslate = (key: string, values?: Record<string, unknown>) => string
type ColorNameEntry = Pick<WrittenInstructionLegendEntry, 'color' | 'customName' | 'description'>

export function writtenInstructionColorName(entry: ColorNameEntry, t: InstructionTranslate) {
  if (entry.customName) return entry.customName
  const color = t(`print.colors.${entry.description.name}`)
  return entry.description.tone
    ? t('print.colorWithTone', { tone: t(`print.tones.${entry.description.tone}`), color })
    : color
}

export function writtenInstructionColorNames(
  entries: ReadonlyArray<ColorNameEntry>,
  t: InstructionTranslate,
) {
  const names = new Map<string, string>()
  const automaticEntries = entries.filter(entry => {
    if (entry.customName) names.set(entry.color, entry.customName)
    return !entry.customName
  })
  const groups = new Map<string, ColorNameEntry[]>()
  for (const entry of automaticEntries) {
    const group = groups.get(entry.description.name) ?? []
    group.push(entry)
    groups.set(entry.description.name, group)
  }

  for (const group of groups.values()) {
    if (group.length === 1) {
      names.set(group[0]!.color, writtenInstructionColorName(group[0]!, t))
      continue
    }

    const sorted = [...group].sort((first, second) => colorLightness(first.color) - colorLightness(second.color)
      || first.color.localeCompare(second.color))
    sorted.forEach((entry, index) => {
      const color = t(`print.colors.${entry.description.name}`)
      const tone = index === 0
        ? 'dark'
        : index === sorted.length - 1
          ? 'light'
          : entry.description.tone === 'muted' || entry.description.tone === 'vivid'
            ? entry.description.tone
            : null
      names.set(entry.color, tone ? t('print.colorWithTone', { tone: t(`print.tones.${tone}`), color }) : color)
    })
  }

  const nameCounts = new Map<string, number>()
  for (const entry of automaticEntries) {
    const name = names.get(entry.color)!
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
  }
  for (const entry of automaticEntries) {
    const name = names.get(entry.color)!
    if (nameCounts.get(name)! > 1) names.set(entry.color, `${name} (${entry.color.toUpperCase()})`)
  }
  return names
}

function colorLightness(color: string) {
  const rgb = hexToRgb(color)
  return rgb ? (Math.max(rgb.red, rgb.green, rgb.blue) + Math.min(rgb.red, rgb.green, rgb.blue)) / 510 : 0
}

function rowDirection(order: WrittenInstructionOrder, logicalRow: number): TrackerDirection {
  if (!order.alternateRows || logicalRow % 2 === 0) return order.firstRowDirection
  return order.firstRowDirection === 'left-to-right' ? 'right-to-left' : 'left-to-right'
}

function runsForRow(cells: string[]): WrittenInstructionRun[] {
  return cells.reduce<WrittenInstructionRun[]>((runs, color) => {
    const previous = runs.at(-1)
    if (previous?.color === color) previous.count += 1
    else runs.push({ color, count: 1 })
    return runs
  }, [])
}

export function buildWrittenInstructions(
  project: PatternProject,
  rendered: RenderedGrid,
  order: WrittenInstructionOrder = defaultWrittenInstructionOrder,
): WrittenInstructionDocument {
  const cells = rendered.cells
  const rows = cells.length
  const columns = cells[0]?.length ?? 0
  const entries = paletteMap(project.palette)
  const counts = orderedColorCounts(cells, project.palette)
  const symbols = colorSymbolMap(counts.map(({ color }) => color), project.palette)
  const materialRequirements = new Map(calculateMaterialRequirements({ renderedCells: cells, assignments: project.materials })
    .map(requirement => [requirement.color, requirement]))
  const rowIndices = Array.from({ length: rows }, (_, index) => order.startRow === 'top' ? index : rows - index - 1)

  return {
    projectName: project.name,
    columns,
    rows,
    totalStitches: rows * columns,
    order: { ...order },
    horizontalRepeats: project.horizontalRepeats,
    verticalRepeats: project.verticalRepeats,
    usesRepeatBoxes: project.repeatBoxes.length > 0,
    repeatBoxCount: project.repeatBoxes.filter(box => box.enabled).length,
    legend: counts.map(({ color, count }) => {
      const entry: PaletteEntry | undefined = entries.get(color)
      const requirement = materialRequirements.get(color)
      const specification = requirement?.assignment.specification
      return {
        color,
        count,
        symbol: symbols[color] ?? '',
        customName: entry?.name.trim() ?? '',
        details: paletteDetails(entry),
        description: describeColor(color),
        ...(requirement && specification ? {
          material: {
            name: [specification.brand, specification.productLine, specification.productName, specification.colorName, specification.colorCode].filter(Boolean).join(' · '),
            dyeLot: specification.dyeLot,
            wastePercentage: requirement.assignment.calibration.wastePercentage,
            ...(requirement.requiredLengthMeters === undefined ? {} : { requiredLengthMeters: requirement.requiredLengthMeters }),
            ...(requirement.requiredUnits === undefined ? {} : { requiredUnits: requirement.requiredUnits }),
            ...(requirement.incompleteReason === undefined ? {} : { incompleteReason: requirement.incompleteReason }),
          },
        } : {}),
      }
    }),
    instructionRows: rowIndices.map((rowIndex, logicalRow) => {
      const direction = rowDirection(order, logicalRow)
      const row = direction === 'right-to-left' ? [...cells[rowIndex]].reverse() : cells[rowIndex]
      return {
        number: rowIndex + 1,
        direction,
        runs: runsForRow(row),
      }
    }),
  }
}

export function formatWrittenInstructionsText(
  document: WrittenInstructionDocument,
  t: InstructionTranslate,
  formatNumber: (value: number) => string,
  formatDecimal: (value: number) => string = value => String(Math.round(value * 100) / 100),
) {
  const legend = new Map(document.legend.map(entry => [entry.color, entry]))
  const colorNames = writtenInstructionColorNames(document.legend, t)
  const stitchCount = (count: number) => t(count === 1 ? 'print.oneStitch' : 'print.stitches', { count: formatNumber(count) })
  const lines = [
    t('print.instructions.title', { name: document.projectName }),
    '',
    t('print.dimensions', { columns: formatNumber(document.columns), rows: formatNumber(document.rows) }),
    t('print.instructions.total', { count: stitchCount(document.totalStitches) }),
    t('print.instructions.order', {
      start: t(`print.instructions.start.${document.order.startRow}`),
      direction: t(`print.instructions.direction.${document.order.firstRowDirection}`),
      alternating: t(document.order.alternateRows ? 'print.instructions.alternating.yes' : 'print.instructions.alternating.no'),
    }),
    document.usesRepeatBoxes
      ? t('print.instructions.repeatBoxes', { count: formatNumber(document.repeatBoxCount) })
      : t('print.instructions.wholeRepeats', {
          horizontal: formatNumber(document.horizontalRepeats),
          vertical: formatNumber(document.verticalRepeats),
        }),
    '',
    t('print.instructions.legendTitle'),
    ...document.legend.map(entry => {
      const symbol = entry.symbol || t('print.instructions.noSymbol')
      const material = entry.material
        ? entry.material.requiredLengthMeters === undefined
          ? t('print.materialIncomplete', { name: entry.material.name })
          : t('print.materialRequirement', {
              name: entry.material.name,
              length: formatDecimal(entry.material.requiredLengthMeters),
              units: entry.material.requiredUnits === undefined
                ? t('materials.common.notAvailable')
                : t(entry.material.requiredUnits === 1 ? 'materials.requirements.oneUnit' : 'materials.requirements.units', { count: formatNumber(entry.material.requiredUnits) }),
              dyeLot: entry.material.dyeLot ? t('print.materialDyeLot', { lot: entry.material.dyeLot }) : '',
              waste: formatDecimal(entry.material.wastePercentage),
            })
        : ''
      const details = [entry.color.toUpperCase(), entry.details, material].filter(Boolean).join(' · ')
      return t('print.instructions.legendEntry', {
        symbol,
        name: colorNames.get(entry.color)!,
        details,
        count: stitchCount(entry.count),
      })
    }),
    ...(document.legend.some(entry => entry.material) ? ['', t('materials.requirements.disclaimer')] : []),
    '',
    t('print.instructions.rowsTitle'),
    ...document.instructionRows.map(row => t('print.instructions.row', {
      row: formatNumber(row.number),
      direction: t(`print.instructions.direction.${row.direction}`),
      runs: row.runs.map(run => {
        const entry = legend.get(run.color)
        return t('print.instructions.run', {
          count: formatNumber(run.count),
          name: entry ? colorNames.get(entry.color)! : run.color.toUpperCase(),
          symbol: entry?.symbol ? t('print.instructions.runSymbol', { symbol: entry.symbol }) : '',
        }).trim()
      }).join(t('print.instructions.runSeparator')),
    })),
  ]

  return `${lines.join('\n')}\n`
}
