import { ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { createLiveProject } from '../domain/liveProject'
import { parseRowNotation } from '../domain/rowNotation'
import { useLiveParts } from './useLiveParts'
import { useLivePattern } from './useLivePattern'
import { useLiveStitches } from './useLiveStitches'

describe('live parts', () => {
  it('keeps notes, instructions, stitches, and row corrections local to each part', () => {
    const project = ref(createLiveProject({ name: 'Sweater', castOnStitches: 40 }))
    const parts = useLiveParts(project)
    const counter = useLivePattern(project)
    const stitches = useLiveStitches(project)
    const bodyId = parts.active.value.id
    parts.edit('Body', '')
    stitches.commit([...parseRowNotation('p40', 1), { kind: 'note', row: 1, quantity: 1, note: 'Body edge' }])
    counter.increment()

    parts.add({ title: 'Sleeve', note: 'Try on before cuff', castOnStitches: 20 })
    const sleeveId = parts.active.value.id
    stitches.commit([...parseRowNotation('k20, YO', 1), { kind: 'note', row: 1, quantity: 1, note: 'Sleeve edge' }])
    counter.increment()
    parts.edit('Left sleeve', 'Try on before cuff')
    const sleeve = parts.active.value
    expect(stitches.current.value.active).toBe(21)

    parts.select(bodyId)
    expect(parts.active.value.stitchOperations).toMatchObject([{ kind: 'purl' }, { note: 'Body edge' }])
    expect(stitches.current.value.active).toBe(40)
    stitches.removeRow(1)
    counter.increment()
    counter.decrement()
    counter.increment()
    counter.reset()
    expect(counter.completedRows.value).toBe(0)

    parts.select(sleeveId)
    expect(parts.active.value).toEqual(sleeve)
    expect(parts.active.value).toMatchObject({ title: 'Left sleeve', completedRows: 1, note: 'Try on before cuff' })
    expect(parts.active.value.stitchOperations).toMatchObject([{ kind: 'knit' }, { technique: 'YO' }, { note: 'Sleeve edge' }])
    expect(stitches.current.value.active).toBe(21)
  })
})
