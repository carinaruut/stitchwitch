import { describe, expect, it } from 'vitest'
import { createDefaultProject } from '../../editor/domain/patternFactory'
import { renderGrid } from '../../../utils/grid'
import { buildWrittenInstructions, formatWrittenInstructionsText } from './buildWrittenInstructions'

describe('written instruction material requirements', () => {
  it('uses repeat-expanded counts and includes portable calibrated estimates', () => {
    const project = createDefaultProject()
    project.horizontalRepeats = 2
    project.verticalRepeats = 3
    project.materials = [{
      color: '#ffffff',
      specification: {
        kind: 'floss', brand: 'DMC', productLine: '', productName: 'Floss', colorName: 'White', colorCode: 'B5200', dyeLot: '', fiberComposition: 'Cotton', unitLengthMeters: 100, recommendedToolType: 'Needle', notes: '',
      },
      calibration: { method: 'direct', lengthPerStitchMeters: 0.1, wastePercentage: 10, strandCount: 2 },
      fullUnits: 2,
      partialLengthMeters: 25,
    }]
    const document = buildWrittenInstructions(project, renderGrid(project.cells, 2, 3, project.repeatBoxes, project.rowIds, project.columnIds))

    expect(document.legend[0]?.count).toBe(2_400)
    expect(document.legend[0]?.material).toMatchObject({ requiredLengthMeters: 264, requiredUnits: 3 })
    const text = formatWrittenInstructionsText(document, (key, values) => `${key}:${JSON.stringify(values ?? {})}`, String, String)
    expect(text).toContain('DMC')
    expect(text).toContain('B5200')
    expect(text).toContain('264')
  })
})
