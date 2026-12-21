import { describe, expect, it } from 'vitest'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, MAX_LIVE_PROJECT_NAME_LENGTH } from '../../../types/livePattern'
import { activeLivePart, asLiveProject, createLiveProject, restartLiveProject } from './liveProject'

describe('live project validation', () => {
  it('starts a new item without sharing its notes, instructions, or mirror corrections', () => {
    const source = asLiveProject({
      format: 'stitch-live', version: 3, name: 'Glove', activePartId: 'thumb', parts: [
        { id: 'hand', title: 'Hand', note: 'Work in the round.', castOnStitches: 4, castOnNote: 'Use smaller needles.', completedRows: 2,
          stitchOperations: [{ row: 1, kind: 'note', quantity: 1, note: 'Place marker.' }],
          mirror: { mode: 'circular', overrides: [{ row: 1, notation: 'p4' }] } },
        { id: 'thumb', title: 'Thumb', note: '', completedRows: 1, castOnStitches: 2, stitchOperations: [] },
      ],
    })
    const copy = restartLiveProject(source, 'Second glove')
    expect(copy.activePartId).toBe('hand')
    expect(copy.parts.map(part => part.completedRows)).toEqual([0, 0])
    const hand = activeLivePart(copy)
    expect(hand).toEqual({ ...source.parts[0], completedRows: 0 })
    hand.stitchOperations[0]!.note = 'Move marker.'
    hand.mirror!.overrides[0]!.notation = 'k4'
    expect(source.parts[0]?.stitchOperations[0]?.note).toBe('Place marker.')
    expect(source.parts[0]?.mirror?.overrides[0]?.notation).toBe('p4')
    expect(source.parts.map(part => part.completedRows)).toEqual([2, 1])
  })

  it('assigns stable IDs to legacy operations without inventing techniques', () => {
    const project = asLiveProject({ format: 'stitch-live', version: 1, name: 'Sleeve', castOnStitches: 20, completedRows: 8,
      stitchOperations: [{ row: 5, kind: 'increase', quantity: 4 }, { row: 5, kind: 'note', quantity: 1, note: 'Sleeve edge' }],
    })
    expect(activeLivePart(project)).toMatchObject({ title: 'Sleeve', completedRows: 8, castOnStitches: 20,
      stitchOperations: [{ id: 'legacy-0', row: 5, kind: 'increase', quantity: 4 }, { id: 'legacy-1', row: 5, kind: 'note', quantity: 1, note: 'Sleeve edge' }],
    })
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
      version: 3,
      name: 'First glove',
      activePartId: 'initial',
      parts: [{ id: 'initial', title: 'First glove', note: '', completedRows: 12, castOnStitches: 0, stitchOperations: [] }],
    })
    expect(project).not.toHaveProperty('pattern')
    expect(project).not.toHaveProperty('tracker')
    expect(project).not.toHaveProperty('unit')
    expect(activeLivePart(createLiveProject({ name: 'Hat', castOnStitches: 20 }))).toMatchObject({ completedRows: 0, castOnStitches: 20, stitchOperations: [] })
  })

  it.each([
    [null, 'errors.liveProject.invalid'],
    [[], 'errors.liveProject.invalid'],
    [{ format: 'stitch-project', version: 1 }, 'errors.liveProject.unsupportedFile'],
    [{ format: 'stitch-live', version: 4 }, 'errors.liveProject.unsupportedFile'],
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

  it('rejects duplicate part IDs or an active selection outside the project', () => {
    const project = createLiveProject({ name: 'Sweater' })
    const part = activeLivePart(project)
    for (const invalid of [{ ...project, parts: [part, { ...part, title: 'Duplicate' }] }, { ...project, activePartId: 'missing' }]) {
      expect(() => asLiveProject(invalid)).toThrowError(expect.objectContaining({ translationKey: 'errors.liveProject.parts' }))
    }
  })

  it('migrates v2 without a mirror and validates v3 corrections without dropping stale ones', () => {
    const project = createLiveProject({ name: 'Glove', castOnStitches: 18 })
    const overrides = [{ row: 1, notation: ' k20 ' }]
    const parts = [{ ...activeLivePart(project), mirror: { overrides } }]
    expect(activeLivePart(asLiveProject({ ...project, version: 2, parts })).mirror).toBeUndefined()
    expect(activeLivePart(asLiveProject({ ...project, parts })).mirror?.overrides).toEqual([{ row: 1, notation: 'k20' }])
    for (const invalid of [[...overrides, ...overrides], [{ row: 0, notation: 'k1' }], [{ row: 1, notation: 'unknown' }], [{ row: 1, notation: '[k1] × 10001' }]]) {
      expect(() => asLiveProject({ ...project, parts: [{ ...parts[0], mirror: { overrides: invalid } }] })).toThrow()
    }
  })
})
