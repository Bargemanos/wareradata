import { describe, expect, it } from 'vitest'

import { optionalColumns } from './mu-compare-config'

describe('optionalColumns', () => {
  it('has none unless the owner asks', () => {
    expect(optionalColumns(undefined)).toEqual([])
    expect(optionalColumns('')).toEqual([])
  })

  it('reads a comma-separated list and ignores unknown names', () => {
    expect(optionalColumns('build, skillReset')).toEqual(['build', 'skillReset'])
    expect(optionalColumns('skillReset,weekly')).toEqual(['skillReset'])
  })
})
