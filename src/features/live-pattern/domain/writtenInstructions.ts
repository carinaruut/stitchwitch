import type { LivePart, LiveProject } from '../../../types/livePattern'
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
  parts: {
    id: string
    title: string
    note: string
    rows: { label: string; lines: string[] }[]
  }[]
}

export function buildLiveWrittenInstructions(project: LiveProject, t: Translate, number: (value: number) => string = String): LiveWrittenInstructions {
  const label = (key: string, params: Record<string, string> = {}) => t(`livePattern.written.${key}`, params)

  function operationLines({ operation, start, cursor }: EvaluatedLiveStitchOperation, total = ''): string[] {
    const { kind, quantity, technique, position, note, delta } = operation
    const count = number(quantity)
    const withPosition = (text: string, placement: string) => label('positioned', { text, placement })
    const placement = position?.from === 'sequence' ? label('sequence')
      : position ? t(`livePattern.stitches.positions.${position.from}`, { count: number(position.count) }) : ''
    if (kind === 'note') {
      const text = label('note', { note: note ?? '' })
      return [placement ? withPosition(text, placement) : text]
    }

    let text: string
    if (technique) text = quantity === 1 ? technique : `${technique} × ${count}`
    else if (kind === 'increase' || kind === 'decrease' || kind === 'custom') {
      text = label('unknownTechnique', { text: t(`livePattern.stitches.operations.${kind}`, { count, delta: number(delta ?? 0) }) })
    } else text = notation({ operation, start, cursor }) ?? t(`livePattern.stitches.operations.${kind}`, { count })

    if (placement) text = withPosition(text, placement)
    else if (['increase', 'decrease', 'hold', 'resume', 'custom'].includes(kind)) text = withPosition(text, label('unknownPlacement'))
    text += total
    return note ? [text, label('note', { note })] : [text]
  }

  function notation({ operation, start, cursor }: Pick<EvaluatedLiveStitchOperation, 'operation' | 'start' | 'cursor'>) {
    // A recorded "work to last 0" means work the rest of this row, using its actual incoming count.
    const { kind, quantity } = operation
    const token = rowNotationToken({ ...operation, position: { from: 'sequence' } })
    if (start !== undefined && cursor > start && quantity === 0 && (kind === 'knitToLast' || kind === 'purlToLast')) {
      return `${kind === 'knitToLast' ? 'k' : 'p'}${cursor - start}`
    }
    return token
  }

  function formatRow(entries: EvaluatedLiveStitchOperation[]): WrittenRow {
    const first = entries[0]!
    const last = entries.at(-1)!
    const steps = entries.filter(({ operation }) => operation.kind !== 'note')
    const ordinaryEndNotes = entries.slice(steps.length).every(({ operation }) => operation.kind === 'note' && !operation.position)
    const tokens = steps.map(({ operation, ...entry }) => rowNotationToken(operation) === undefined || operation.note
      ? undefined : notation({ ...entry, operation }))
    const compact = ordinaryEndNotes && tokens.every(token => token !== undefined)
    const shaped = steps.some(({ operation }) => operation.kind === 'increase' || operation.kind === 'decrease'
      || (operation.kind === 'custom' && operation.delta !== 0))
    const total = shaped ? ` (${number(last.after.active)})` : ''
    const lines: string[] = []
    if (!steps.length) lines.push(label('unrecorded'))
    if (compact) {
      if (steps.length) lines.push(`${formatRowNotation(tokens as string[])}${total}`)
      lines.push(...entries.slice(steps.length).flatMap(entry => operationLines(entry)))
    } else {
      const lastStep = steps.at(-1)
      lines.push(...entries.flatMap(entry => operationLines(entry, entry === lastStep ? total : '')))
    }

    return {
      first: first.operation.row,
      last: first.operation.row,
      lines,
      repeatable: compact && steps.length === entries.length && last.cursor === first.incoming
        && steps.every(({ operation }) => ['knit', 'purl', 'knitToLast', 'purlToLast'].includes(operation.kind)),
    }
  }

  function partRows(part: LivePart) {
    const rows: WrittenRow[] = [{ first: 0, last: 0, lines: [t('livePattern.stitches.castOn', { count: number(part.castOnStitches) })] }]
    const groups = new Map<number, EvaluatedLiveStitchOperation[]>()
    for (const entry of evaluateLiveStitchOperations(part.castOnStitches, part.stitchOperations)) {
      const group = groups.get(entry.operation.row)
      if (group) group.push(entry)
      else groups.set(entry.operation.row, [entry])
    }
    function addGap(last: number) {
      const first = rows.at(-1)!.last + 1
      if (first <= last) rows.push({ first, last, lines: [label('unrecorded')] })
    }
    for (const [row, entries] of groups) {
      addGap(row - 1)
      const next = formatRow(entries)
      const previous = rows.at(-1)!
      if (previous.repeatable && next.repeatable && previous.lines.every((line, i) => line === next.lines[i]) && previous.lines.length === next.lines.length) {
        previous.last = row
      } else rows.push(next)
    }
    addGap(part.completedRows)
    return rows.map(({ first, last, lines }) => ({
      label: first === last ? t('livePattern.counter.rowNumber', { count: number(first) })
        : label('rowRange', { first: number(first), last: number(last) }),
      lines,
    }))
  }

  return {
    title: label('title', { name: project.name }),
    parts: project.parts.map(part => ({ id: part.id, title: label('partTitle', { title: part.title }), note: part.note, rows: partRows(part) })),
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
  return `${[document.title, ...parts].join('\n\n')}\n`
}
