import type { Metadata } from 'next'

import type { RankMapGroup } from '@/components/detail/rank-map/rank-map'
import type { AllianceRow } from '@/lib/rows'

import { Flag } from 'lucide-react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'

import { AllianceSidebar } from '@/components/alliance/alliance-sidebar'
import { DetailLayout } from '@/components/detail/detail-sidebar'
import { MembersSection } from '@/components/detail/members-section'
import { peersOf } from '@/components/detail/rank-map/peers'
import {
  decimalRankRow,
  GROUP_COLOR,
  pointsGroup,
  premiumGroup,
  rankRow,
  wealthPartRows,
} from '@/components/detail/rank-map/rank-row'
import { getSnapshot } from '@/lib/cache/memory'
import { detailHref, idFromParam } from '@/lib/detail-href'
import { pageMetadata } from '@/lib/metadata'
import { groupMembers } from '@/lib/rows'

import { MembersTable } from './members-table'

interface PageProps {
  params: Promise<{ id: string }>
}

/**
 * Loads the alliance and everything its page renders. Wrapped in React `cache` so
 * `generateMetadata` and the page share one load per request.
 */
const getAlliance = cache(async (id: string) => {
  const { alliances, users, strategicBonuses } = await getSnapshot()
  const alliance = alliances.find(a => a.id === id)
  if (!alliance) {
    return null
  }

  // Citizens of all member countries, the alliance-wide equivalent of the
  // country page's citizens tab.
  const memberCodes = alliance.members.map(m => m.code).filter((code): code is string => code !== null)
  const citizens = groupMembers(users, u => u.countryCode !== null && memberCodes.includes(u.countryCode))

  // The user's filter on the citizens table is applied within this scope, so a
  // search can never widen past the alliance's member countries.
  const citizensFilter = `(${memberCodes.map(code => `countryCode:${code}`).join(' OR ')})`

  const strategicBonus = strategicBonuses.byAlliance[id] ?? null

  return { alliance, alliances, citizens, citizensFilter, strategicBonus }
})

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const id = idFromParam((await params).id)
  const result = await getAlliance(id)
  if (!result) {
    return { title: 'Alliance not found' }
  }

  return pageMetadata({
    title: result.alliance.name,
    description: `WarEra.io alliance stats for ${result.alliance.name}: member countries, strength and wealth.`,
    path: detailHref('alliance', id, result.alliance.name),
    image: `/og/alliances/${id}`,
  })
}

export default async function AllianceDetailPage({ params }: PageProps) {
  await connection()
  const id = idFromParam((await params).id)
  const result = await getAlliance(id)
  if (!result) {
    notFound()
  }

  const { alliance: a, alliances, citizens, citizensFilter, strategicBonus } = result

  return (
    <DetailLayout
      sidebar={<AllianceSidebar alliance={a} citizenCount={citizens.rows.length} strategicBonus={strategicBonus} />}
    >
      <MembersSection
        members={citizens}
        noun="citizen"
        name={a.name}
        total={alliances.length}
        unit="alliances"
        groups={rankGroups(a)}
        peers={peersOf(a, alliances, rankGroups)}
        baseFilter={citizensFilter}
        extraTab={{ id: 'countries', label: 'Countries', icon: <Flag />, content: <MembersTable alliance={a} /> }}
      />
    </DetailLayout>
  )
}

/**
 * Every ranked stat, grouped by what it says about the alliance.
 */
function rankGroups(a: AllianceRow): RankMapGroup[] {
  return [
    pointsGroup(a, 'Per citizen'),
    {
      title: 'Combat',
      color: GROUP_COLOR.combat,
      rows: [
        rankRow('Damage', a.damage, a.damageRank, { compact: true, stat: 'damage' }),
        rankRow('Weekly damage', a.weeklyDamage, a.weeklyDamageRank, { compact: true, stat: 'weeklyDamage' }),
        rankRow('Per citizen', a.weeklyDamagePerCitizen, a.weeklyDamagePerCitizenRank, {
          compact: true,
          stat: 'weeklyDamage',
        }),
        rankRow('Avg gear', a.avgGearScore, a.avgGearScoreRank, { stat: 'gearScore' }),
      ],
    },
    {
      title: 'Economy',
      color: GROUP_COLOR.economy,
      rows: [
        rankRow('Citizen wealth', a.citizenWealth, a.citizenWealthRank, { compact: true, stat: 'wealth' }),
        ...wealthPartRows(a),
      ],
    },
    {
      title: 'Society',
      color: GROUP_COLOR.society,
      rows: [
        decimalRankRow('Development', a.development, a.developmentRank),
        decimalRankRow('Core development', a.coreDevelopment, a.coreDevelopmentRank),
        decimalRankRow('Avg development', a.averageDevelopment, a.averageDevelopmentRank),
        rankRow('Population', a.population, a.populationRank),
      ],
    },
    premiumGroup(a),
  ]
}
