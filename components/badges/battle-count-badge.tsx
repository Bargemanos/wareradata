import type { ActiveBattleSummary } from '@/lib/rows'

import { Swords } from 'lucide-react'
import Link from 'next/link'

import { BADGE } from '@/components/badges/tone'
import { Flag } from '@/components/flag'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatNumber, plural } from '@/lib/format'
import { cn } from '@/lib/utils'

interface Props {
  count: number

  /**
   * Country id; when given the pill links to that country's active-battles tab.
   */
  countryId?: string

  /**
   * The matchups behind `count`, rendered in the hover tooltip. Omit to show a
   * pill with no hover detail.
   */
  battles?: ActiveBattleSummary[]
}

function battleLabel(b: ActiveBattleSummary): string {
  if (b.isTournament) {
    return 'Tournament'
  }

  return b.isResistance ? 'Resistance' : 'War'
}

/**
 * The "⚔ 2" pill after an entity in active battles; nothing for zero.
 *
 * With a countryId it links to that country's battles tab; with a `battles`
 * list it shows the matchups on hover, embedded by the server so the client
 * doesn't fetch.
 */
export function BattleCountBadge({ count, countryId, battles }: Props) {
  if (count <= 0) {
    return null
  }

  const summary = `In ${plural(count, 'active battle')}`

  // Nothing to link or hover: a plain pill with a native title.
  if (!countryId) {
    return (
      <Badge
        className={cn(BADGE.red, 'shrink-0 gap-0.5')}
        title={summary}
      >
        <Swords className="size-3" />
        {formatNumber(count)}
      </Badge>
    )
  }

  const pill = (
    <Link
      href={`/countries/${countryId}?tab=battles`}
      aria-label={summary}
      className="shrink-0"
    >
      <Badge className={cn(BADGE.red, 'hover:bg-red/25 gap-0.5')}>
        <Swords className="size-3" />
        {formatNumber(count)}
      </Badge>
    </Link>
  )

  // Linkable but no matchup list to show: skip the tooltip wrapper.
  if (!battles?.length) {
    return pill
  }

  return (
    <Tooltip>
      <TooltipTrigger render={pill} />
      <TooltipContent side="top" className="max-w-72 p-0">
        <div className="border-b border-neutral-50/20 px-3 py-1.5 font-medium">
          {summary}
        </div>
        <ul className="max-h-64 overflow-auto py-1">
          {battles.map(b => (
            <li key={b.id}>
              <Link
                href={`/battles/${b.id}`}
                className="flex items-center gap-2 px-3 py-1 hover:bg-neutral-50/15"
              >
                {b.opponentCode && <Flag code={b.opponentCode} className="shrink-0" />}
                <span className="min-w-0 truncate">
                  {b.opponentName ?? 'Unknown'}
                </span>
                <span className="ml-auto shrink-0 whitespace-nowrap text-neutral-50/60">
                  {battleLabel(b)}
                  {b.regionName ? ` · ${b.regionName}` : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  )
}
