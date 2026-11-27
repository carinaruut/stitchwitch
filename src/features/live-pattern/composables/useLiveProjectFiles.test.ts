import { ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { createDefaultProject } from '../../editor/domain/patternFactory'
import { readProjectFile } from '../../projects/composables/useProjectFiles'
import { createLiveProject, withActiveLivePart } from '../domain/liveProject'
import { useLiveParts } from './useLiveParts'
import { createLiveProjectFile, MAX_LIVE_PROJECT_FILE_SIZE, readLiveProjectFile, safeLiveProjectFilename } from './useLiveProjectFiles'

describe('live project files', () => {
  it('round trips through a dedicated .stitch-live file', async () => {
    const project = ref(withActiveLivePart(createLiveProject({ name: 'First Glove', castOnStitches: 20 }), {
      completedRows: 18,
      stitchOperations: [
        { id: 'row-5', row: 5, kind: 'increase' as const, technique: 'M1L' as const, position: { from: 'start' as const, count: 10 }, quantity: 4 },
        { id: 'row-11', row: 11, kind: 'decrease' as const, technique: 'K2tog' as const, position: { from: 'end' as const, count: 4 }, quantity: 2, note: 'Sleeve edge' },
      ],
    }))
    useLiveParts(project).add({ title: 'Thumb', note: 'Use the held stitches.', castOnStitches: 8 })
    const file = createLiveProjectFile(project.value)

    expect(file.name).toBe('first-glove.stitch-live')
    await expect(readLiveProjectFile(file)).resolves.toEqual(project.value)
    expect(safeLiveProjectFilename('Õmbleja kinnas')).toBe('mbleja-kinnas.stitch-live')
  })

  it('rejects malformed, oversized, and drawn project files', async () => {
    await expect(readLiveProjectFile(new File(['{'], 'broken.stitch-live'))).rejects.toMatchObject({
      translationKey: 'errors.liveProject.invalidJson',
    })
    await expect(readLiveProjectFile(new File([new Uint8Array(MAX_LIVE_PROJECT_FILE_SIZE + 1)], 'large.stitch-live'))).rejects.toMatchObject({
      translationKey: 'errors.liveProject.fileTooLarge',
    })
    const drawn = new File([JSON.stringify({ format: 'stitch-project', version: 1, pattern: createDefaultProject() })], 'drawn.stitch-project')
    await expect(readLiveProjectFile(drawn)).rejects.toMatchObject({
      translationKey: 'errors.liveProject.unsupportedFile',
    })
  })

  it('keeps live files out of the drawn-project importer', async () => {
    const live = createLiveProjectFile(createLiveProject({ name: 'Separate project' }))
    await expect(readProjectFile(live)).rejects.toMatchObject({
      translationKey: 'errors.validation.unsupportedPattern',
    })
  })
})
