import type { ReactNode } from 'react'
import type { MURow } from '@/lib/rows'

import { Avatar } from '@/components/avatar'
import { MuTypeBadge } from '@/components/badges/mu-type-badge'
import { TierBadge } from '@/components/badges/tier-badge'
import { CountryCell } from '@/components/cells/country-cell'
import { LeaderCell } from '@/components/cells/leader-cell'
import { ConditionSection } from '@/components/detail/condition-section'
import { DetailSidebar, Fact, SidebarIdentity } from '@/components/detail/detail-sidebar'
import { emblemRing } from '@/components/detail/emblem-ring'
import { formatDate, formatNumber } from '@/lib/format'

interface Props {
  mu: MURow
  refresh: ReactNode

  /**
   * Sections after the members' condition.
   */
  children?: ReactNode
}

/**
 * The MU page's left column: who the MU is, then its members' condition.
 * Everything ranked lives in the rank map instead.
 */
export function MUSidebar({ mu, refresh, children }: Props) {
  return (
    <DetailSidebar
      // MUs have no colour scheme, so a neutral wash stands in for the profile's.
      wash="var(--muted)"
      avatar={<Avatar src={mu.avatarUrl} name={mu.name} size={88} style={{ boxShadow: emblemRing() }} />}
      refresh={refresh}
    >
      <SidebarIdentity
        name={mu.name}
        kind="mu"
        id={mu.id}
      >
        <Fact label="Damage tier"><TierBadge tier={mu.damageTier} /></Fact>
        <Fact label="Type"><MuTypeBadge type={mu.type} /></Fact>
        {mu.sponsorCountryId && (
          <Fact label="Sponsor">
            <CountryCell
              countryCode={mu.sponsorCountryCode}
              countryName={mu.sponsorCountryName}
              countryId={mu.sponsorCountryId}
            />
          </Fact>
        )}
        {mu.typeLockedUntil && <Fact label="Type locked until">{formatDate(mu.typeLockedUntil)}</Fact>}
        <Fact label="Country">
          <CountryCell countryCode={mu.countryCode} countryName={mu.countryName} countryId={mu.countryId} />
        </Fact>
        <Fact label="Region">{mu.regionName}</Fact>
        <Fact label="Leader">{mu.leaderName && <LeaderCell leader={mu} />}</Fact>
        <Fact label="Members">{formatNumber(mu.memberCount)}</Fact>
        <Fact label="Headquarters">{level(mu.headquartersLevel)}</Fact>
        <Fact label="Dormitories">{level(mu.dormitoriesLevel)}</Fact>
      </SidebarIdentity>

      <ConditionSection
        title="Members"
        buffMix={mu.buffMix}
        health={mu.avgHealth}
        hunger={mu.avgHunger}
        warShare={mu.avgWarShare}
      />
      {children}
    </DetailSidebar>
  )
}

function level(value: number | null) {
  return value != null && `Level ${value}`
}
