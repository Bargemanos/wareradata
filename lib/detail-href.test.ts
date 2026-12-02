import { fc, it } from '@fast-check/vitest'
import { describe, expect } from 'vitest'

import { detailHref, idFromParam } from './detail-href'

const ID = '6980b01819decffdc7848ef9'

describe('detailHref', () => {
  it('puts the slug before the id', () => {
    expect(detailHref('mu', ID, 'Iron Wolves')).toBe(`/mus/iron-wolves-${ID}`)
  })

  it('drops accents and symbols', () => {
    expect(detailHref('user', ID, '  Zoë_the-Great!! ')).toBe(`/users/zoe-the-great-${ID}`)
  })

  it('falls back to the bare id without Latin letters or digits', () => {
    expect(detailHref('country', ID, 'Україна')).toBe(`/countries/${ID}`)
    expect(detailHref('party', ID, null)).toBe(`/parties/${ID}`)
  })

  it.prop([fc.string()])('round-trips the id for any name', (name) => {
    const segment = detailHref('alliance', ID, name).split('/')[2]
    expect(idFromParam(segment)).toBe(ID)
  })
})
