import { describe, expect, it } from 'vitest'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, MAX_LIVE_PROJECT_NAME_LENGTH } from '../../../types/livePattern'
import { asLiveProject, createLiveProject } from './liveProject'

describe('live project validation', () => {
  it('assigns stable IDs to legacy operations without inventing techniques', () => {
    const project = asLiveProject({ ...createLiveProject({ name: 'Sleeve', castOnStitches: 20 }), completedRows: 8,
      stitchOperations: [{ row: 5, kind: 'increase', quantity: 4 }],
    })
    expect(project.stitchOperations).toEqual([{ id: 'legacy-0', row: 5, kind: 'increase', quantity: 4 }])
    expect(asLiveProject(project)).toEqual(project)
  })

  it('creates and normalizes a standalone live project', () => {
    const project = asLiveProject({
      format: 'stitch-live',
      version: 1,
      name: '  First glove  ',
      unit: 'legacy-value',
      completedRows: 12,
      pattern: { cells: [['#ffffff']] },
      tracker: { completedCells: ['cell-1'] },
      unknown: true,
    })

    expect(project).toEqual({
      format: 'stitch-live',
      version: 1,
      name: 'First glove',
      completedRows: 12,
      castOnStitches: 0,
      stitchOperations: [],
    })
    expect(project).not.toHaveProperty('pattern')
    expect(project).not.toHaveProperty('tracker')
    expect(project).not.toHaveProperty('unit')
    expect(createLiveProject({ name: 'Hat', castOnStitches: 20 })).toMatchObject({ completedRows: 0, castOnStitches: 20, stitchOperations: [] })
  })

  it.each([
    [null, 'errors.liveProject.invalid'],
    [[], 'errors.liveProject.invalid'],
    [{ format: 'stitch-project', version: 1 }, 'errors.liveProject.unsupportedFile'],
    [{ format: 'stitch-live', version: 2 }, 'errors.liveProject.unsupportedFile'],
    [{ format: 'stitch-live', version: 1, name: ' ', completedRows: 0 }, 'errors.liveProject.name'],
    [{ format: 'stitch-live', version: 1, name: 'x'.repeat(MAX_LIVE_PROJECT_NAME_LENGTH + 1), completedRows: 0 }, 'errors.liveProject.name'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', completedRows: -1 }, 'errors.liveProject.completedRows'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', completedRows: 1.5 }, 'errors.liveProject.completedRows'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', completedRows: MAX_LIVE_PROJECT_COMPLETED_ROWS + 1 }, 'errors.liveProject.completedRows'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', completedRows: 0, castOnStitches: -1 }, 'errors.liveProject.castOnStitches'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', completedRows: 1, castOnStitches: 3, stitchOperations: [{ row: 1, kind: 'decrease', quantity: 4 }] }, 'errors.liveProject.activeStitches'],
    [{ format: 'stitch-live', version: 1, name: 'Glove', completedRows: 1, stitchOperations: [{ row: 0, kind: 'increase', quantity: 1 }] }, 'errors.liveProject.stitchOperations'],
  ])('rejects invalid live project data %#', (value, translationKey) => {
    expect(() => asLiveProject(value)).toThrowError(expect.objectContaining({
      name: 'AppError',
      translationKey,
    }))
  })
})
