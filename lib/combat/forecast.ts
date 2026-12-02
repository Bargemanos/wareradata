import type { User } from '@/lib/warera/api'

/**
 * Game rules for fighting, from the game config (`battle.healthCost`, the
 * `cocain` and food items). Attack's buff and debuff both move it by 60%.
 */
export const FIGHT = {
  healthCostPerHit: 10,

  /**
   * Asking the MU for help gives this much health every `helpHours`.
   */
  helpHealth: 10,
  helpHours: 12,
  pillPercent: 60,
  buffHours: 8,
  debuffHours: 15.5,
} as const

export const FOODS = { bread: 10, steak: 15, fish: 20 } as const
export type Food = keyof typeof FOODS

export const AMMO = { none: 0, light: 10, normal: 20, heavy: 40 } as const
export type Ammo = keyof typeof AMMO | 'equipped'

/**
 * What a member brings to a fight, read from their scraped skills.
 */
export interface Fighter {
  id: string
  name: string
  avatarUrl: string | null
  lastSeenAt: string | null

  /**
   * Attack before ammo and the pill: skill + weapon + precision overflow,
   * times the military rank bonus.
   */
  baseAttack: number
  ammoPercent: number
  precision: number
  critChance: number
  critDamage: number
  armor: number
  dodge: number
  health: number
  healthMax: number
  healthRegen: number
  hunger: number
  hungerMax: number
  hungerRegen: number
  buffEndsAt: number | null
  debuffEndsAt: number | null
  capturedAt: number
}

export function fighterFromUser(u: User, capturedAt: number): Fighter | null {
  const s = u.skills
  if (!s) {
    return null
  }

  const a = s.attack
  const pct = (n: number | undefined) => Math.min(100, n ?? 0) / 100

  return {
    id: u._id,
    name: u.username,
    avatarUrl: u.avatarUrl ?? null,
    lastSeenAt: u.dates?.lastConnectionAt ?? null,
    baseAttack: (a.value + (a.weapon ?? 0) + (a.overflow ?? 0)) * (1 + a.militaryRankPercent / 100),
    ammoPercent: a.ammoPercent,
    precision: pct(s.precision.total),
    critChance: pct(s.criticalChance.total),
    critDamage: s.criticalDamages.total / 100,
    armor: pct(s.armor.totalAfterSoftCap ?? s.armor.total),
    dodge: pct(s.dodge.totalAfterSoftCap ?? s.dodge.total),
    health: s.health.currentBarValue,
    healthMax: s.health.total,
    healthRegen: s.health.hourlyBarRegen,
    hunger: s.hunger.currentBarValue,
    hungerMax: s.hunger.total,
    hungerRegen: s.hunger.hourlyBarRegen,
    buffEndsAt: u.buffs?.buffEndAt ? Date.parse(u.buffs.buffEndAt) : null,
    debuffEndsAt: u.buffs?.debuffEndAt ? Date.parse(u.buffs.debuffEndAt) : null,
    capturedAt: Date.parse(u.lastRefreshedAt ?? '') || capturedAt,
  }
}

export interface Scenario {
  /**
   * Battle bonus in percent: 110 makes every hit 2.1×.
   */
  bonus: number
  food: Food
  ammo: Ammo

  /**
   * `real` keeps today's pills; `max` has everyone take one whenever they can;
   * `none` leaves pills out.
   */
  pill: PillPlan

  /**
   * Everyone starts with full health and hunger, for planning ahead.
   */
  full: boolean

  /**
   * Members hold their health while debuffed, only spending what would
   * overflow the bar.
   */
  waitOutDebuff: boolean
}

export type PillPlan = 'real' | 'max' | 'none'

export const DEFAULT_SCENARIO: Scenario = { bonus: 0, food: 'bread', ammo: 'equipped', pill: 'real', full: false, waitOutDebuff: false }

export type Phase = 'buff' | 'debuff' | 'none'

const PHASE_MULT: Record<Phase, number> = {
  buff: 1 + FIGHT.pillPercent / 100,
  debuff: 1 - FIGHT.pillPercent / 100,
  none: 1,
}

/**
 * Average damage of one hit at a given pill phase: misses do half and can't
 * crit.
 */
export function damagePerHit(f: Fighter, s: Scenario, phase: Phase): number {
  const ammo = s.ammo === 'equipped' ? f.ammoPercent : AMMO[s.ammo]
  const attack = f.baseAttack * (1 + ammo / 100) * PHASE_MULT[phase] * (1 + s.bonus / 100)
  const hit = 1 + f.critChance * f.critDamage

  return attack * (f.precision * hit + (1 - f.precision) * 0.5)
}

/**
 * Health one hit costs on average: armor shrinks it, a dodge skips it.
 */
export function healthPerHit(f: Fighter): number {
  return FIGHT.healthCostPerHit * (1 - f.armor) * (1 - f.dodge)
}

function phaseAt(f: Fighter, t: number, s: Scenario, start: number): Phase {
  if (s.pill === 'none') {
    return 'none'
  }

  const hour = 3_600_000
  if (f.buffEndsAt && t < f.buffEndsAt) {
    return 'buff'
  }

  const debuffEnd = f.debuffEndsAt ?? (f.buffEndsAt ? f.buffEndsAt + FIGHT.debuffHours * hour : null)
  if (debuffEnd && t < debuffEnd) {
    return 'debuff'
  }

  if (s.pill === 'real') {
    return 'none'
  }

  // A new pill as soon as the last debuff ends, or right away when clean.
  const cycle = (FIGHT.buffHours + FIGHT.debuffHours) * hour
  const into = (t - Math.max(debuffEnd ?? start, start)) % cycle

  return into < FIGHT.buffHours * hour ? 'buff' : 'debuff'
}

export interface MemberForecast {
  fighter: Fighter

  /**
   * Cumulative damage at the end of each step.
   */
  cumulative: number[]
  phases: Phase[]
  hitsNow: number
}

export interface Forecast {
  start: number
  stepMinutes: number
  members: MemberForecast[]

  /**
   * Cumulative damage of all members at the end of each step.
   */
  total: number[]
}

/**
 * Damage each member can still deal from `start`, step by step, if they fight
 * with every point of health they get. Health and hunger first catch up from
 * the capture to `start`; each step then adds regen, eats all hunger and
 * fights.
 */
export function forecast(fighters: Fighter[], s: Scenario, start: number, hours = 24, stepMinutes = 15): Forecast {
  const steps = (hours * 60) / stepMinutes
  const stepMs = stepMinutes * 60_000
  const foodPct = FOODS[s.food] / 100

  const members = fighters.map((f) => {
    const since = Math.max(0, (start - f.capturedAt) / 3_600_000)
    let health = s.full ? f.healthMax : Math.min(f.healthMax, f.health + f.healthRegen * since)
    let hunger = s.full ? f.hungerMax : Math.min(f.hungerMax, f.hunger + f.hungerRegen * since)
    const helpEvery = (FIGHT.helpHours * 60) / stepMinutes
    const cost = healthPerHit(f)
    const hitsNow = (health + hunger * foodPct * f.healthMax) / cost

    let done = 0
    const cumulative: number[] = []
    const phases: Phase[] = []
    for (let i = 0; i < steps; i++) {
      const t = start + i * stepMs
      const phase = phaseAt(f, t, s, start)
      const hold = s.waitOutDebuff && phase === 'debuff'

      // While holding, spend only what the next step's regen would overflow.
      const room = hold
        ? Math.max(0, health + f.healthRegen * stepMinutes / 60 - f.healthMax)
          + Math.max(0, hunger + f.hungerRegen * stepMinutes / 60 - f.hungerMax) * foodPct * f.healthMax
        : health + hunger * foodPct * f.healthMax
      if (hold) {
        const spentHunger = Math.max(0, hunger + f.hungerRegen * stepMinutes / 60 - f.hungerMax)
        hunger -= spentHunger
        health -= room - spentHunger * foodPct * f.healthMax
      }
      else {
        health = 0
        hunger = 0
      }

      done += (room / cost) * damagePerHit(f, s, phase)
      cumulative.push(done)
      phases.push(phase)

      health = Math.min(f.healthMax, health + f.healthRegen * stepMinutes / 60 + (i % helpEvery === 0 ? FIGHT.helpHealth : 0))
      hunger = Math.min(f.hungerMax, hunger + f.hungerRegen * stepMinutes / 60)
    }

    return { fighter: f, cumulative, phases, hitsNow }
  })

  const total = Array.from({ length: steps }, (_, i) => members.reduce((sum, m) => sum + m.cumulative[i], 0))

  return { start, stepMinutes, members, total }
}

/**
 * Cumulative damage after `hours`, read from a forecast.
 */
export function damageAfter(values: number[], stepMinutes: number, hours: number): number {
  const i = Math.round((hours * 60) / stepMinutes) - 1

  return values[Math.max(0, Math.min(values.length - 1, i))] ?? 0
}
