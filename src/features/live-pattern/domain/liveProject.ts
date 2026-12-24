import { LIVE_STITCH_KINDS, LIVE_STITCH_TECHNIQUES, MAX_LIVE_MIRROR_NOTATION_LENGTH, MAX_LIVE_PART_NOTE_LENGTH, MAX_LIVE_PARTS, MAX_LIVE_PROJECT_COMPLETED_ROWS, MAX_LIVE_PROJECT_FILE_SIZE, MAX_LIVE_PROJECT_NAME_LENGTH, MAX_LIVE_ROW_NOTE_LENGTH, MAX_LIVE_STITCHES, MAX_LIVE_STITCH_OPERATIONS, type LivePart, type LiveProject, type LiveStitchOperation, type LiveStitchOperationKind, type LiveStitchTechnique, type NewLiveProject } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'
import { parseRowNotation, validManualTotal } from './rowNotation'
import { evaluateLiveStitchOperations } from './stitchCounts'
import { asLiveLegend, techniqueOverride } from './liveLegend'
import type { LiveLegendEntry } from '../../../types/livePattern'

const INITIAL_PART_ID = 'initial'

export function createLiveProject(input: NewLiveProject): LiveProject {
  return asLiveProject({
    format: 'stitch-live',
    version: 3,
    name: input.name,
    activePartId: INITIAL_PART_ID,
    parts: [{ id: INITIAL_PART_ID, title: input.name, note: '', completedRows: 0, castOnStitches: input.castOnStitches ?? 0, stitchOperations: [] }],
  })
}

export function restartLiveProject(source: LiveProject, name: string): LiveProject {
  return asLiveProject({
    ...source,
    name,
    activePartId: source.parts[0]?.id,
    parts: source.parts.map(part => ({ ...part, completedRows: 0, rowCompletionTimes: undefined })),
  })
}

export function asLiveProject(value: unknown): LiveProject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw appError('liveProject.invalid')
  const source = value as Record<string, unknown>
  if (source.format !== 'stitch-live' || (source.version !== 1 && source.version !== 2 && source.version !== 3 && source.version !== 4)) throw appError('liveProject.unsupportedFile')
  const legend = source.version === 4 ? asLiveLegend(source.legend) : []

  const name = typeof source.name === 'string' ? source.name.trim() : ''
  if (!name || name.length > MAX_LIVE_PROJECT_NAME_LENGTH) throw appError('liveProject.name')

  const rawParts = source.version === 1 ? [{ ...source, id: INITIAL_PART_ID, title: name, note: '' }] : source.parts
  const activePartId = source.version === 1 ? INITIAL_PART_ID : source.activePartId
  if (!Array.isArray(rawParts) || rawParts.length === 0 || rawParts.length > MAX_LIVE_PARTS) throw appError('liveProject.parts')
  const partIds = new Set<string>()
  const parts = rawParts.map(value => {
    const part = asLivePart(value, source.version === 3 || source.version === 4, legend)
    if (partIds.has(part.id)) throw appError('liveProject.parts')
    partIds.add(part.id)
    return part
  })
  if (typeof activePartId !== 'string' || !partIds.has(activePartId)) throw appError('liveProject.parts')
  const project: LiveProject = { format: 'stitch-live', version: legend.length ? 4 : 3, name, activePartId, parts, ...(legend.length && { legend }) }
  if (new TextEncoder().encode(JSON.stringify(project)).length > MAX_LIVE_PROJECT_FILE_SIZE) throw appError('liveProject.fileTooLarge')
  return project
}

export function activeLivePart(project: LiveProject): LivePart {
  return project.parts.find(part => part.id === project.activePartId)!
}

export function withActiveLivePart(project: LiveProject, changes: Partial<Omit<LivePart, 'id'>>): LiveProject {
  return asLiveProject({ ...project, parts: project.parts.map(part => part.id === project.activePartId ? { ...part, ...changes } : part) })
}

function asMirror(value: unknown, legend: LiveLegendEntry[]): LivePart['mirror'] {
  if (!value || typeof value !== 'object' || !('overrides' in value) || !Array.isArray(value.overrides)
    || value.overrides.length > MAX_LIVE_STITCH_OPERATIONS) throw appError('liveProject.mirror')
  const mode = 'mode' in value ? value.mode : undefined
  if (mode !== undefined && mode !== 'flat' && mode !== 'circular') throw appError('liveProject.mirror')
  const seen = new Set<number>()
  let remaining = MAX_LIVE_STITCH_OPERATIONS
  const overrides = value.overrides.map((item: unknown) => {
    if (!item || typeof item !== 'object' || !('row' in item) || !('notation' in item)) throw appError('liveProject.mirror')
    const { row, notation } = item
    const manualTotal = 'manualTotal' in item ? item.manualTotal : undefined
    if (typeof row !== 'number' || !Number.isSafeInteger(row) || row < 1 || row > MAX_LIVE_PROJECT_COMPLETED_ROWS || seen.has(row)
      || typeof notation !== 'string' || notation.length > MAX_LIVE_MIRROR_NOTATION_LENGTH || !notation.trim()) throw appError('liveProject.mirror')
    seen.add(row)
    // Only validate syntax here. A correction can become incompatible with a later source edit.
    if (manualTotal !== undefined && !validManualTotal(manualTotal)) throw appError('liveProject.mirror')
    remaining -= manualTotal === undefined ? parseRowNotation(notation, row, remaining, legend).length : 1
    if (remaining < 0) throw appError('liveProject.stitchOperations')
    return { row, notation: notation.trim(), ...(manualTotal !== undefined && { manualTotal }) }
  })
  return { ...(mode !== undefined ? { mode } : {}), overrides: overrides.sort((a, b) => a.row - b.row) }
}

function asLivePart(value: unknown, acceptsMirror: boolean, legend: LiveLegendEntry[]): LivePart {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw appError('liveProject.parts')
  const source = value as Record<string, unknown>
  const { id, note } = source
  const title = typeof source.title === 'string' ? source.title.trim() : ''
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw appError('liveProject.parts')
  if (!title || title.length > MAX_LIVE_PROJECT_NAME_LENGTH) throw appError('liveProject.partTitle')
  if (typeof note !== 'string' || note.length > MAX_LIVE_PART_NOTE_LENGTH) throw appError('liveProject.partNote')
  if (!Number.isSafeInteger(source.completedRows)
    || (source.completedRows as number) < 0
    || (source.completedRows as number) > MAX_LIVE_PROJECT_COMPLETED_ROWS) throw appError('liveProject.completedRows')

  const castOnStitches = source.castOnStitches ?? 0
  const castOnNote = source.castOnNote === undefined ? '' : source.castOnNote
  if (typeof castOnNote !== 'string' || castOnNote.length > MAX_LIVE_ROW_NOTE_LENGTH) throw appError('liveProject.castOnNote')
  if (!Number.isSafeInteger(castOnStitches)
    || (castOnStitches as number) < 0
    || (castOnStitches as number) > MAX_LIVE_STITCHES) throw appError('liveProject.castOnStitches')

  const rawOperations = source.stitchOperations ?? []
  if (!Array.isArray(rawOperations) || rawOperations.length > MAX_LIVE_STITCH_OPERATIONS) throw appError('liveProject.stitchOperations')
  const ids = new Set<string>()
  const manualRows = new Set<number>()
  const countedRows = new Set<number>()
  const stitchOperations = rawOperations.map((value, index): LiveStitchOperation => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw appError('liveProject.stitchOperations')
    const operation = value as Record<string, unknown>
    const legacySkp = operation.kind === 'custom' && operation.abbreviation === 'SKP' && legend.some(entry => entry.builtIn && entry.abbreviation === 'SKP')
    const kind = legacySkp ? 'decrease' : operation.kind as LiveStitchOperationKind
    const definition = operation.abbreviation === undefined || legacySkp ? undefined : legend.find(entry => !entry.builtIn && entry.abbreviation === operation.abbreviation)
    if (operation.abbreviation !== undefined && !legacySkp && (!definition || kind !== 'custom')) throw appError('liveProject.legendUnknown')
    const quantity = legacySkp ? 1 : (definition?.consumes ?? operation.quantity as number)
    const row = operation.row as number
    const id = operation.id === undefined ? `legacy-${index}` : operation.id
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || ids.has(id)
      || !Number.isSafeInteger(operation.row)
      || (operation.row as number) < 1
      || (operation.row as number) > MAX_LIVE_PROJECT_COMPLETED_ROWS
       || !Number.isSafeInteger(quantity)
       || quantity < (kind === 'custom' || kind === 'knitToLast' || kind === 'purlToLast' || kind === 'instruction' ? 0 : 1)
       || quantity > MAX_LIVE_STITCHES
      || !LIVE_STITCH_KINDS.includes(kind)) throw appError('liveProject.stitchOperations')
    ids.add(id)
    const clean: LiveStitchOperation = { id, row, kind, quantity }
    const rawTechnique = legacySkp ? 'SKP' : operation.technique
    if (rawTechnique !== undefined || kind === 'work') {
      if (typeof rawTechnique !== 'string' || !Object.hasOwn(LIVE_STITCH_TECHNIQUES, rawTechnique)) throw appError('liveProject.stitchOperations')
      const technique = rawTechnique as LiveStitchTechnique
      if (LIVE_STITCH_TECHNIQUES[technique].kind !== kind) throw appError('liveProject.stitchOperations')
      if (legend.some(entry => !entry.builtIn && entry.abbreviation === technique.toUpperCase())) throw appError('liveProject.legendDuplicate', { abbreviation: technique })
      clean.technique = technique
      const rule = techniqueOverride(technique, legend)
      if (rule) clean.stitchRule = rule
    }
    if (operation.position !== undefined) {
      const position = operation.position as Record<string, unknown> | null
      if (position?.from === 'sequence') clean.position = { from: 'sequence' }
      else if ((position?.from === 'start' || position?.from === 'end') && Number.isSafeInteger(position.count)
        && (position.count as number) >= 0 && (position.count as number) <= MAX_LIVE_STITCHES) {
        clean.position = { from: position.from, count: position.count as number }
      } else throw appError('liveProject.stitchOperations')
    }
    if (operation.note !== undefined) {
      if (typeof operation.note !== 'string' || operation.note.length > MAX_LIVE_ROW_NOTE_LENGTH) throw appError('liveProject.stitchOperations')
      if (operation.note.trim()) clean.note = operation.note.trim()
    }
    if (kind === 'note' && !clean.note) throw appError('liveProject.stitchOperations')
    if (kind === 'instruction') {
      if (typeof operation.text !== 'string' || !operation.text.trim() || operation.text.length > MAX_LIVE_MIRROR_NOTATION_LENGTH
        || clean.position?.from !== 'sequence' || manualRows.has(row) || countedRows.has(row)) throw appError('liveProject.stitchOperations')
      clean.text = operation.text.trim()
      manualRows.add(row)
    } else if (kind !== 'note') {
      if (manualRows.has(row)) throw appError('liveProject.stitchOperations')
      countedRows.add(row)
    }
    if (kind === 'custom') {
      if (definition && !clean.position) throw appError('liveProject.stitchOperations')
      const delta = definition?.delta ?? operation.delta as number
      if (!Number.isSafeInteger(delta) || Math.abs(delta) > MAX_LIVE_STITCHES || quantity + delta < 0) throw appError('liveProject.stitchOperations')
      clean.delta = delta
      if (definition) clean.abbreviation = definition.abbreviation
    }
    return clean
  })
  const evaluated = evaluateLiveStitchOperations(castOnStitches as number, stitchOperations)
  const mirror = acceptsMirror && source.mirror !== undefined ? asMirror(source.mirror, legend) : undefined
  const recordedRows = new Set([...stitchOperations.map(step => step.row), ...(mirror?.overrides.map(row => row.row) ?? [])])
  const expandedRows = Array.isArray(source.expandedRows)
    ? [...new Set(source.expandedRows.filter((row): row is number => recordedRows.has(row)))].sort((a, b) => a - b)
    : []
  const completedRows = source.completedRows as number
  const times = source.rowCompletionTimes
  const rowCompletionTimes = times && typeof times === 'object' && !Array.isArray(times)
    ? Object.entries(times).filter(([row, time]) => /^[1-9]\d*$/.test(row) && Number(row) <= completedRows
      && typeof time === 'number' && Number.isSafeInteger(time) && time >= 0 && time <= 8.64e15)
    : []

  return {
    id,
    title,
    note: note.trim(),
    completedRows,
    ...(rowCompletionTimes.length && { rowCompletionTimes: Object.fromEntries(rowCompletionTimes) }),
    castOnStitches: castOnStitches as number,
    ...(castOnNote.trim() && { castOnNote: castOnNote.trim() }),
    stitchOperations: evaluated.map(entry => entry.operation),
    ...(expandedRows.length && { expandedRows }),
    ...(mirror && { mirror }),
  }
}
