import { ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, type LiveProject } from '../../../types/livePattern'
import { createTrackerState } from '../../../utils/project'
import { activeLivePart, createLiveProject } from '../domain/liveProject'
import { evaluateLiveStitchOperations } from '../domain/stitchCounts'
import { useLivePattern } from './useLivePattern'

describe('useLivePattern', () => {
  it('keeps written instructions and knits all active stitches on blank rows', () => {
    const project = ref(createLiveProject({ name: 'Sleeve', castOnStitches: 30 }))
    activeLivePart(project.value).stitchOperations = [
      { id: 'increase', row: 1, kind: 'increase', technique: 'YO', quantity: 2 },
      { id: 'note', row: 2, kind: 'note', quantity: 1, note: 'Work the yarn overs twisted.' },
    ]
    const live = useLivePattern(project)
    live.increment()
    live.increment()
    const timeline = evaluateLiveStitchOperations(30, activeLivePart(project.value).stitchOperations)
    expect(timeline.map(entry => entry.operation.kind)).toEqual(['increase', 'note', 'knitToLast'])
    expect(timeline.at(-1)).toMatchObject({ cursor: 32, after: { active: 32 } })
    expect(evaluateLiveStitchOperations(33, activeLivePart(project.value).stitchOperations).at(-1)?.cursor).toBe(35)
    live.decrement()
    live.increment()
    expect(activeLivePart(project.value).stitchOperations).toHaveLength(3)
  })

  it('counts live rows without touching drawn Tracker state', () => {
    const project = ref<LiveProject>(createLiveProject({ name: 'Glove' }))
    const drawnTracker = createTrackerState()
    drawnTracker.counters.push({ id: 'repeat', name: 'Repeats', value: 3 })
    const live = useLivePattern(project)

    expect(live.completedRows.value).toBe(0)
    expect(live.nextRow.value).toBe(1)
    expect(live.decrement()).toBe(false)
    expect(live.increment()).toBe(true)

    expect(activeLivePart(project.value).completedRows).toBe(1)
    expect(drawnTracker.progress.completedCells).toEqual([])
    expect(drawnTracker.counters[0]?.value).toBe(3)
  })

  it('resets and enforces the upper bound', () => {
    const project = ref(createLiveProject({ name: 'Sock' }))
    activeLivePart(project.value).completedRows = 4
    const live = useLivePattern(project)

    expect(live.reset()).toBe(true)
    expect(activeLivePart(project.value).completedRows).toBe(0)

    activeLivePart(project.value).completedRows = MAX_LIVE_PROJECT_COMPLETED_ROWS
    expect(live.increment()).toBe(false)
    expect(activeLivePart(project.value).completedRows).toBe(MAX_LIVE_PROJECT_COMPLETED_ROWS)
  })
})
