import { LIVE_STITCH_TECHNIQUES, MAX_LIVE_STITCHES, type LiveLegendEntry, type LiveStitchTechnique } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'
import { formatRowNotation } from './rowNotation'
import type { EvaluatedLiveStitchOperation } from './stitchCounts'
import { techniqueRule } from './liveLegend'

export const MAX_SHAPING_CHANGES = 100
export const shapingTechniques = (Object.keys(LIVE_STITCH_TECHNIQUES) as LiveStitchTechnique[])
  .filter(technique => LIVE_STITCH_TECHNIQUES[technique].kind !== 'work')
export type ShapingMode = 'flat' | 'circular'

export interface ShapingChange {
  technique: LiveStitchTechnique
  /** Number of original stitches before the change. */
  after: number
}

export interface ShapingDivision {
  changes: ShapingChange[]
  notation: string
  result: number
}

export function readShapingChanges(entries: readonly EvaluatedLiveStitchOperation[]): ShapingChange[] {
  const changes: ShapingChange[] = []
  for (const { operation: { kind, technique, quantity, stitchRule }, start } of entries) {
    if (kind !== 'increase' && kind !== 'decrease') continue
    if (start === undefined || !technique || changes.length + quantity > MAX_SHAPING_CHANGES) return []
    const consumes = stitchRule?.consumes ?? techniqueRule(technique).consumes
    for (let index = 0; index < quantity; index++) {
      changes.push({ after: start + index * consumes, technique })
    }
  }
  return changes
}

export function isMakeOne(technique: LiveStitchTechnique) {
  return technique === 'M1L' || technique === 'M1R' || technique === 'M1LP' || technique === 'M1RP'
}

function checkCount(incoming: number, count: number) {
  if (!Number.isSafeInteger(incoming) || incoming < 1 || incoming > MAX_LIVE_STITCHES
    || !Number.isSafeInteger(count) || count < 1 || count > MAX_SHAPING_CHANGES) {
    throw appError('liveProject.shapingCount', { max: MAX_SHAPING_CHANGES })
  }
}

export function distributeShaping(incoming: number, count: number, technique: LiveStitchTechnique, keepEdges: boolean, mode: ShapingMode = 'flat', legend?: readonly LiveLegendEntry[]): ShapingChange[] {
  checkCount(incoming, count)
  const { consumes } = techniqueRule(technique, legend)
  const between = Number(isMakeOne(technique))
  if (mode === 'circular') {
    const remaining = incoming - count * (consumes + between)
    if (remaining < 0 || (between && incoming < 2)) throw appError('liveProject.shapingFit')

    // The gaps before the first and after the last change are one gap across the round marker.
    const gap = (index: number) => between + Math.round((index + 1) * remaining / count) - Math.round(index * remaining / count)
    let after = Math.floor(gap(0) / 2)
    return Array.from({ length: count }, (_, index) => {
      if (index > 0) after += consumes + gap(index)
      return { after, technique }
    })
  }

  const edge = Number(keepEdges || between > 0)
  const remaining = incoming - count * consumes - 2 * edge - (count - 1) * between
  if (remaining < 0) throw appError('liveProject.shapingFit')

  // Allocate the remainder across the gaps, rather than putting it all at one edge.
  const gapCount = count + 1
  let after = 0
  return Array.from({ length: count }, (_, index) => {
    after += (index === 0 ? edge : consumes + between)
      + Math.round((index + 1) * remaining / gapCount) - Math.round(index * remaining / gapCount)
    return { after, technique }
  })
}

export function formatShapingRow(incoming: number, changes: ShapingChange[], keepEdges: boolean, mode: ShapingMode = 'flat', legend?: readonly LiveLegendEntry[], groupRepeats = true) {
  checkCount(incoming, changes.length)
  const tokens: string[] = []
  const makeOnePositions = new Set<number>()
  let cursor = 0
  let result = incoming
  // At a shared position, work between-stitch changes before consuming any stitches.
  const ordered = [...changes].sort((a, b) => a.after - b.after
    || techniqueRule(a.technique, legend).consumes - techniqueRule(b.technique, legend).consumes)
  for (const { after, technique } of ordered) {
    const { consumes, delta } = techniqueRule(technique, legend)
    if (!Number.isSafeInteger(after) || after < cursor || after + consumes > incoming) {
      throw appError('liveProject.shapingPosition')
    }
    const gap = mode === 'circular' ? after % incoming : after
    if ((mode === 'flat' && keepEdges && (after < 1 || after + consumes > incoming - 1))
      || (isMakeOne(technique) && (incoming < 2 || makeOnePositions.has(gap)
        || (mode === 'flat' && (after === 0 || after === incoming))))) {
      throw appError('liveProject.shapingPosition')
    }
    if (isMakeOne(technique)) makeOnePositions.add(gap)
    if (after > cursor) tokens.push(`k${after - cursor}`)
    tokens.push(technique)
    cursor = after + consumes
    result += delta
    if (result > MAX_LIVE_STITCHES || result < 0) throw appError('liveProject.shapingFit')
  }
  if (result > MAX_LIVE_STITCHES) throw appError('liveProject.shapingFit')
  if (cursor < incoming) tokens.push(`k${incoming - cursor}`)
  return { notation: formatRowNotation(tokens, groupRepeats), result }
}
