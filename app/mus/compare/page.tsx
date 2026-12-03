import type { Metadata } from 'next'

import { connection } from 'next/server'

import { NoDataPage } from '@/components/layout/no-data-page'
import { PageShell } from '@/components/layout/page-shell'
import { MuCompare } from '@/components/mu/mu-compare'
import { getSnapshot } from '@/lib/cache/memory'
import { loadPotentialMembers } from '@/lib/combat/mu-members'
import { pageMetadata } from '@/lib/metadata'
import { optionalColumns } from '@/lib/mu-compare-config'
import { loadCompareParams } from '@/lib/mu-compare-params'
import { groupMembers } from '@/lib/rows'

/**
 * Two, so the comparison reads at a glance.
 */
const MAX_COMPARED = 2

export const metadata: Metadata = pageMetadata({
  title: 'Compare MUs',
  description: 'Two WarEra.io military units side by side: how much damage their members can still deal.',
  path: '/mus/compare',
})

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function CompareMUsPage({ searchParams }: PageProps) {
  await connection()
  const { mus, users, fightRules } = await getSnapshot()
  if (!mus.length) {
    return <NoDataPage />
  }

  const { mu } = await loadCompareParams(searchParams)
  const ids = [...new Set(mu)].slice(0, MAX_COMPARED)
  const found = ids.flatMap(id => mus.find(candidate => candidate.id === id) ?? [])
  const loaded = await Promise.all(found.map((row) => {
    return loadPotentialMembers(groupMembers(users, user => user.muId === row.id).rows)
  }))

  const units = found.map(({ id, name, countryCode, memberCount, lastRefreshedAt }, index) => ({
    mu: { id, name, countryCode, memberCount, lastRefreshedAt },
    members: loaded[index].members,
  }))

  return (
    <PageShell
      title="Compare MUs"
      subtitle={`Pick up to ${MAX_COMPARED} military units to see how much damage their active members can still deal.`}
    >
      <MuCompare
        units={units}
        rules={fightRules}
        start={Date.now()}
        inactiveDays={loaded[0]?.inactiveDays ?? 0}
        optionalColumns={optionalColumns()}
        full={units.length >= MAX_COMPARED}
      />
    </PageShell>
  )
}
