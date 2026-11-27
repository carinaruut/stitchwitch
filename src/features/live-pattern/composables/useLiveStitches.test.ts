import { ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { activeLivePart, createLiveProject, withActiveLivePart } from '../domain/liveProject'
import { parseRowNotation } from '../domain/rowNotation'
import { useLiveStitches } from './useLiveStitches'

describe('remove live row', () => {
  it('leaves the project intact if later instructions need stitches from the removed row', () => {
    const original = withActiveLivePart(createLiveProject({ name: 'Sleeve', castOnStitches: 30 }), {
      completedRows: 2,
      stitchOperations: [...parseRowNotation('k30, YO', 1), ...parseRowNotation('k31', 2)],
    })
    const project = ref(original)
    expect(() => useLiveStitches(project).removeRow(1)).toThrowError(expect.objectContaining({
      translationKey: 'errors.liveProject.rowStitchShortfall',
    }))
    expect(project.value).toEqual(original)
  })

  it('keeps the completed count when removing a planned row', () => {
    const project = ref(withActiveLivePart(createLiveProject({ name: 'Sleeve', castOnStitches: 30 }), {
      completedRows: 1,
      stitchOperations: [...parseRowNotation('k30', 1), ...parseRowNotation('k30', 2), ...parseRowNotation('p30', 3)],
    }))
    useLiveStitches(project).removeRow(2)
    expect(activeLivePart(project.value).completedRows).toBe(1)
    expect(activeLivePart(project.value).stitchOperations[1]).toMatchObject({ row: 2, kind: 'purl' })
  })
})
