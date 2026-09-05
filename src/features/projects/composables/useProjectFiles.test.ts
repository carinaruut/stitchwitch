import { describe, expect, it } from 'vitest'
import { createDefaultProject } from '../../editor/domain/patternFactory'
import type { StitchProject } from '../../../types/tracker'
import { createProjectFile, readProjectFile } from './useProjectFiles'

function linkedProject(): StitchProject {
  const pattern = createDefaultProject()
  pattern.materials = [{
    color: '#ffffff',
    specification: {
      kind: 'thread', brand: 'Brand', productLine: '', productName: 'Thread', colorName: 'White', colorCode: 'B5200', dyeLot: '', fiberComposition: 'Cotton', unitLengthMeters: 8, recommendedToolType: 'Needle', notes: '',
    },
    calibration: { method: 'direct', lengthPerStitchMeters: 0.1, wastePercentage: 5, strandCount: 2 },
    fullUnits: 2,
    partialLengthMeters: 4,
  }]
  return { format: 'stitch-project', version: 1, pattern }
}

describe('project material portability', () => {
  it('keeps material information and available quantities in project files', async () => {
    const file = createProjectFile(linkedProject())
    const text = await file.text()
    expect(text).toContain('B5200')

    const malicious = new File([JSON.stringify(linkedProject())], 'linked.stitch-project')
    const imported = await readProjectFile(malicious)
    expect(imported.pattern.materials[0]?.calibration).toMatchObject({ strandCount: 2 })
    expect(imported.pattern.materials[0]).toMatchObject({ fullUnits: 2, partialLengthMeters: 4 })
  })
})
