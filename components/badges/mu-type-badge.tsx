import type { MuType } from '@/lib/rows'

import { mdiFlag, mdiShield, mdiSkullCrossbones } from '@mdi/js'

import { BADGE } from '@/components/badges/tone'
import { Badge } from '@/components/ui/badge'

/**
 * Labels, icons and tints follow the game's own type badges.
 */
const MU_TYPE_META: Record<MuType, { label: string, className: string, icon: string }> = {
  stateArmy: { label: 'State Army', className: BADGE.blue, icon: mdiFlag },
  privateMercenary: { label: 'Private Mercenary', className: BADGE.gold, icon: mdiSkullCrossbones },
  paramilitary: { label: 'Paramilitary', className: BADGE.grey, icon: mdiShield },
}

/**
 * An MU's chosen type, tinted per type.
 */
export function MuTypeBadge({ type }: { type: MuType }) {
  const { label, className, icon } = MU_TYPE_META[type]

  return (
    <Badge className={className}>
      <svg viewBox="0 0 24 24" aria-hidden className="size-3.5 shrink-0">
        <path d={icon} fill="currentColor" />
      </svg>
      {label}
    </Badge>
  )
}
