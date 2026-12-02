import type { GroupVitals } from '@/lib/rows'

import { buffSegments, COLOR, leanSegments } from '@/components/colors'
import { BarRow } from '@/components/detail/bar-row'
import { SidebarSection } from '@/components/detail/detail-sidebar'
import { SectionHeading } from '@/components/detail/section-heading'
import { VitalRows } from '@/components/detail/vital-rows'
import { formatCompact } from '@/lib/format'

/**
 * The members' buffs, vitals and war/eco lean as one sidebar section of an MU,
 * country or alliance.
 */
export function GroupCondition({ row, title }: { row: GroupVitals, title: string }) {
  const { buff, ready, debuff } = row.buffMix
  const warPct = row.avgWarShare == null ? null : Math.round(row.avgWarShare * 100)
  if (buff + ready + debuff === 0 && row.avgHealth == null && row.avgHunger == null && warPct == null) {
    return null
  }

  return (
    <SidebarSection>
      <SectionHeading title={title} aside={<span className="text-muted-foreground text-xs">average</span>} />
      <dl className="space-y-1.5">
        {buff + ready + debuff > 0 && (
          <BarRow
            label="Buffs"
            segments={buffSegments(row.buffMix)}
            value={(
              // Ready is the grey rest of the bar; its count runs to thousands in big groups.
              <span className="inline-flex gap-1.5">
                <span style={{ color: COLOR.green }}>{formatCompact(buff)}</span>
                <span style={{ color: COLOR.red }}>{formatCompact(debuff)}</span>
              </span>
            )}
          />
        )}
        <VitalRows health={row.avgHealth} hunger={row.avgHunger} />
        {warPct != null && <BarRow label="War/eco" segments={leanSegments(warPct)} value={`${warPct}%`} />}
      </dl>
    </SidebarSection>
  )
}
