import { LIVE_STITCH_TECHNIQUES, MAX_LIVE_STITCHES, type LiveStitchTechnique } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'
import { formatRowNotation } from './rowNotation'

export const MAX_SHAPING_CHANGES = 100
export const shapingTechniques = Object.keys(LIVE_STITCH_TECHNIQUES) as LiveStitchTechnique[]

export interface ShapingChange {
  technique: LiveStitchTechnique
  /** Number of original stitches before the change. */
  after: number
}

function isMakeOne(technique: LiveStitchTechnique) {
  return technique === 'M1L' || technique === 'M1R'
}

function checkCount(incoming: number, count: number) {
  if (!Number.isSafeInteger(incoming) || incoming < 1 || incoming > MAX_LIVE_STITCHES
    || !Number.isSafeInteger(count) || count < 1 || count > MAX_SHAPING_CHANGES) {
    throw appError('liveProject.shapingCount', { max: MAX_SHAPING_CHANGES })
  }
}

export function distributeShaping(incoming: number, count: number, technique: LiveStitchTechnique, keepEdges: boolean): ShapingChange[] {
  checkCount(incoming, count)
  const { consumes } = LIVE_STITCH_TECHNIQUES[technique]
  const between = Number(isMakeOne(technique))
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

export function formatShapingRow(incoming: number, changes: ShapingChange[], keepEdges: boolean) {
  checkCount(incoming, changes.length)
  const tokens: string[] = []
  const makeOnePositions = new Set<number>()
  let cursor = 0
  let result = incoming
  // At a shared position, work between-stitch changes before consuming any stitches.
  const ordered = [...changes].sort((a, b) => a.after - b.after
    || LIVE_STITCH_TECHNIQUES[a.technique].consumes - LIVE_STITCH_TECHNIQUES[b.technique].consumes)
  for (const { after, technique } of ordered) {
    const { consumes, kind } = LIVE_STITCH_TECHNIQUES[technique]
    if (!Number.isSafeInteger(after) || after < cursor || after + consumes > incoming) {
      throw appError('liveProject.shapingPosition')
    }
    if ((keepEdges && (after < 1 || after + consumes > incoming - 1))
      || (isMakeOne(technique) && (after === 0 || after === incoming || makeOnePositions.has(after)))) {
      throw appError('liveProject.shapingPosition')
    }
    if (isMakeOne(technique)) makeOnePositions.add(after)
    if (after > cursor) tokens.push(`k${after - cursor}`)
    tokens.push(technique)
    cursor = after + consumes
    result += kind === 'increase' ? 1 : -1
  }
  if (result > MAX_LIVE_STITCHES) throw appError('liveProject.shapingFit')
  if (cursor < incoming) tokens.push(`k${incoming - cursor}`)
  return { notation: formatRowNotation(tokens), result }
}
