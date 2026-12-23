import type { LivePart, LiveProject, LiveStitchOperation } from '../../../types/livePattern'
import { buildLiveMirror, type LiveMirrorRow } from './mirror'
import { legendEntriesUsed } from './liveLegend'
import { formatRowNotation, rowNotationToken } from './rowNotation'
import { evaluateLiveStitchOperations, type EvaluatedLiveStitchOperation } from './stitchCounts'

type Translate = (key: string, params: Record<string, string>) => string

interface WrittenRow {
  first: number
  last: number
  lines: string[]
  repeatable?: boolean
}

export interface LiveWrittenInstructions {
  title: string
  legend?: { title: string; entries: ReturnType<typeof legendEntriesUsed> }
  parts: {
    id: string
    title: string
    note: string
    rows: { label: string; lines: string[] }[]
  }[]
}

export function liveInstructionFormatter(t: Translate, number: (value: number) => string = String) {
  const label = (key: string, params: Record<string, string> = {}) => t(`livePattern.written.${key}`, params)

  function operationLines({ operation, start, cursor }: Pick<EvaluatedLiveStitchOperation, 'operation' | 'start' | 'cursor'>, total = ''): string[] {
    const { kind, quantity, technique, position, note, delta } = operation
    const count = number(quantity)
    const withPosition = (text: string, placement: string) => label('positioned', { text, placement })
    const placement = position && position.from !== 'sequence'
      ? t(`livePattern.stitches.positions.${position.from}`, { count: number(position.count) }) : ''
    if (kind === 'note') {
      const text = label('note', { note: note ?? '' })
      return [placement ? withPosition(text, placement) : text]
    }

    let text: string
    if (technique) text = quantity === 1 ? technique : `${technique} × ${count}`
    else if (operation.abbreviation) text = operation.abbreviation
    else if (kind === 'increase' || kind === 'decrease' || kind === 'custom') {
      text = label('unknownTechnique', { text: t(`livePattern.stitches.operations.${kind}`, { count, delta: number(delta ?? 0) }) })
    } else text = (position || !['hold', 'resume', 'castOn', 'castOff'].includes(kind) ? notation({ operation, start, cursor }) : undefined)
      ?? t(`livePattern.stitches.operations.${kind}`, { count })

    if (placement) text = withPosition(text, placement)
    else if (!position && ['increase', 'decrease', 'castOn', 'castOff', 'hold', 'resume', 'custom'].includes(kind)) text = withPosition(text, label('unknownPlacement'))
    text += total
    return note ? [text, label('note', { note })] : [text]
  }

  function notation({ operation, start, cursor }: Pick<EvaluatedLiveStitchOperation, 'operation' | 'start' | 'cursor'>) {
    // A recorded "work to last 0" means work the rest of this row, using its actual incoming count.
    const { kind, quantity } = operation
    const token = rowNotationToken({ ...operation, position: { from: 'sequence' } })
    if (kind === 'knitToLast' || kind === 'purlToLast') {
      if (quantity === 0 && start !== undefined && cursor > start) return `${kind === 'knitToLast' ? 'k' : 'p'}${cursor - start}`
      if (quantity === 0) return label(kind === 'knitToLast' ? 'knitRemaining' : 'purlRemaining')
      return t(`livePattern.stitches.operations.${kind}`, { count: number(quantity) })
    }
    return token
  }

  function formatRow(entries: EvaluatedLiveStitchOperation[], showTotal = true, mirrored = false, groupRepeats = true): WrittenRow {
    const first = entries[0]!
    const last = entries.at(-1)!
    const steps = entries.filter(({ operation }) => operation.kind !== 'note')
    const notes = entries.filter(({ operation }) => operation.kind === 'note')
    const ordinaryNotes = notes.every(({ operation }) => !operation.position || operation.position.from === 'sequence')
    const firstPosition = steps[0]?.operation.position
    const offset = mirrored && firstPosition?.from === 'start' ? firstPosition.count : undefined
    const tokens = steps.map((entry, index) => {
      const { operation } = entry
      if (operation.note || (rowNotationToken(operation) === undefined && !(index === 0 && offset !== undefined))) return undefined
      return notation(entry)
    })
    const compact = ordinaryNotes && tokens.every(token => token !== undefined)
    const shaped = steps.some(({ operation }) => ['increase', 'decrease', 'castOn', 'castOff', 'instruction'].includes(operation.kind)
      || Boolean(operation.stitchRule?.delta)
      || (operation.kind === 'custom' && operation.delta !== 0))
    const transfers = steps.some(({ operation }) => operation.kind === 'hold' || operation.kind === 'resume')
    const total = !showTotal ? '' : transfers ? ` (${label('transferTotal', { active: number(last.after.active), held: number(last.after.held) })})`
      : shaped ? ` (${number(last.after.active)})` : ''
    const lines: string[] = []
    if (!steps.length) lines.push(label('unrecorded'))
    if (compact) {
      if (steps.length) {
        const text = `${formatRowNotation(tokens as string[], groupRepeats)}${total}`
        lines.push(offset === undefined ? text : label('startAfter', { count: number(offset), text }))
      }
      lines.push(...notes.flatMap(entry => operationLines(entry)))
    } else {
      const lastStep = steps.at(-1)
      lines.push(...entries.flatMap(entry => operationLines(entry, entry === lastStep ? total : '')))
    }

    return {
      first: first.operation.row,
      last: first.operation.row,
      lines,
      repeatable: compact && offset === undefined && steps.length === entries.length && last.cursor === first.incoming
        && steps.every(({ operation }) => ['knit', 'purl', 'knitToLast', 'purlToLast'].includes(operation.kind)),
    }
  }

  function formatMirrorRow(row: LiveMirrorRow, groupRepeats = true): WrittenRow {
    const formatted = row.entries?.length ? formatRow(row.entries, !row.review, true, groupRepeats) : undefined
    const lines = formatted?.lines ?? (row.operations.length ? row.operations.flatMap(operation => operationLines({ operation, cursor: 0 }))
      : [label('unrecorded')])
    if (row.review) lines.unshift(t('livePattern.mirror.review', {}))
    return { first: row.number, last: row.number, lines,
      repeatable: !row.review && row.override === undefined && formatted?.repeatable }
  }

  return { label, formatRow, formatMirrorRow }
}

export function buildLiveWrittenInstructions(project: LiveProject, t: Translate, number: (value: number) => string = String): LiveWrittenInstructions {
  const { label, formatRow, formatMirrorRow } = liveInstructionFormatter(t, number)
  const mirrors = new Map(project.parts.map(part => [part.id, buildLiveMirror(part, project.legend)]))
  const exportedOperations: LiveStitchOperation[] = []

  function collectLegendOperations(operations: LiveStitchOperation[], evaluated?: EvaluatedLiveStitchOperation[]) {
    operations.forEach((operation, index) => {
      if (operation.kind !== 'knitToLast' && operation.kind !== 'purlToLast') {
        exportedOperations.push(operation)
        return
      }
      // The export prints these instructions in full, or as kN/pN when the row length is known.
      const step = evaluated?.[index]
      if (operation.quantity === 0 && step?.start !== undefined && step.cursor > step.start) {
        exportedOperations.push({ ...operation, kind: operation.kind === 'knitToLast' ? 'knit' : 'purl' })
      }
    })
  }

  function partRows(part: LivePart, mirrored = false) {
    const castOn = [t('livePattern.stitches.castOn', { count: number(part.castOnStitches) })]
    if (part.castOnNote) castOn.push(label('note', { note: part.castOnNote }))
    const rows: WrittenRow[] = [{ first: 0, last: 0, lines: castOn }]
    const groups = new Map<number, EvaluatedLiveStitchOperation[]>()
    const evaluated = mirrored ? [] : evaluateLiveStitchOperations(part.castOnStitches, part.stitchOperations)
    for (const entry of evaluated) {
      const group = groups.get(entry.operation.row)
      if (group) group.push(entry)
      else groups.set(entry.operation.row, [entry])
    }
    if (mirrored) {
      for (const row of mirrors.get(part.id) ?? []) collectLegendOperations(row.operations, row.entries)
    } else collectLegendOperations(evaluated.map(entry => entry.operation), evaluated)
    function addGap(last: number) {
      const first = rows.at(-1)!.last + 1
      if (first <= last) rows.push({ first, last, lines: [label('unrecorded')] })
    }
    const expandedRows = new Set(part.expandedRows)
    const formatted = mirrored ? (mirrors.get(part.id) ?? []).map(row => formatMirrorRow(row, !expandedRows.has(row.number)))
      : [...groups].map(([row, entries]) => formatRow(entries, true, false, !expandedRows.has(row)))
    for (const next of formatted) {
      addGap(next.first - 1)
      const previous = rows.at(-1)!
      if (previous.repeatable && next.repeatable && previous.lines.every((line, i) => line === next.lines[i]) && previous.lines.length === next.lines.length) {
        previous.last = next.last
      } else rows.push(next)
    }
    addGap(part.completedRows)
    return rows.map(({ first, last, lines }) => ({
      label: first === last ? t('livePattern.counter.rowNumber', { count: number(first) })
        : label('rowRange', { first: number(first), last: number(last) }),
      lines,
    }))
  }

  const parts = project.parts.flatMap(part => [
    { id: `${part.id}:original`, title: label(part.mirror ? 'originalTitle' : 'partTitle', { title: part.title }), note: part.note, rows: partRows(part) },
    ...(part.mirror ? [{ id: `${part.id}:mirror`, title: label('mirrorTitle', { title: part.title }), note: part.note, rows: partRows(part, true) }] : []),
  ])
  const entries = legendEntriesUsed(project.legend, exportedOperations, key => t(key, {}))
  return {
    title: label('title', { name: project.name }),
    ...(entries.length && { legend: { title: t('livePattern.legend.title', {}), entries } }),
    parts,
  }
}

export function formatLiveWrittenText(document: LiveWrittenInstructions): string {
  const parts = document.parts.map(part => [
    part.title,
    ...(part.note ? [part.note, ''] : []),
    part.rows.map(({ label, lines }) => [
      `${label}:`,
      ...lines.flatMap(line => line.split('\n').map(text => `  ${text}`)),
    ].join('\n')).join('\n\n'),
  ].join('\n'))
  const legend = document.legend ? [[document.legend.title, ...document.legend.entries.map(entry => `${entry.abbreviation} — ${entry.description}`)].join('\n')] : []
  return `${[document.title, ...legend, ...parts].join('\n\n')}\n`
}
