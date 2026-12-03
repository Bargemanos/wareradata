import type { FightRules, Scenario } from '@/lib/combat/potential'

import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from 'nuqs'

import { PILL_PLANS } from '@/lib/combat/potential'

/**
 * The food that heals most, what serious fighters eat.
 */
function bestFood(rules: FightRules): string {
  return Object.keys(rules.foods).toSorted((left, right) => rules.foods[right] - rules.foods[left])[0] ?? ''
}

/**
 * The scenario lives in the URL so a link shares it; unknown food or ammo
 * codes fall back to the defaults.
 */
export function useScenario(rules: FightRules) {
  const [query, setScenario] = useQueryStates({
    bonus: parseAsInteger.withDefault(rules.defaults.bonus),
    food: parseAsString.withDefault(''),
    ammo: parseAsString.withDefault('equipped'),
    pill: parseAsStringLiteral(PILL_PLANS).withDefault(rules.defaults.pill),
    full: parseAsBoolean.withDefault(false),

    // Members left out by hand, say because they're away.
    out: parseAsArrayOf(parseAsString).withDefault([]),
  })

  const scenario = {
    ...query,
    food: query.food in rules.foods ? query.food : bestFood(rules),
    ammo: query.ammo in rules.ammo ? query.ammo : 'equipped',
  } satisfies Scenario

  return [scenario, setScenario] as const
}
