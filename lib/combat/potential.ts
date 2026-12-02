import type { GameConfig, User } from '@/lib/warera/api'

import { HOUR_MS } from '@/lib/format'
import { deriveGearLookup } from '@/lib/gear/score'

/**
 * The fight rules a forecast needs, read from the live game config. Small
 * enough to ship to the browser.
 */
export interface FightRules {
  healthPerHit: number

  /**
   * The attack pill's swing, as a fraction, and how long its buff and the
   * debuff after it last.
   */
  pill: { attack: number, buffHours: number, debuffHours: number }

  /**
   * Share of max health each food restores, by item code.
   */
  foods: Record<string, number>

  /**
   * Attack bonus percent of each ammo, by item code.
   */
  ammo: Record<string, number>
}

/**
 * Asking the MU for help gives 10 health every 12 hours; the config doesn't
 * carry it.
 */
const HELP_HEALTH = 10
export const HELP_EVERY_HOURS = 12

interface ConfigItem {
  flatStats?: {
    healthRegenPercent?: number
    percentAttack?: number
    buffDurationHours?: number
    debuffDurationHours?: number
  }
}

export function deriveFightRules(config: GameConfig): FightRules {
  const items = Object.entries((config.items ?? {}) as unknown as Record<string, ConfigItem>)
  const pill = items.find(([, i]) => i.flatStats?.buffDurationHours)?.[1].flatStats

  return {
    healthPerHit: config.battle?.healthCost ?? 10,
    pill: {
      attack: (pill?.percentAttack ?? 0) / 100,
      buffHours: pill?.buffDurationHours ?? 0,
      debuffHours: pill?.debuffDurationHours ?? 0,
    },
    foods: Object.fromEntries(items
      .filter(([, i]) => i.flatStats?.healthRegenPercent)
      .map(([code, i]) => [code, i.flatStats!.healthRegenPercent! / 100])),
    ammo: deriveGearLookup(config).ammoBonusByCode,
  }
}

/**
 * What a member brings to a fight, from their scraped skills. Fractions are
 * 0-1; armor and dodge are the game's effective values (after the soft cap).
 */
export interface Fighter {
  /**
   * Skill + weapon + precision overflow, times the military rank bonus: attack
   * before ammo and the pill.
   */
  attack: number
  ammoPercent: number
  precision: number
  critChance: number

  /**
   * Extra damage of a crit, as a fraction (2.0 for +200%).
   */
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

  /**
   * When the bars were read, so the forecast can add the regen since.
   */
  capturedAt: number
}

export function fighterFromUser(u: User, capturedAt: number): Fighter | null {
  const s = u.skills
  if (!s) {
    return null
  }

  const fraction = (pct: number | undefined) => Math.min(100, pct ?? 0) / 100
  const a = s.attack

  return {
    attack: (a.value + (a.weapon ?? 0) + (a.overflow ?? 0)) * (1 + a.militaryRankPercent / 100),
    ammoPercent: a.ammoPercent,
    precision: fraction(s.precision.total),
    critChance: fraction(s.criticalChance.total),
    critDamage: s.criticalDamages.total / 100,
    armor: fraction(s.armor.totalAfterSoftCap),
    dodge: fraction(s.dodge.totalAfterSoftCap),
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

/**
 * `as-is` keeps today's pills, `max` has everyone pill whenever they can.
 */
export const PILL_PLANS = ['as-is', 'max', 'none'] as const
export type PillPlan = typeof PILL_PLANS[number]

export interface Scenario {
  /**
   * Battle bonus percent: 55 makes every hit 1.55×.
   */
  bonus: number
  food: string

  /**
   * An ammo item code, or `equipped` for what each member has on.
   */
  ammo: string
  pill: PillPlan

  /**
   * Everyone starts with full health and hunger, to plan ahead.
   */
  full: boolean
}

type Phase = 'buff' | 'debuff' | 'none'

/**
 * Average damage of one hit: misses do half and can't crit.
 */
function damagePerHit(f: Fighter, s: Scenario, rules: FightRules, phase: Phase): number {
  const ammo = s.ammo === 'equipped' ? f.ammoPercent : rules.ammo[s.ammo] ?? 0
  const pill = phase === 'buff' ? 1 + rules.pill.attack : phase === 'debuff' ? 1 - rules.pill.attack : 1
  const attack = f.attack * (1 + ammo / 100) * pill * (1 + s.bonus / 100)

  return attack * (f.precision * (1 + f.critChance * f.critDamage) + (1 - f.precision) * 0.5)
}

/**
 * Average health one hit costs: armor shrinks it, a dodge skips it.
 */
function healthPerHit(f: Fighter, rules: FightRules): number {
  return rules.healthPerHit * (1 - f.armor) * (1 - f.dodge)
}

function phaseAt(f: Fighter, t: number, s: Scenario, rules: FightRules, start: number): Phase {
  if (s.pill === 'none') {
    return 'none'
  }

  if (f.buffEndsAt && t < f.buffEndsAt) {
    return 'buff'
  }

  const debuffEnd = f.debuffEndsAt ?? (f.buffEndsAt ? f.buffEndsAt + rules.pill.debuffHours * HOUR_MS : null)
  if (debuffEnd && t < debuffEnd) {
    return 'debuff'
  }

  if (s.pill === 'as-is') {
    return 'none'
  }

  // A new pill the moment the last debuff ends, or right away when clean.
  const cycle = (rules.pill.buffHours + rules.pill.debuffHours) * HOUR_MS
  const into = (t - Math.max(debuffEnd ?? start, start)) % cycle

  return into < rules.pill.buffHours * HOUR_MS ? 'buff' : 'debuff'
}

export const STEP_MINUTES = 15

/**
 * Running damage total at the end of each step from `start`, if the member
 * hits with every point of health they get: their stored health and hunger
 * first, then regen as it comes.
 */
export function memberPotential(f: Fighter, s: Scenario, rules: FightRules, start: number, hours: number): number[] {
  const stepHours = STEP_MINUTES / 60
  const sinceCapture = Math.max(0, (start - f.capturedAt) / HOUR_MS)
  const food = (rules.foods[s.food] ?? 0) * f.healthMax
  const cost = healthPerHit(f, rules)

  let health = s.full ? f.healthMax : Math.min(f.healthMax, f.health + f.healthRegen * sinceCapture)
  let hunger = s.full ? f.hungerMax : Math.min(f.hungerMax, f.hunger + f.hungerRegen * sinceCapture)
  let total = 0
  const out: number[] = []
  for (let i = 0; i < hours / stepHours; i++) {
    const t = start + i * stepHours * HOUR_MS
    total += ((health + hunger * food) / cost) * damagePerHit(f, s, rules, phaseAt(f, t, s, rules, start))
    out.push(total)

    const help = i % (HELP_EVERY_HOURS / stepHours) === 0 ? HELP_HEALTH : 0
    health = Math.min(f.healthMax, f.healthRegen * stepHours + help)
    hunger = Math.min(f.hungerMax, f.hungerRegen * stepHours)
  }

  return out
}

/**
 * A running total's value after `hours`.
 */
export function totalAfter(running: number[], hours: number): number {
  return running[Math.min(running.length, Math.round((hours * 60) / STEP_MINUTES)) - 1] ?? 0
}
