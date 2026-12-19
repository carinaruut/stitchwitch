import { describe, expect, it } from 'vitest'
import { liveRowShortcut } from './shortcuts'

describe('live row shortcuts', () => {
  const event = { key: '+', ctrlKey: false, metaKey: false, altKey: false, repeat: false, isComposing: false, defaultPrevented: false }

  it('handles plus and minus without taking over standard navigation keys', () => {
    expect(liveRowShortcut(event)).toBe('increment')
    expect(liveRowShortcut({ ...event, key: '-' })).toBe('decrement')
    expect(liveRowShortcut({ ...event, key: 'ArrowDown' })).toBeUndefined()
  })

  it.each(['ctrlKey', 'metaKey', 'altKey', 'repeat', 'isComposing', 'defaultPrevented'] as const)('ignores events with %s', (flag) => {
    expect(liveRowShortcut({ ...event, [flag]: true })).toBeUndefined()
  })
})
