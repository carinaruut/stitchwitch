import { ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { MAX_LIVE_PROJECT_COMPLETED_ROWS, type LiveProject } from '../../../types/livePattern'
import { createTrackerState } from '../../../utils/project'
import { createLiveProject } from '../domain/liveProject'
import { useLivePattern } from './useLivePattern'

describe('useLivePattern', () => {
  it('counts live rows without touching drawn Tracker state', () => {
    const project = ref<LiveProject>(createLiveProject({ name: 'Glove' }))
    const drawnTracker = createTrackerState()
    drawnTracker.counters.push({ id: 'repeat', name: 'Repeats', value: 3 })
    const live = useLivePattern(project)

    expect(live.completedRows.value).toBe(0)
    expect(live.nextRow.value).toBe(1)
    expect(live.decrement()).toBe(false)
    expect(live.increment()).toBe(true)

    expect(project.value.completedRows).toBe(1)
    expect(drawnTracker.progress.completedCells).toEqual([])
    expect(drawnTracker.counters[0]?.value).toBe(3)
  })

  it('resets and enforces the upper bound', () => {
    const project = ref<LiveProject>({
      ...createLiveProject({ name: 'Sock' }),
      completedRows: 4,
    })
    const live = useLivePattern(project)

    expect(live.reset()).toBe(true)
    expect(project.value.completedRows).toBe(0)

    project.value.completedRows = MAX_LIVE_PROJECT_COMPLETED_ROWS
    expect(live.increment()).toBe(false)
    expect(project.value.completedRows).toBe(MAX_LIVE_PROJECT_COMPLETED_ROWS)
  })
})
