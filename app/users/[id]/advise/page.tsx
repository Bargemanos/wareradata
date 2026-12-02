import type { Metadata } from 'next'

import { notFound } from 'next/navigation'
import { connection } from 'next/server'

import { AdviseList } from '@/components/advise/advise-list'
import { ItemCatalog } from '@/components/item-catalog'
import { PageMain } from '@/components/layout/page-main'
import { buildAdvice } from '@/lib/advisor/build'
import { advisorInputFromData } from '@/lib/advisor/input'
import { getSnapshot } from '@/lib/cache/memory'
import { idFromParam } from '@/lib/detail-href'

import { getAdviceData, getItemPrices } from '@/lib/warera/api'

export const metadata: Metadata = {
  title: 'Advise',
  robots: { index: false, follow: false },
}

interface PageProps {
  params: Promise<{ id: string }>
}

/**
 * A player's best next actions, kept narrower than the site so rows stay readable.
 */
export default async function AdvisePage({ params }: PageProps) {
  await connection()
  const id = idFromParam((await params).id)
  const [data, { gameConfig }, prices] = await Promise.all([getAdviceData(id), getSnapshot(), getItemPrices()])
  if (!data) {
    notFound()
  }

  return (
    <PageMain width="medium" className="space-y-6">
      <ItemCatalog>
        <AdviseList
          result={buildAdvice(advisorInputFromData(data, gameConfig, prices))}
          user={{ id, name: data.user.username }}
        />
      </ItemCatalog>
    </PageMain>
  )
}
