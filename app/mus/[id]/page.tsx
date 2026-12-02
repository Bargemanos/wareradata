import type { Metadata } from 'next'

import type { RankMapGroup } from '@/components/detail/rank-map/rank-map'
import type { MURow } from '@/lib/rows'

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
import { ForecastSidebarSection, MuForecast } from '@/components/mu/mu-forecast'
import { MUSidebar } from '@/components/mu/mu-sidebar'
import { getSnapshot } from '@/lib/cache/memory'
import { loadUsersByIds } from '@/lib/cache/users-store'
import { fighterFromUser } from '@/lib/combat/forecast'
import { pageMetadata } from '@/lib/metadata'
import { groupMembers } from '@/lib/rows'

import { requestMuRefresh } from './actions'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ vs?: string }>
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

export default async function MUDetailPage({ params, searchParams }: PageProps) {
  await connection()
  const { id } = await params
  const { vs } = await searchParams
  const result = await getMU(id)
  if (!result) {
    notFound()
  }

  const { mu, mus, members } = result
  const { users, battles } = await getSnapshot()
  const rivalMu = mus.find(m => m.id === vs)
    ?? mus.filter(m => m.id !== mu.id && m.countryCode === mu.countryCode).sort((a, b) => (b.weeklyDamage ?? 0) - (a.weeklyDamage ?? 0))[0]
  const rivalIds = users.filter(u => u.muId === rivalMu?.id).map(u => u.id)
  const raw = await loadUsersByIds(new Set([...members.rows.map(m => m.id), ...rivalIds]))
  const toFighters = (ids: string[]) => ids.map(i => raw.get(i)).filter(u => u !== undefined)
    .map(u => fighterFromUser(u, Date.now())).filter(f => f !== null)
  const fighters = toFighters(members.rows.map(m => m.id))
  const rival = rivalMu ? { id: rivalMu.id, name: rivalMu.name, fighters: toFighters(rivalIds) } : null
  const fronts = battles
    .filter(b => b.isActive && (b.attackerCode === mu.countryCode || b.defenderCode === mu.countryCode))
    .map((b) => {
      const ours = b.attackerCode === mu.countryCode ? 'attacker' : 'defender'

      return {
        id: b.id,
        region: b.regionName,
        us: ours === 'attacker' ? b.attackerName : b.defenderName,
        them: ours === 'attacker' ? b.defenderName : b.attackerName,
        ourDamage: ours === 'attacker' ? b.roundAttackerDamage : b.roundDefenderDamage,
        theirDamage: ours === 'attacker' ? b.roundDefenderDamage : b.roundAttackerDamage,
      }
    })

  return (
    <DetailLayout
      sidebar={(
        <MUSidebar
          mu={mu}
          refresh={<RefreshButton id={mu.id} action={requestMuRefresh} lastRefreshedAt={mu.lastRefreshedAt} />}
        >
          <ForecastSidebarSection fighters={fighters} />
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
        extraTab={{ id: 'forecast', label: 'Forecast', icon: <TrendingUp />, content: <MuForecast fighters={fighters} rival={rival} fronts={fronts} /> }}
      />
    </DetailLayout>
  )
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
