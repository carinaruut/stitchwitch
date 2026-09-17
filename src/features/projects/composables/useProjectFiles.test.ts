import { describe, expect, it } from 'vitest'
import { createDefaultProject } from '../../editor/domain/patternFactory'
import type { StitchProject } from '../../../types/tracker'
import { createProjectFile, readProjectFile } from './useProjectFiles'

function linkedProject(): StitchProject {
  const pattern = createDefaultProject()
  pattern.materials = [{
    color: '#ffffff',
    specification: {
      kind: 'thread', brand: 'Brand', productLine: '', productName: 'Thread', colorName: 'White', colorCode: 'B5200', dyeLot: '', fiberComposition: 'Cotton', unitLengthMeters: 8, technique: 'crochet', stitchProfile: 'single-crochet', recommendedToolType: 'crochet-hook', toolSizeSystem: 'us', recommendedToolSizeMin: 'B-1', recommendedToolSizeMax: 'D-3', labelTensionToolSize: 'C-2', notes: '',
    },
    calibration: { method: 'gauge-comparison', stitches: 10, rows: 10, widthCm: 10, heightCm: 10, plannedToolSize: '2', wastePercentage: 5 },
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
    expect(imported.pattern.materials[0]?.calibration).toMatchObject({ plannedToolSize: '2' })
    expect(imported.pattern.materials[0]?.specification).toMatchObject({ technique: 'crochet', stitchProfile: 'single-crochet', toolSizeSystem: 'us', recommendedToolSizeMin: 'B-1', recommendedToolSizeMax: 'D-3', labelTensionToolSize: 'C-2' })
  })
})
