import type { RankingTier } from '@/lib/warera/api'

import { Gem } from 'lucide-react'
import { TierBadge } from '@/components/badges/tier-badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

// MOCK switch: now | text | kicker | fact | gem
export const TIER_MOCK = (process.env.NEXT_PUBLIC_TIER_MOCK ?? 'factpill') as string

export const tierText: Record<RankingTier, string> = {
  bronze: 'text-orange',
  silver: 'text-grey',
  gold: 'text-gold',
  platinum: 'text-teal',
  diamond: 'text-blue',
  master: 'text-purple',
}

export interface SidebarTierInfo {
  tier: RankingTier | null
  measure: string
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function SidebarTierBesideName({ tier, measure }: SidebarTierInfo) {
  if (!tier) return null
  if (TIER_MOCK === 'now') return <TierBadge tier={tier} />
  if (TIER_MOCK === 'text') {
    return <span className={`text-xs font-semibold tracking-wider uppercase ${tierText[tier]}`}>{tier}</span>
  }
  if (TIER_MOCK === 'gem') {
    return (
      <Tooltip>
        <TooltipTrigger render={<span className={`inline-flex cursor-default ${tierText[tier]}`} />}>
          <Gem className="size-4" />
        </TooltipTrigger>
        <TooltipContent side="top">{cap(tier)} {measure} tier</TooltipContent>
      </Tooltip>
    )
  }
  return null
}

export function SidebarTierKicker({ tier, measure }: SidebarTierInfo) {
  if (!tier || TIER_MOCK !== 'kicker') return null
  return (
    <p className="text-muted-foreground -mt-1 text-sm">
      <span className={`font-medium ${tierText[tier]}`}>{cap(tier)}</span> {measure} tier
    </p>
  )
}
