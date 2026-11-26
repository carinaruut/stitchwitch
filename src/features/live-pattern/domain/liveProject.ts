import { MAX_LIVE_PROJECT_COMPLETED_ROWS, MAX_LIVE_PROJECT_NAME_LENGTH, type LivePatternUnit, type LiveProject, type NewLiveProject } from '../../../types/livePattern'
import { appError } from '../../../utils/appError'

export function createLiveProject(input: NewLiveProject): LiveProject {
  return asLiveProject({
    format: 'stitch-live',
    version: 1,
    name: input.name,
    unit: input.unit ?? 'row',
    completedRows: 0,
  })
}

export function asLiveProject(value: unknown): LiveProject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw appError('liveProject.invalid')
  const source = value as Record<string, unknown>
  if (source.format !== 'stitch-live' || source.version !== 1) throw appError('liveProject.unsupportedFile')

  const name = typeof source.name === 'string' ? source.name.trim() : ''
  if (!name || name.length > MAX_LIVE_PROJECT_NAME_LENGTH) throw appError('liveProject.name')
  if (source.unit !== 'row' && source.unit !== 'round') throw appError('liveProject.unit')
  if (!Number.isSafeInteger(source.completedRows)
    || (source.completedRows as number) < 0
    || (source.completedRows as number) > MAX_LIVE_PROJECT_COMPLETED_ROWS) throw appError('liveProject.completedRows')

  return {
    format: 'stitch-live',
    version: 1,
    name,
    unit: source.unit as LivePatternUnit,
    completedRows: source.completedRows as number,
  }
}
