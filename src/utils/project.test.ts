import { describe, expect, it } from 'vitest'
import { createDefaultProject } from '../features/editor/domain/patternFactory'
import { asStitchProject } from './project'

describe('drawn project compatibility', () => {
  it('keeps current drawn projects separate from unknown live data', () => {
    const parsed = asStitchProject({
      format: 'stitch-project',
      version: 1,
      pattern: createDefaultProject(),
      livePattern: { version: 1, unit: 'round', completedRows: 8 },
    })

    expect(parsed.format).toBe('stitch-project')
    expect(parsed).not.toHaveProperty('livePattern')
  })

  it('still opens legacy pattern and tracker documents', () => {
    const pattern = createDefaultProject()
    const legacyPattern = asStitchProject(pattern)
    const legacyTracker = asStitchProject({
      format: 'stitch-tracker',
      version: 1,
      pattern,
      progress: {
        completedCount: 0,
        completedCells: [],
        completionMode: 'sequential',
        startRow: 'top',
        firstRowDirection: 'left-to-right',
        alternateRows: false,
        updatedAt: new Date().toISOString(),
      },
      timer: { elapsedMilliseconds: 0, startedAt: null },
    })

    expect(legacyPattern.pattern.name).toBe(pattern.name)
    expect(legacyTracker.tracker?.progress.completedCells).toEqual([])
  })
})
