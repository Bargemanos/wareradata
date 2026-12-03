import { describe, expect, it } from 'vitest'

import { formatDaysDuration, HOUR_MS, MINUTE_MS } from './format'

describe('formatDaysDuration', () => {
  it('spells out days, hours and minutes', () => {
    expect(formatDaysDuration(95 * HOUR_MS + 19 * MINUTE_MS)).toBe('3d 23h 19m')
    expect(formatDaysDuration(24 * HOUR_MS)).toBe('1d 0h 0m')
  })

  it('leaves out leading zero units', () => {
    expect(formatDaysDuration(5 * HOUR_MS + 2 * MINUTE_MS)).toBe('5h 2m')
    expect(formatDaysDuration(12 * MINUTE_MS)).toBe('12m')
  })

  it('reads a negative span as 0m', () => {
    expect(formatDaysDuration(-HOUR_MS)).toBe('0m')
  })
})
