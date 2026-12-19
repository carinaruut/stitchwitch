import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_LIVE_PROJECT_TABS } from '../../../types/livePattern'
import { activeLivePart } from '../domain/liveProject'
import { createLiveProjectManager, LIVE_PROJECT_KEY_PREFIX, LIVE_PROJECT_TABS_KEY } from './useLiveProjects'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: key => values.get(key) ?? null,
    key: index => [...values.keys()][index] ?? null,
    removeItem: key => { values.delete(key) },
    setItem: (key, value) => { values.set(key, value) },
  }
}

function idFactory(prefix = 'live') {
  let value = 0
  return () => `${prefix}-${++value}`
}

describe('live project manager', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('does not warn on a first visit with no saved tab index', () => {
    const manager = createLiveProjectManager({ storage: memoryStorage(), createId: idFactory() })
    expect(manager.restoreWarning).toBeUndefined()
    expect(manager.activeSession.value.project.value.name).toBe('My live pattern')
    manager.dispose()
  })

  it('uses the current language for the replacement project after closing the last tab', () => {
    let name = 'My live pattern'
    const manager = createLiveProjectManager({ storage: memoryStorage(), createId: idFactory(), defaultName: () => name })
    const first = manager.activeSession.value
    name = 'Minu reaalajas muster'

    expect(first.project.value.name).toBe('My live pattern')
    manager.closeProject(first.id)
    expect(manager.activeSession.value.project.value.name).toBe('Minu reaalajas muster')
    expect(activeLivePart(manager.activeSession.value.project.value).title).toBe('Minu reaalajas muster')
    manager.dispose()
  })

  it('autosaves independent tabs and restores the active live project', async () => {
    const storage = memoryStorage()
    storage.setItem('stitch-project-autosave:drawn', 'drawn-project-data')
    const manager = createLiveProjectManager({ storage, createId: idFactory(), now: () => 1234 })
    const first = manager.sessions.value[0]
    first.project.value.name = 'First glove'
    activeLivePart(first.project.value).completedRows = 5
    const second = manager.createProject({ name: 'Second glove' })
    activeLivePart(second.project.value).completedRows = 9
    await nextTick()

    expect(first.autosaveStatus.value).toBe('saving')
    expect(manager.flushAll()).toBe(true)
    expect(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${first.id}`)).toContain('First glove')
    expect(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${second.id}`)).toContain('Second glove')
    expect(storage.getItem('stitch-project-autosave:drawn')).toBe('drawn-project-data')
    manager.dispose()

    const restored = createLiveProjectManager({ storage, createId: idFactory('restored'), now: () => 5678 })
    expect(restored.restoredCount).toBe(2)
    expect(restored.restoreWarning).toBeUndefined()
    expect(restored.sessions.value.map(session => activeLivePart(session.project.value).completedRows)).toEqual([5, 9])
    expect(restored.activeSession.value.id).toBe(second.id)
    expect(restored.activeSession.value.autosaveStatus.value).toBe('saved')
    restored.dispose()
  })

  it('debounces changes under the live-only autosave key', async () => {
    const storage = memoryStorage()
    const manager = createLiveProjectManager({ storage, createId: idFactory(), autosaveDelay: 300 })
    const session = manager.activeSession.value
    manager.flushAll()
    manager.markDownloaded()
    activeLivePart(session.project.value).completedRows = 3
    await nextTick()

    expect(session.downloadBackupNeeded.value).toBe(true)
    expect(session.autosaveStatus.value).toBe('saving')
    expect(activeLivePart(JSON.parse(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${session.id}`)!)).completedRows).toBe(0)
    vi.advanceTimersByTime(299)
    expect(activeLivePart(JSON.parse(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${session.id}`)!)).completedRows).toBe(0)
    vi.advanceTimersByTime(1)
    expect(activeLivePart(JSON.parse(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${session.id}`)!)).completedRows).toBe(3)
    expect(session.autosaveStatus.value).toBe('saved')
    manager.dispose()
  })

  it('does not drop a peer’s newly opened project or delete a changed autosave from a stale tab', async () => {
    const storage = memoryStorage()
    const primary = createLiveProjectManager({ storage, createId: idFactory('primary') })
    const original = primary.activeSession.value
    const stale = createLiveProjectManager({ storage, createId: idFactory('stale') })
    activeLivePart(original.project.value).completedRows = 1
    expect(primary.flushAll()).toBe(true)
    expect(stale.closeProject(original.id)).toBe(false)
    expect(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${original.id}`)).toContain('"completedRows":1')

    const peerProject = primary.createProject({ name: 'Opened in primary' })
    expect(stale.flushAll()).toBe(true)
    const restored = createLiveProjectManager({ storage, createId: idFactory('restored') })
    expect(restored.sessions.value.map(session => session.id)).toEqual([original.id, peerProject.id])
    stale.dispose()
    primary.dispose()
    restored.dispose()
  })

  it('skips invalid stored tabs without losing valid live projects', () => {
    const storage = memoryStorage()
    storage.setItem(LIVE_PROJECT_TABS_KEY, JSON.stringify({
      version: 1,
      activeProjectId: 'invalid',
      projects: [{ id: 'invalid' }, { id: 'valid' }],
    }))
    storage.setItem(`${LIVE_PROJECT_KEY_PREFIX}invalid`, '{')
    storage.setItem(`${LIVE_PROJECT_KEY_PREFIX}valid`, JSON.stringify({
      format: 'stitch-live', version: 1, name: 'Recovered',
      completedRows: 4,
    }))

    const manager = createLiveProjectManager({ storage, createId: idFactory() })
    expect(manager.restoredCount).toBe(1)
    expect(manager.restoreWarning).toBe('partial')
    expect(manager.activeSession.value.project.value).toMatchObject({ name: 'Recovered', parts: [{ completedRows: 4 }] })
    manager.dispose()
  })

  it.each(['invalid index', 'missing project', 'unsupported project'] as const)(
    'warns and opens the default workspace after a failed restore (%s)', (scenario) => {
      const storage = memoryStorage()
      storage.setItem(LIVE_PROJECT_TABS_KEY, scenario === 'invalid index' ? '{' : JSON.stringify({
        version: 1, activeProjectId: 'unreadable', projects: [{ id: 'unreadable' }],
      }))
      if (scenario === 'unsupported project') {
        storage.setItem(`${LIVE_PROJECT_KEY_PREFIX}unreadable`, JSON.stringify({ format: 'stitch-live', version: 999 }))
      }

      const manager = createLiveProjectManager({ storage, createId: idFactory() })
      expect(manager.restoredCount).toBe(0)
      expect(manager.restoreWarning).toBe('failed')
      expect(manager.activeSession.value.project.value.name).toBe('My live pattern')
      manager.dispose()
    },
  )

  it('keeps in-memory edits available when browser storage fails', () => {
    const storage = memoryStorage()
    storage.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError') }
    const manager = createLiveProjectManager({ storage, createId: idFactory() })
    const session = manager.activeSession.value
    activeLivePart(session.project.value).completedRows = 6

    expect(manager.flushAll()).toBe(false)
    expect(session.autosaveStatus.value).toBe('error')
    expect(activeLivePart(session.project.value).completedRows).toBe(6)
    expect(session.downloadBackupNeeded.value).toBe(true)
    manager.dispose()
  })

  it('does not report success when the live tab index cannot be saved', async () => {
    const storage = memoryStorage()
    const originalSetItem = storage.setItem.bind(storage)
    storage.setItem = (key, value) => {
      if (key === LIVE_PROJECT_TABS_KEY) throw new DOMException('Quota exceeded', 'QuotaExceededError')
      originalSetItem(key, value)
    }
    const manager = createLiveProjectManager({ storage, createId: idFactory() })
    const session = manager.activeSession.value
    activeLivePart(session.project.value).completedRows = 2
    await nextTick()
    vi.advanceTimersByTime(300)

    expect(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${session.id}`)).toContain('"completedRows":2')
    expect(session.autosaveStatus.value).toBe('error')
    expect(manager.flushAll()).toBe(false)
    manager.dispose()
  })

  it('flushes pending edits when the manager is disposed', async () => {
    const storage = memoryStorage()
    const manager = createLiveProjectManager({ storage, createId: idFactory(), autosaveDelay: 300 })
    const session = manager.activeSession.value
    activeLivePart(session.project.value).completedRows = 11
    await nextTick()

    manager.dispose()

    expect(activeLivePart(JSON.parse(storage.getItem(`${LIVE_PROJECT_KEY_PREFIX}${session.id}`)!)).completedRows).toBe(11)
  })

  it('enforces the live-project tab limit', () => {
    const manager = createLiveProjectManager({ storage: memoryStorage(), createId: idFactory() })
    for (let index = 1; index < MAX_LIVE_PROJECT_TABS; index += 1) {
      manager.createProject({ name: `Project ${index + 1}` })
    }

    expect(() => manager.createProject({ name: 'One too many' })).toThrowError(expect.objectContaining({
      translationKey: 'errors.liveProject.tabs',
    }))
    manager.dispose()
  })
})
