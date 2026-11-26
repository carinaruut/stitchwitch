import { describe, expect, it } from 'vitest'
import { createDefaultProject } from '../../editor/domain/patternFactory'
import { readProjectFile } from '../../projects/composables/useProjectFiles'
import { createLiveProject } from '../domain/liveProject'
import { createLiveProjectFile, MAX_LIVE_PROJECT_FILE_SIZE, readLiveProjectFile, safeLiveProjectFilename } from './useLiveProjectFiles'

describe('live project files', () => {
  it('round trips through a dedicated .stitch-live file', async () => {
    const project = { ...createLiveProject({ name: 'First Glove', unit: 'round' }), completedRows: 18 }
    const file = createLiveProjectFile(project)

    expect(file.name).toBe('first-glove.stitch-live')
    await expect(readLiveProjectFile(file)).resolves.toEqual(project)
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
