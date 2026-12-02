import type { Metadata } from 'next'

import type { RankMapGroup } from '@/components/detail/rank-map/rank-map'
import type { MURow, UserRow } from '@/lib/rows'

import { TrendingUp } from 'lucide-react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'

import { DetailLayout } from '@/components/detail/detail-sidebar'
import { MembersSection } from '@/components/detail/members-section'
import {
  GROUP_COLOR,
  pointsGroup,
  premiumGroup,
  rankRow,
  wealthPartRows,
} from '@/components/detail/rank-map/rank-row'
import { RefreshButton } from '@/components/detail/refresh-button'
import { DamagePotential, DamagePotentialSection } from '@/components/mu/damage-potential'
import { MUSidebar } from '@/components/mu/mu-sidebar'
import { getSnapshot } from '@/lib/cache/memory'
import { DAY_MS, isOlderThan } from '@/lib/format'
import { pageMetadata } from '@/lib/metadata'
import { groupMembers } from '@/lib/rows'

import { requestMuRefresh } from './actions'

interface PageProps {
  params: Promise<{ id: string }>
}

/**
 * Loads the MU and everything its page renders. Wrapped in React `cache` so
 * `generateMetadata` and the page share one load per request.
 */
const getMU = cache(async (id: string) => {
  const { mus, users } = await getSnapshot()
  const mu = mus.find(m => m.id === id)
  if (!mu) {
    return null
  }

  return { mu, mus, members: groupMembers(users, u => u.muId === id) }
})

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const result = await getMU(id)
  if (!result) {
    return { title: 'MU not found' }
  }

  const { mu } = result
  const from = mu.countryName ? ` from ${mu.countryName}` : ''

  return pageMetadata({
    title: mu.name,
    description: `WarEra.io military unit${from} with ${mu.memberCount} members: points, damage, gear and member stats.`,
    path: `/mus/${id}`,
    image: `/og/mus/${id}`,
  })
}

export default async function MUDetailPage({ params }: PageProps) {
  await connection()
  const { id } = await params
  const result = await getMU(id)
  if (!result) {
    notFound()
  }

  const { mu, mus, members } = result
  const potential = { ...await damagePotential(members.rows), start: Date.now() }

  return (
    <DetailLayout
      sidebar={(
        <MUSidebar
          mu={mu}
          refresh={<RefreshButton id={mu.id} action={requestMuRefresh} lastRefreshedAt={mu.lastRefreshedAt} />}
        >
          <DamagePotentialSection {...potential} />
        </MUSidebar>
      )}
    >
      <MembersSection
        members={members}
        noun="member"
        name={mu.name}
        total={mus.length}
        unit="MUs"
        groups={rankGroups(mu)}
        peers={{
          selfId: mu.id,
          all: mus.map(m => ({ id: m.id, name: m.name, code: m.countryCode, groups: rankGroups(m) })),
        }}
        baseFilter={`muId:${mu.id}`}
        omitColumns={['muName']}
        extraTab={{
          id: 'potential',
          label: 'Potential',
          icon: <TrendingUp />,
          content: <DamagePotential {...potential} />,
        }}
      />
    </DetailLayout>
  )
}

/**
 * The active members with their fight stats, for the damage potential. Members
 * the game counts as inactive are left out: their full bars would inflate it.
 */
async function damagePotential(rows: UserRow[]) {
  const { fighters, fightRules, gameConfig } = await getSnapshot()
  const inactiveDays = gameConfig.user?.isInactiveAfterDays ?? 3
  const active = rows.filter(u => !isOlderThan(u.lastConnectionAt, inactiveDays * DAY_MS))
  const members = active.flatMap((u) => {
    const fighter = fighters.get(u.id)

    return fighter
      ? [{
          fighter,
          user: {
            id: u.id,
            username: u.username,
            avatarUrl: u.avatarUrl,
            colorScheme: u.colorScheme,
            countryCode: u.countryCode,
            buffStatus: u.buffStatus,
            buffEndsAt: u.buffEndsAt,
            health: u.health,
            hunger: u.hunger,
          },
        }]
      : []
  })

  return {
    members,
    rules: fightRules,
    inactive: { members: rows.length - active.length, days: inactiveDays },
  }
}

/**
 * Every ranked stat, grouped by what it says about the MU.
 */
function rankGroups(mu: MURow): RankMapGroup[] {
  return [
    pointsGroup(mu, 'Per member'),
    {
      title: 'Combat',
      color: GROUP_COLOR.combat,
      rows: [
        rankRow('Damage', mu.damage, mu.damageRank, { compact: true, stat: 'damage' }),
        rankRow('Weekly damage', mu.weeklyDamage, mu.weeklyDamageRank, { compact: true, stat: 'weeklyDamage' }),
        rankRow('Avg gear', mu.avgGearScore, mu.avgGearScoreRank, { stat: 'gearScore' }),
        rankRow('Terrain', mu.terrain, mu.terrainRank, { stat: 'terrain' }),
        rankRow('Bounty', mu.bounty, mu.bountyRank, { compact: true, stat: 'bounty' }),
      ],
    },
    {
      title: 'Economy',
      color: GROUP_COLOR.economy,
      rows: [
        rankRow('MU wealth', mu.wealth, mu.wealthRank, { compact: true }),
        rankRow('Member wealth', mu.memberWealth, mu.memberWealthRank, { compact: true, stat: 'wealth' }),
        ...wealthPartRows(mu),
        rankRow('Invested', mu.investedMoney, mu.investedMoneyRank, { compact: true }),
      ],
    },
    {
      title: 'Society',
      color: GROUP_COLOR.society,
      rows: [
        rankRow('Members', mu.memberCount, mu.memberCountRank),
        rankRow('Avg level', mu.avgLevel, mu.avgLevelRank, { stat: 'level' }),
        rankRow('Reputation', mu.reputation, mu.reputationRank),
        rankRow('Headquarters', mu.headquartersLevel, mu.headquartersLevelRank),
        rankRow('Dormitories', mu.dormitoriesLevel, mu.dormitoriesLevelRank),
      ],
    },
    premiumGroup(mu),
  ]
}
