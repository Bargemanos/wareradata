'use client'

import { useState } from 'react'

import { Avatar } from '@/components/avatar'
import { Flag } from '@/components/flag'
import { useSearchHits } from '@/components/layout/use-search-hits'
import { SearchInput } from '@/components/ui/search-input'

interface Props {
  /**
   * MUs already in the comparison, left out of the results.
   */
  picked: string[]
  onPick: (id: string) => void
}

/**
 * Finds an MU by name, through the same search as the nav.
 */
export function MuPicker({ picked, onPick }: Props) {
  const [query, setQuery] = useState('')
  const { hits, searchable } = useSearchHits(query)
  const mus = searchable ? (hits ?? []).filter(hit => hit.kind === 'mu' && !picked.includes(hit.id)) : []

  return (
    <div className="space-y-1">
      <SearchInput
        placeholder="Find an MU to compare…"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={event => setQuery(event.target.value)}
        onClear={() => setQuery('')}
        className="max-w-sm"
      />
      {mus.map(mu => (
        <button
          key={mu.id}
          type="button"
          onClick={() => {
            onPick(mu.id)
            setQuery('')
          }}
          className="hover:bg-accent flex min-h-11 w-full max-w-sm items-center gap-3 rounded-lg px-2 py-1.5 text-left"
        >
          <Avatar src={mu.avatarUrl} name={mu.name} size={28} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{mu.name}</span>
            <span className="text-muted-foreground block truncate text-xs">{mu.detail}</span>
          </span>
          <Flag code={mu.countryCode} />
        </button>
      ))}
    </div>
  )
}
