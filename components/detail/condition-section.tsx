import type { BuffMix } from '@/lib/rows'

import { CombatModeBadge } from '@/components/badges/combat-mode-badge'
import { buffSegments, COLOR, leanSegments } from '@/components/colors'
import { BarRow } from '@/components/detail/bar-row'
import { SidebarSection } from '@/components/detail/detail-sidebar'
import { SectionHeading } from '@/components/detail/section-heading'
import { VitalRows } from '@/components/detail/vital-rows'
import { formatCompact } from '@/lib/format'
import { classifyWarShare } from '@/lib/skills/classify'

interface Props {
  title: string

  /**
   * Members by buff status, for a group; a player shows theirs as a badge.
   */
  buffMix?: BuffMix
  health: number | null
  hunger: number | null

  /**
   * War's share of war + eco skill points, 0–1.
   */
  warShare: number | null
}

/**
 * Buffs, health, hunger and war/eco lean as one sidebar section, for a player
 * or a group's member averages.
 */
export function ConditionSection({ title, buffMix, health, hunger, warShare }: Props) {
  const buffs = buffMix && buffMix.buff + buffMix.ready + buffMix.debuff > 0 ? buffMix : null
  const warPct = warShare == null ? null : Math.round(warShare * 100)
  if (!buffs && health == null && hunger == null && warPct == null) {
    return null
  }

  return (
    <SidebarSection>
      <SectionHeading title={title} aside={warPct != null && <CombatModeBadge mode={classifyWarShare(warShare)} />} />
      <dl className="space-y-1.5">
        {buffs && (
          <BarRow
            label="Buffs"
            segments={buffSegments(buffs)}
            value={(
              // Ready is the grey rest of the bar; its count runs to thousands in big groups.
              <span className="inline-flex gap-1.5">
                <span style={{ color: COLOR.green }}>{formatCompact(buffs.buff)}</span>
                <span style={{ color: COLOR.red }}>{formatCompact(buffs.debuff)}</span>
              </span>
            )}
          />
        )}
        <VitalRows health={health} hunger={hunger} />
        {warPct != null && <BarRow label="War/eco" segments={leanSegments(warPct)} value={`${warPct}%`} />}
      </dl>
    </SidebarSection>
  )
}
