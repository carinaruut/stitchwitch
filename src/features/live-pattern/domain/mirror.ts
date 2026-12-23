import type { LiveLegendEntry, LiveMirrorMode, LivePart, LiveStitchOperation, LiveStitchTechnique } from '../../../types/livePattern'
import { manualRowInstruction, parseRowNotation } from './rowNotation'
import { techniqueOverride } from './liveLegend'
import { evaluateLiveStitchOperations, type EvaluatedLiveStitchOperation, type LiveStitchCounts } from './stitchCounts'

const reflectedTechnique: Partial<Record<LiveStitchTechnique, LiveStitchTechnique>> = {
  M1L: 'M1R', M1R: 'M1L', SSK: 'K2tog', K2tog: 'SSK', YO: 'YO',
  M1LP: 'M1RP', M1RP: 'M1LP', CDD: 'CDD', 'k tbl': 'k tbl', 'p tbl': 'p tbl',
}

export interface LiveMirrorRow {
  number: number
  original: EvaluatedLiveStitchOperation[]
  operations: LiveStitchOperation[]
  entries?: EvaluatedLiveStitchOperation[]
  before?: LiveStitchCounts
  override?: string
  manualTotal?: number
  review: boolean
}

interface ReflectedStep {
  operation: LiveStitchOperation
  span?: { start: number; end: number }
}

function rotateRound(steps: ReflectedStep[], incoming: number): ReflectedStep[] | undefined {
  const midpoint = Math.floor(incoming / 2)
  if (!midpoint) return steps
  const before: ReflectedStep[] = []
  const after: ReflectedStep[] = []
  for (const { operation, span } of steps) {
    if (!span) return undefined
    const { start, end } = span
    const { kind } = operation
    const plain = kind === 'knit' || kind === 'purl' || kind === 'knitToLast' || kind === 'purlToLast'
    if (steps.length === 1 && plain && start === 0 && end === incoming) return steps
    if (start >= midpoint) {
      after.push({ operation, span: { start: start - midpoint, end: end - midpoint } })
    } else if (end <= midpoint) {
      before.push({ operation, span: { start: incoming - midpoint + start, end: incoming - midpoint + end } })
    } else {
      // Only plain stitches can be split across the new beginning of the round.
      if (!plain) return undefined
      after.push({ operation: { ...operation, quantity: end - midpoint }, span: { start: 0, end: end - midpoint } })
      before.push({ operation: { ...operation, note: undefined, quantity: midpoint - start }, span: { start: incoming - midpoint + start, end: incoming } })
    }
  }
  return [...after, ...before]
}

function reflectRow(entries: EvaluatedLiveStitchOperation[], mode: LiveMirrorMode, legend?: readonly LiveLegendEntry[]) {
  const isRowNote = ({ operation }: EvaluatedLiveStitchOperation) => operation.kind === 'note' && (!operation.position || operation.position.from === 'sequence')
  const notes = entries.filter(isRowNote)
  const steps = entries.filter(entry => !isRowNote(entry))
  let review = false
  const reflectedSteps = steps.reverse().flatMap(({ operation, incoming, start, cursor: end }): ReflectedStep[] => {
    const { kind, quantity, technique } = operation
    const counterpart = technique && reflectedTechnique[technique]
    const reflected = counterpart && !operation.stitchRule && !techniqueOverride(counterpart, legend)
      && !legend?.some(entry => !entry.builtIn && entry.abbreviation === counterpart.toUpperCase()) ? counterpart : undefined
    if ((technique && !reflected) || kind === 'custom' || (!technique && (kind === 'increase' || kind === 'decrease')) || start === undefined) review = true
    const mirrored = reflected ? { ...operation, technique: reflected } : operation
    if (start === undefined) return [{ operation: mirrored }]

    const span = { start: incoming - end, end: incoming - start }
    if (kind === 'knitToLast' || kind === 'purlToLast') {
      if (steps.length === 1 && start === 0 && quantity === 0) return [{ operation, span }]
      if (start === end) return operation.note ? [{ operation: { row: operation.row, kind: 'note', quantity: 1, note: operation.note }, span }] : []
      return [{ operation: { ...operation, kind: kind === 'knitToLast' ? 'knit' : 'purl', quantity: end - start }, span }]
    }
    return [{ operation: mirrored, span }]
  })
  const rotated = mode === 'circular' ? rotateRound(reflectedSteps, entries[0]?.incoming ?? 0) : reflectedSteps
  review ||= rotated === undefined
  let cursor = 0
  const operations = (rotated ?? reflectedSteps).map(({ operation, span }): LiveStitchOperation => {
    if (!span) return operation
    const position = span.start === cursor ? { from: 'sequence' as const } : { from: 'start' as const, count: span.start }
    cursor = span.end
    return { ...operation, position }
  })
  operations.push(...notes.map(({ operation }) => ({ ...operation, position: undefined })))
  return { operations, review }
}

export function buildLiveMirror(part: LivePart, legend?: readonly LiveLegendEntry[]): LiveMirrorRow[] {
  const mirror = part.mirror
  if (!mirror) return []
  const originals = new Map<number, EvaluatedLiveStitchOperation[]>()
  for (const entry of evaluateLiveStitchOperations(part.castOnStitches, part.stitchOperations)) {
    const row = entry.operation.row
    const entries = originals.get(row)
    if (entries) entries.push(entry)
    else originals.set(row, [entry])
  }
  const overrides = new Map(mirror.overrides.map(override => [override.row, override]))
  const rows = [...new Set([...originals.keys(), ...overrides.keys()])].sort((a, b) => a - b)
  let counts: LiveStitchCounts | undefined = { active: part.castOnStitches, held: 0 }
  let held = 0
  return rows.map(number => {
    const original = originals.get(number) ?? []
    const correction = overrides.get(number)
    const override = correction?.notation
    const manualTotal = correction?.manualTotal
    const before = counts
    let operations: LiveStitchOperation[]
    let review = false
    if (override !== undefined) {
      operations = manualTotal === undefined ? parseRowNotation(override, number, undefined, legend)
        : [manualRowInstruction(override, number, manualTotal)]
      // Corrections replace the stitch instructions, not the original's notes.
      for (const { operation } of original) {
        if (operation.note) operations.push({ row: number, kind: 'note', quantity: 1, note: operation.note })
      }
    } else if (original.some(entry => entry.operation.kind === 'instruction')) {
      // The original's text is useful as a starting point, but its total isn't a mirror calculation.
      counts = undefined
      return { number, original, operations: original.map(entry => entry.operation), before, review: true }
    } else {
      let geometry = original
      if (before && original.length && before.active !== original[0]!.incoming) {
        try {
          geometry = evaluateLiveStitchOperations({ active: before.active, held: original[0]!.before.held }, original.map(entry => entry.operation))
        } catch {
          review = true
        }
      }
      const reflected = reflectRow(geometry, mirror.mode ?? 'flat', legend)
      operations = reflected.operations
      review ||= reflected.review
    }
    let entries: EvaluatedLiveStitchOperation[] | undefined
    const incoming = before ?? (manualTotal !== undefined ? { active: 0, held } : undefined)
    if (incoming) {
      try {
        entries = evaluateLiveStitchOperations(incoming, operations)
      } catch {
        counts = undefined
      }
      if (entries?.length) {
        counts = entries.at(-1)!.after
        held = counts.held
      }
    }
    return { number, original, override, manualTotal, operations, entries, before, review: review || !entries }
  })
}
