import type { Fighter, Scenario } from './potential'
import type { GameConfig } from '@/lib/warera/api'

import { fc, it } from '@fast-check/vitest'
import { describe, expect } from 'vitest'

import { HOUR_MS } from '@/lib/format'

import {
  deriveFightRules,
  memberPotential,
  muPotential,
  predictionDefaults,
  startingBars,
  totalAfter,
} from './potential'

const START = Date.UTC(2026, 11, 2, 20)

/**
 * The parts of the live game config the fight rules read, plus a weapon that
 * must stay out of them.
 */
const CONFIG = {
  battle: { healthCost: 10 },
  items: {
    cocain: { flatStats: { percentAttack: 60, buffDurationHours: 8, debuffDurationHours: 15.5 } },
    bread: { flatStats: { healthRegenPercent: 10 } },
    steak: { flatStats: { healthRegenPercent: 15 } },
    cookedFish: { flatStats: { healthRegenPercent: 20 } },
    lightAmmo: { usage: 'ammo', flatStats: { percentAttack: 10 } },
    ammo: { usage: 'ammo', flatStats: { percentAttack: 20 } },
    heavyAmmo: { usage: 'ammo', flatStats: { percentAttack: 40 } },
    sniper: { usage: 'weapon', rarity: 'epic', dynamicStats: { attack: [101, 130] } },
  },
} as unknown as GameConfig

const RULES = deriveFightRules(CONFIG, {})

/**
 * realxation's worked example: level 38 in purple gear, eating fish, on a pill
 * with full bars, at +70% battle bonus.
 */
const REALXATION: Fighter = {
  attack: (275 + 120) * 1.27,
  ammoPercent: 10,
  precision: 1,
  critChance: 0.57,
  critDamage: 2.74,
  armor: 0.67,
  dodge: 0.53,
  health: 140,
  healthMax: 140,
  healthRegen: 14,
  hunger: 7,
  hungerMax: 7,
  hungerRegen: 0.7,
  buffEndsAt: START + 8 * HOUR_MS,
  debuffEndsAt: null,
  readAt: START,
}

const SCENARIO: Scenario = { bonus: 70, food: 'cookedFish', ammo: 'equipped', pill: 'as-is', full: false }

function run(fighter: Fighter, scenario: Partial<Scenario> = {}): number[] {
  return memberPotential(fighter, { ...SCENARIO, ...scenario }, RULES, START, 24)
}

function day(fighter: Fighter, scenario: Partial<Scenario>): number {
  return totalAfter(run(fighter, scenario), 24)
}

/**
 * Damage dealt in each 15-minute step.
 */
function perStep(running: number[]): number[] {
  return running.map((total, step) => total - (running[step - 1] ?? 0))
}

describe('deriveFightRules', () => {
  it('reads health per hit, the pill, foods and ammo from the config', () => {
    expect(RULES).toEqual({
      healthPerHit: 10,
      pill: { attack: 0.6, buffHours: 8, debuffHours: 15.5 },
      foods: { bread: 0.1, steak: 0.15, cookedFish: 0.2 },
      ammo: { lightAmmo: 10, ammo: 20, heavyAmmo: 40 },
      defaults: { bonus: 50, pill: 'max' },
    })
  })
})

describe('predictionDefaults', () => {
  it('reads the owner\'s bonus and pill plan', () => {
    const env = { MU_PREDICTION_BONUS: '70', MU_PREDICTION_PILL: 'as-is' }

    expect(predictionDefaults(env)).toEqual({ bonus: 70, pill: 'as-is' })
  })

  it('keeps the bonus in range and ignores nonsense', () => {
    expect(predictionDefaults({ MU_PREDICTION_BONUS: '999' }).bonus).toBe(135)
    expect(predictionDefaults({ MU_PREDICTION_BONUS: '-5' }).bonus).toBe(0)
    const nonsense = { MU_PREDICTION_BONUS: 'lots', MU_PREDICTION_PILL: 'all' }

    expect(predictionDefaults(nonsense)).toEqual({ bonus: 50, pill: 'max' })
  })
})

describe('memberPotential', () => {
  it('matches realxation\'s hand calculation of 1.52M during a pill', () => {
    // 10h of stored bars plus 8h of regen and one MU help, eating fish.
    const health = 140 * 1.8 + 7 * 1.8 * 0.2 * 140 + 10
    const hits = health / (10 * (1 - 0.67)) / (1 - 0.53)
    const perHit = (275 + 120) * 1.1 * 1.6 * 1.27 * 1.7 * (1 + 0.57 * 2.74)

    expect(totalAfter(run(REALXATION), 8)).toBeCloseTo(hits * perHit, 0)
  })

  it('hits the stored bars right away', () => {
    const hits = (140 + 7 * 0.2 * 140) / (10 * (1 - 0.67) * (1 - 0.53))
    const perHit = (275 + 120) * 1.1 * 1.6 * 1.27 * 1.7 * (1 + 0.57 * 2.74)

    expect(totalAfter(run(REALXATION), 0)).toBeCloseTo(hits * perHit, 0)
  })

  it('drops to the debuff\'s strength when the buff runs out', () => {
    const steps = perStep(run({ ...REALXATION, buffEndsAt: START + 2 * HOUR_MS }))

    // Steps 2 and 10 have the same health to spend, at +60% and -60% attack.
    expect(steps[2] / steps[10]).toBeCloseTo(1.6 / 0.4)
  })

  it('takes a new pill when the debuff ends if pilling when ready', () => {
    const debuffEndsIn1h = { ...REALXATION, buffEndsAt: START - 14.5 * HOUR_MS }
    const ready = perStep(run(debuffEndsIn1h, { pill: 'max' }))
    const asIs = perStep(run(debuffEndsIn1h))

    expect(ready[2]).toBeCloseTo(asIs[2])
    expect(ready[8] / asIs[8]).toBeCloseTo(1.6)
  })

  it('ignores the pill when planning without pills', () => {
    expect(run(REALXATION, { pill: 'none' })).toEqual(run({ ...REALXATION, buffEndsAt: null }))
  })

  it('starts from the bars as read plus the regen since', () => {
    const readEmpty2hAgo = { ...REALXATION, health: 0, hunger: 0, readAt: START - 2 * HOUR_MS }

    expect(startingBars(readEmpty2hAgo, SCENARIO, START)).toEqual({ health: 28, hunger: 1.4 })
  })

  it('starts from full bars when planning ahead', () => {
    const empty = { ...REALXATION, health: 0, hunger: 0 }

    expect(startingBars(empty, { ...SCENARIO, full: true }, START)).toEqual({ health: 140, hunger: 7 })
  })
})

/**
 * Any fighter the game can produce.
 */
const fighterArb = fc.record({
  attack: fc.double({ min: 50, max: 1000, noNaN: true }),
  ammoPercent: fc.constantFrom(0, 10, 20, 40),
  precision: fc.double({ min: 0, max: 1, noNaN: true }),
  critChance: fc.double({ min: 0, max: 1, noNaN: true }),
  critDamage: fc.double({ min: 0, max: 4, noNaN: true }),

  // The soft cap keeps both under 100%, where a hit would cost no health.
  armor: fc.double({ min: 0, max: 0.9, noNaN: true }),
  dodge: fc.double({ min: 0, max: 0.9, noNaN: true }),
  healthMax: fc.integer({ min: 50, max: 300 }),
  healthFill: fc.double({ min: 0, max: 1, noNaN: true }),
  hungerMax: fc.integer({ min: 3, max: 15 }),
  hungerFill: fc.double({ min: 0, max: 1, noNaN: true }),
  buffEndsInHours: fc.option(fc.double({ min: -24, max: 8, noNaN: true })),
  readHoursAgo: fc.double({ min: 0, max: 12, noNaN: true }),
}).map(({ healthFill, hungerFill, buffEndsInHours, readHoursAgo, ...stats }): Fighter => ({
  ...stats,
  health: stats.healthMax * healthFill,
  healthRegen: stats.healthMax / 10,
  hunger: stats.hungerMax * hungerFill,
  hungerRegen: stats.hungerMax / 10,
  buffEndsAt: buffEndsInHours == null ? null : START + buffEndsInHours * HOUR_MS,
  debuffEndsAt: null,
  readAt: START - readHoursAgo * HOUR_MS,
}))

const scenarioArb = fc.record({
  bonus: fc.integer({ min: 0, max: 135 }),
  food: fc.constantFrom('bread', 'steak', 'cookedFish'),
  ammo: fc.constantFrom('equipped', 'lightAmmo', 'ammo', 'heavyAmmo'),
  pill: fc.constantFrom('as-is', 'max', 'none'),
  full: fc.boolean(),
}) satisfies fc.Arbitrary<Scenario>

describe('memberPotential for any fighter', () => {
  it.prop([fighterArb, scenarioArb])('is finite and never goes down', (fighter, scenario) => {
    for (const step of perStep(run(fighter, scenario))) {
      expect(Number.isFinite(step)).toBe(true)
      expect(step).toBeGreaterThanOrEqual(0)
    }
  })

  it.prop([fighterArb, scenarioArb])('never drops with more battle bonus', (fighter, scenario) => {
    expect(day(fighter, { ...scenario, bonus: scenario.bonus + 1 })).toBeGreaterThanOrEqual(day(fighter, scenario))
  })

  it.prop([fighterArb, scenarioArb])('never drops with full bars', (fighter, scenario) => {
    expect(day(fighter, { ...scenario, full: true })).toBeGreaterThanOrEqual(day(fighter, { ...scenario, full: false }))
  })

  it.prop([fighterArb, scenarioArb, fc.double({ min: 0, max: 24, noNaN: true })])(
    'never beats no pills once the buff is over',
    (fighter, scenario, endedHoursAgo) => {
      const pastBuff = { ...fighter, buffEndsAt: START - endedHoursAgo * HOUR_MS }
      const noNewPills = day(pastBuff, { ...scenario, pill: 'as-is' })

      expect(noNewPills).toBeLessThanOrEqual(day(pastBuff, { ...scenario, pill: 'none' }))
    },
  )
})

describe('muPotential', () => {
  const members = ['a', 'b', 'c'].map((id, index) => ({
    user: { id },
    fighter: { ...REALXATION, attack: REALXATION.attack * (index + 1) },
    active: true,
  }))

  const ofMu = (list: typeof members, out?: string[]) => muPotential(list, SCENARIO, RULES, START, 24, out)

  it('adds up the running totals of the members that count', () => {
    const { rows, countedMembers, total } = ofMu(members)

    expect(countedMembers).toBe(3)
    expect(rows.map(row => row.running)).toEqual(members.map(member => run(member.fighter)))
    expect(totalAfter(total, 24)).toBeCloseTo(members.reduce((sum, member) => sum + day(member.fighter, {}), 0))
  })

  it('shows inactive and left-out members without counting them', () => {
    const list = members.map(member => ({ ...member, active: member.user.id !== 'a' }))
    const { rows, countedMembers, total } = ofMu(list, ['b'])

    expect(rows).toHaveLength(3)
    expect(rows.map(row => row.counted)).toEqual([false, false, true])
    expect(countedMembers).toBe(1)
    expect(total).toEqual(run(members[2].fighter))
  })

  it('keeps the curve\'s length when nobody counts, and is empty without members', () => {
    const none = ofMu(members, ['a', 'b', 'c'])

    expect(none.total).toHaveLength(run(REALXATION).length)
    expect(none.total.every(value => value === 0)).toBe(true)
    expect(ofMu([]).total).toEqual([])
  })
})
