import { describe, expect, it } from 'vitest'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, MAX_LIVE_PROJECT_NAME_LENGTH } from '../../../types/livePattern'
import { asLiveProject, createLiveProject } from './liveProject'

describe('live project validation', () => {
  it('creates and normalizes a standalone live project', () => {
    const project = asLiveProject({
      format: 'stitch-live',
      version: 1,
      name: '  First glove  ',
      unit: 'round',
      completedRows: 12,
      pattern: { cells: [['#ffffff']] },
      tracker: { completedCells: ['cell-1'] },
      unknown: true,
    })

    expect(project).toEqual({
      format: 'stitch-live',
      version: 1,
      name: 'First glove',
      unit: 'round',
      completedRows: 12,
    })
    expect(project).not.toHaveProperty('pattern')
    expect(project).not.toHaveProperty('tracker')
    expect(createLiveProject({ name: 'Hat' })).toMatchObject({ unit: 'row', completedRows: 0 })
  })

  it.each([
    [null, 'errors.liveProject.invalid'],
    [[], 'errors.liveProject.invalid'],
    [{ format: 'stitch-project', version: 1 }, 'errors.liveProject.unsupportedFile'],
    [{ format: 'stitch-live', version: 2 }, 'errors.liveProject.unsupportedFile'],
    [{ format: 'stitch-live', version: 1, name: ' ', unit: 'row', completedRows: 0 }, 'errors.liveProject.name'],
    [{ format: 'stitch-live', version: 1, name: 'x'.repeat(MAX_LIVE_PROJECT_NAME_LENGTH + 1), unit: 'row', completedRows: 0 }, 'errors.liveProject.name'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', unit: 'stitch', completedRows: 0 }, 'errors.liveProject.unit'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', unit: 'row', completedRows: -1 }, 'errors.liveProject.completedRows'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', unit: 'row', completedRows: 1.5 }, 'errors.liveProject.completedRows'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', unit: 'row', completedRows: MAX_LIVE_PROJECT_COMPLETED_ROWS + 1 }, 'errors.liveProject.completedRows'],
  ])('rejects invalid live project data %#', (value, translationKey) => {
    expect(() => asLiveProject(value)).toThrowError(expect.objectContaining({
      name: 'AppError',
      translationKey,
    }))
  })
})
