import { describe, expect, it } from 'vitest'

import { compareParsers, loadCompareParams } from './mu-compare-params'

describe('compare params', () => {
  it('reads back what the picker writes', async () => {
    const written = compareParsers.mu.serialize(['a1', 'b2'])

    expect((await loadCompareParams(`?mu=${written}`)).mu).toEqual(['a1', 'b2'])
  })

  it('has no MUs when the URL names none', async () => {
    expect((await loadCompareParams('')).mu).toEqual([])
  })
})
