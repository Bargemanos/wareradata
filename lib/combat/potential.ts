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
 * `max` has everyone pill whenever they can, `as-is` keeps today's pills.
 */
export const PILL_PLANS = ['max', 'as-is', 'none'] as const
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
 * The health and hunger a member starts the forecast with: their last-read
 * bars plus the regen since, or full bars when planning ahead.
 */
export function startingBars(f: Fighter, s: Scenario, start: number): { health: number, hunger: number } {
  if (s.full) {
    return { health: f.healthMax, hunger: f.hungerMax }
  }

  const sinceRead = Math.max(0, (start - f.capturedAt) / HOUR_MS)

  return {
    health: Math.min(f.healthMax, f.health + f.healthRegen * sinceRead),
    hunger: Math.min(f.hungerMax, f.hunger + f.hungerRegen * sinceRead),
  }
}

/**
 * Running damage total at `start` and after each step, if the member hits with
 * every point of health they get: their stored health and hunger right away,
 * then regen as it comes in.
 */
export function memberPotential(f: Fighter, s: Scenario, rules: FightRules, start: number, hours: number): number[] {
  const stepHours = STEP_MINUTES / 60
  const food = (rules.foods[s.food] ?? 0) * f.healthMax
  const cost = healthPerHit(f, rules)

  let { health, hunger } = startingBars(f, s, start)
  let total = 0
  const out: number[] = []
  for (let i = 0; i <= hours / stepHours; i++) {
    // A step's regen is hit as it comes in, so around the step's middle.
    const t = start + Math.max(0, i - 0.5) * stepHours * HOUR_MS
    total += ((health + hunger * food) / cost) * damagePerHit(f, s, rules, phaseAt(f, t, s, rules, start))
    out.push(total)

    const help = i % (HELP_EVERY_HOURS / stepHours) === 0 ? HELP_HEALTH : 0
    health = Math.min(f.healthMax, f.healthRegen * stepHours + help)
    hunger = Math.min(f.hungerMax, f.hungerRegen * stepHours)
  }

  return out
}

/**
 * A running total's value `hours` from its start; 0 is what can be hit now.
 */
export function totalAfter(running: number[], hours: number): number {
  return running[Math.min(running.length - 1, Math.round((hours * 60) / STEP_MINUTES))] ?? 0
}
