import { connection } from 'next/server'

import { RelativeTime } from '@/components/relative-time'
import { getSnapshot } from '@/lib/cache/memory'
import { HOUR_MS, isOlderThan } from '@/lib/format'

/**
 * A main cycle takes about an hour, so this means a couple of missed cycles.
 */
const STALE_AFTER_MS = 3 * HOUR_MS

/**
 * Reads the snapshot per request, so it must render inside a Suspense boundary.
 */
export async function DataFreshness() {
  await connection()
  const { scrapedAt } = await getSnapshot()
  if (!scrapedAt) {
    return <span>Waiting for the first data update</span>
  }

  const stale = isOlderThan(scrapedAt, STALE_AFTER_MS)

  return (
    <span className={stale ? 'text-orange' : undefined}>
      Data updated
      {' '}
      <RelativeTime iso={scrapedAt} />
      {stale && ', the 🐹 may be napping'}
    </span>
  )
}
