import type { LiveLegendEntry, LiveProject } from '../../../types/livePattern'
import { asLiveProject } from './liveProject'
import { buildLiveMirror } from './mirror'
import { evaluateLiveStitchOperations } from './stitchCounts'

export function withLiveLegend(project: LiveProject, legend: LiveLegendEntry[]) {
  return asLiveProject({ ...project, version: 4, legend })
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
