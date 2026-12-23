import type { LiveLegendEntry, LiveProject } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'
import { asLiveLegend } from './liveLegend'
import { asLiveProject } from './liveProject'
import { buildLiveMirror } from './mirror'
import { parseRowNotation } from './rowNotation'
import { evaluateLiveStitchOperations } from './stitchCounts'

export function withLiveLegend(project: LiveProject, legend: LiveLegendEntry[]) {
  const entries = asLiveLegend(legend)
  const nextCustom = new Set(entries.filter(entry => !entry.builtIn).map(entry => entry.abbreviation))
  const removed = new Set(project.legend?.filter(entry => !entry.builtIn && !nextCustom.has(entry.abbreviation)).map(entry => entry.abbreviation))
  if (removed.size) {
    // A mirror-only use could otherwise silently switch to a new built-in with the same spelling.
    for (const part of project.parts) {
      for (const { row, notation, manualTotal } of part.mirror?.overrides ?? []) {
        if (manualTotal === undefined && parseRowNotation(notation, row, undefined, project.legend).some(step => step.abbreviation && removed.has(step.abbreviation))) {
          throw appError('liveProject.legendUnknown')
        }
      }
    }
  }
  return asLiveProject({ ...project, version: 4, legend: entries })
}

function totals(project: LiveProject) {
  return project.parts.flatMap(part => {
    const original = new Map<number, number>()
    for (const entry of evaluateLiveStitchOperations(part.castOnStitches, part.stitchOperations)) {
      original.set(entry.operation.row, entry.after.active)
    }
    return [
      ...[...original].map(([row, total]) => ({ part: part.title, row, mirror: false, total })),
      ...buildLiveMirror(part, project.legend).map(row => ({ part: part.title, row: row.number, mirror: true, total: row.entries?.at(-1)?.after.active })),
    ]
  })
}

export function previewLegendTotals(before: LiveProject, after: LiveProject) {
  const previous = totals(before)
  // Replacing definitions does not add, remove, or reorder rows.
  return totals(after).flatMap((row, index) => previous[index]?.total === row.total ? [] : [{ ...row, before: previous[index]?.total }])
}
