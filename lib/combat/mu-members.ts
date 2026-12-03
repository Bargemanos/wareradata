import type { Fighter } from '@/lib/combat/potential'
import type { UserRow } from '@/lib/rows'

import { getSnapshot } from '@/lib/cache/memory'
import { DAY_MS, isOlderThan, parseIso } from '@/lib/format'

export type MemberUser = Pick<
  UserRow,
  | 'id'
  | 'username'
  | 'avatarUrl'
  | 'colorScheme'
  | 'countryCode'
  | 'buffStatus'
  | 'buffEndsAt'
  | 'lastConnectionAt'
  | 'combatMode'
>

export interface PotentialMember {
  user: MemberUser
  fighter: Fighter

  /**
   * False when the game counts them as inactive.
   */
  active: boolean

  /**
   * When the next skill reset is allowed; null when unknown.
   */
  skillResetReadyAt: string | null
}

/**
 * The members with their fight stats, for the damage potential. Inactive
 * members come along flagged.
 */
export async function loadPotentialMembers(rows: UserRow[]) {
  const { fighters, fightRules, gameConfig } = await getSnapshot()
  const inactiveDays = gameConfig.user?.isInactiveAfterDays ?? 3
  const resetCooldownDays = gameConfig.user?.resetSkillDaysCooldown
  const members = rows.flatMap((member): PotentialMember[] => {
    const fighter = fighters.get(member.id)
    const { id, username, avatarUrl, colorScheme, countryCode, buffStatus, buffEndsAt } = member
    const { lastConnectionAt, combatMode, skillsResetAt } = member
    const user = {
      id,
      username,
      avatarUrl,
      colorScheme,
      countryCode,
      buffStatus,
      buffEndsAt,
      lastConnectionAt,
      combatMode,
    }

    const active = !isOlderThan(lastConnectionAt, inactiveDays * DAY_MS)
    const resetAt = parseIso(skillsResetAt)
    const skillResetReadyAt = resetAt && resetCooldownDays != null
      ? new Date(resetAt + resetCooldownDays * DAY_MS).toISOString()
      : null

    return fighter ? [{ fighter, user, active, skillResetReadyAt }] : []
  })

  return { members, rules: fightRules, inactiveDays }
}
