import type { SearchHit } from '@/lib/search'

import { useEffect, useEffectEvent, useState } from 'react'

/**
 * Search hits for a query, fetched after a short pause in typing. `hits` stays
 * null until a result arrives; `onHits` runs each time one does.
 */
export function useSearchHits(query: string, onHits?: () => void) {
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const trimmed = query.trim()
  const searchable = trimmed.length >= 2
  const hitsArrived = useEffectEvent(() => onHits?.())

  useEffect(() => {
    if (!searchable) {
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        setHits(await res.json())
        hitsArrived()
      } catch {
      }
    }, 120)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [searchable, trimmed])

  return { hits, searchable }
}
