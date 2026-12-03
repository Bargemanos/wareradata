import type { GameConfig, User } from '@/lib/warera/api'

import { HOUR_MS, parseIso } from '@/lib/format'
import { deriveGearLookup } from '@/lib/gear/score'

/**
 * `max` has everyone pill whenever they can, `as-is` keeps today's pills.
 */
export const PILL_PLANS = ['max', 'as-is', 'none'] as const
export type PillPlan = typeof PILL_PLANS[number]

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

  /**
   * Where a forecast starts before the viewer changes anything; the owner sets
   * them in the environment.
   */
  defaults: { bonus: number, pill: PillPlan }
}

export const MAX_BONUS = 135

type Env = Record<string, string | undefined>

/**
 * `MU_PREDICTION_BONUS` and `MU_PREDICTION_PILL` set the forecast's starting
 * battle bonus and pill plan. 50 is a typical battle's bonus.
 */
export function predictionDefaults(
  env: Env = process.env,
): FightRules['defaults'] {
  const bonus = Number.parseInt(env.MU_PREDICTION_BONUS ?? '', 10)
  const pill = PILL_PLANS.find(plan => plan === env.MU_PREDICTION_PILL)

  return {
    bonus: Number.isNaN(bonus) ? 50 : Math.min(MAX_BONUS, Math.max(0, bonus)),
    pill: pill ?? 'max',
  }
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

export function deriveFightRules(config: GameConfig, env: Env = process.env): FightRules {
  const items = Object.entries((config.items ?? {}) as unknown as Record<string, ConfigItem>)
  const pill = items.find(([, item]) => item.flatStats?.buffDurationHours)?.[1].flatStats

  return {
    healthPerHit: config.battle?.healthCost ?? 10,
    pill: {
      attack: (pill?.percentAttack ?? 0) / 100,
      buffHours: pill?.buffDurationHours ?? 0,
      debuffHours: pill?.debuffDurationHours ?? 0,
    },
    foods: Object.fromEntries(items.flatMap(([code, item]) => {
      const healPercent = item.flatStats?.healthRegenPercent

      return healPercent ? [[code, healPercent / 100]] : []
    })),
    ammo: deriveGearLookup(config).ammoBonusByCode,
    defaults: predictionDefaults(env),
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
  readAt: number
}

export function fighterFromUser(user: User, fallbackReadAt: number): Fighter | null {
  const skills = user.skills
  if (!skills) {
    return null
  }

  const fraction = (percent: number | undefined) => Math.min(100, percent ?? 0) / 100
  const { attack, health, hunger } = skills

  return {
    attack: (attack.value + (attack.weapon ?? 0) + (attack.overflow ?? 0)) * (1 + attack.militaryRankPercent / 100),
    ammoPercent: attack.ammoPercent,
    precision: fraction(skills.precision.total),
    critChance: fraction(skills.criticalChance.total),
    critDamage: skills.criticalDamages.total / 100,
    armor: fraction(skills.armor.totalAfterSoftCap),
    dodge: fraction(skills.dodge.totalAfterSoftCap),
    health: health.currentBarValue,
    healthMax: health.total,
    healthRegen: health.hourlyBarRegen,
    hunger: hunger.currentBarValue,
    hungerMax: hunger.total,
    hungerRegen: hunger.hourlyBarRegen,
    buffEndsAt: parseIso(user.buffs?.buffEndAt),
    debuffEndsAt: parseIso(user.buffs?.debuffEndAt),
    readAt: parseIso(user.lastRefreshedAt) ?? fallbackReadAt,
  }
}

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

/**
 * Average damage of one hit before the pill: misses do half and can't crit.
 */
function hitDamage(fighter: Fighter, scenario: Scenario, rules: FightRules): number {
  const ammoPercent = scenario.ammo === 'equipped' ? fighter.ammoPercent : rules.ammo[scenario.ammo] ?? 0
  const attack = fighter.attack * (1 + ammoPercent / 100) * (1 + scenario.bonus / 100)
  const { precision, critChance, critDamage } = fighter

  return attack * (precision * (1 + critChance * critDamage) + (1 - precision) * 0.5)
}

/**
 * Average health one hit costs: armor shrinks it, a dodge skips it.
 */
function hitCost(fighter: Fighter, rules: FightRules): number {
  return rules.healthPerHit * (1 - fighter.armor) * (1 - fighter.dodge)
}

/**
 * The pill's attack factor at a moment: up during its buff, down during the
 * debuff after it.
 */
function pillFactor(fighter: Fighter, scenario: Scenario, rules: FightRules, start: number, at: number): number {
  const { attack, buffHours, debuffHours } = rules.pill
  if (scenario.pill === 'none') {
    return 1
  }

  if (fighter.buffEndsAt && at < fighter.buffEndsAt) {
    return 1 + attack
  }

  const debuffEndsAt = fighter.debuffEndsAt ?? (fighter.buffEndsAt && fighter.buffEndsAt + debuffHours * HOUR_MS)
  if (debuffEndsAt && at < debuffEndsAt) {
    return 1 - attack
  }

  if (scenario.pill === 'as-is') {
    return 1
  }

  // A new pill the moment the last debuff ends, or right away when clean.
  const sincePill = (at - Math.max(debuffEndsAt ?? start, start)) % ((buffHours + debuffHours) * HOUR_MS)

  return sincePill < buffHours * HOUR_MS ? 1 + attack : 1 - attack
}

export const STEP_MINUTES = 15

/**
 * The hours ahead that forecast tables show, and how far the forecast runs.
 */
export const HORIZONS = [1, 2, 4, 8, 12, 24]
export const FORECAST_HOURS = HORIZONS.at(-1)!

/**
 * The health and hunger a member starts the forecast with: their last-read
 * bars plus the regen since, or full bars when planning ahead.
 */
export function startingBars(fighter: Fighter, scenario: Scenario, start: number): { health: number, hunger: number } {
  if (scenario.full) {
    return { health: fighter.healthMax, hunger: fighter.hungerMax }
  }

  const hoursSinceRead = Math.max(0, (start - fighter.readAt) / HOUR_MS)

  return {
    health: Math.min(fighter.healthMax, fighter.health + fighter.healthRegen * hoursSinceRead),
    hunger: Math.min(fighter.hungerMax, fighter.hunger + fighter.hungerRegen * hoursSinceRead),
  }
}

/**
 * Running damage total at `start` and after each step, if the member hits with
 * every point of health they get: their stored health and hunger right away,
 * then regen as it comes in.
 */
export function memberPotential(
  fighter: Fighter,
  scenario: Scenario,
  rules: FightRules,
  start: number,
  hours: number,
): number[] {
  const stepHours = STEP_MINUTES / 60
  const healthPerFood = (rules.foods[scenario.food] ?? 0) * fighter.healthMax
  const damage = hitDamage(fighter, scenario, rules)
  const cost = hitCost(fighter, rules)

  let { health, hunger } = startingBars(fighter, scenario, start)
  let total = 0
  const running: number[] = []
  for (let step = 0; step <= hours / stepHours; step++) {
    // A step's regen is hit as it comes in, so around the step's middle.
    const at = start + Math.max(0, step - 0.5) * stepHours * HOUR_MS
    total += ((health + hunger * healthPerFood) / cost) * damage * pillFactor(fighter, scenario, rules, start, at)
    running.push(total)

    const help = step % (HELP_EVERY_HOURS / stepHours) === 0 ? HELP_HEALTH : 0
    health = Math.min(fighter.healthMax, fighter.healthRegen * stepHours + help)
    hunger = Math.min(fighter.hungerMax, fighter.hungerRegen * stepHours)
  }

  return running
}

/**
 * A running total's value `hours` from its start; 0 is what can be hit now.
 */
export function totalAfter(running: number[], hours: number): number {
  return running[Math.min(running.length - 1, Math.round((hours * 60) / STEP_MINUTES))] ?? 0
}

/**
 * An MU's members through a scenario: each one's starting bars and running
 * total, and the running total of those that count. Inactive members (their
 * full bars would inflate it) and those in `out` are shown but never counted.
 */
export function muPotential<Member extends { fighter: Fighter, user: { id: string }, active: boolean }>(
  members: Member[],
  scenario: Scenario,
  rules: FightRules,
  start: number,
  hours: number,
  out: string[] = [],
) {
  const rows = members.map(member => ({
    ...member,
    bars: startingBars(member.fighter, scenario, start),
    running: memberPotential(member.fighter, scenario, rules, start, hours),
    counted: member.active && !out.includes(member.user.id),
  }))

  const counted = rows.filter(row => row.counted)
  const total = rows[0]?.running.map((_, step) => counted.reduce((sum, row) => sum + row.running[step], 0)) ?? []

  return { rows, countedMembers: counted.length, total }
}
