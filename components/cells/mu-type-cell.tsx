import type { MURow } from '@/lib/rows'

import { MuTypeBadge } from '@/components/badges/mu-type-badge'
import { CountryCell } from '@/components/cells/country-cell'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatDate } from '@/lib/format'

/**
 * An MU's type badge, with its sponsor and type lock on hover when it has either.
 */
export function MuTypeCell({ mu }: { mu: MURow }) {
  const badge = <MuTypeBadge type={mu.type} />
  if (!mu.sponsorCountryId && !mu.typeLockedUntil) {
    return badge
  }

  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>{badge}</TooltipTrigger>
      <TooltipContent className="max-w-64 space-y-1">
        {mu.sponsorCountryId && (
          <div className="flex items-center gap-1.5">
            <span className="text-neutral-400">Sponsor</span>
            <CountryCell
              countryCode={mu.sponsorCountryCode}
              countryName={mu.sponsorCountryName}
              countryId={mu.sponsorCountryId}
            />
          </div>
        )}
        {mu.typeLockedUntil && (
          <div>
            <span className="text-neutral-400">Locked until</span>
            {' '}
            {formatDate(mu.typeLockedUntil)}
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  )
}
