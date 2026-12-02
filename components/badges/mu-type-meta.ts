import type { MuType } from '@/lib/rows'

import { mdiFlag, mdiShield, mdiSkullCrossbones } from '@mdi/js'

import { BADGE } from '@/components/badges/tone'

/**
 * Labels, icons and tints follow the game's own type badges.
 */
export const MU_TYPE_META: Record<MuType, { label: string, className: string, icon: string }> = {
  stateArmy: { label: 'State Army', className: BADGE.blue, icon: mdiFlag },
  privateMercenary: { label: 'Private Mercenary', className: BADGE.gold, icon: mdiSkullCrossbones },
  paramilitary: { label: 'Paramilitary', className: BADGE.grey, icon: mdiShield },
}

export const MU_TYPES = Object.keys(MU_TYPE_META) as MuType[]
