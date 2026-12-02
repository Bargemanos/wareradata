import type { AllianceRow } from '@/lib/rows'

import { TierBadge } from '@/components/badges/tier-badge'
import { CompactNumber } from '@/components/cells/compact-number'
import { HeatCell } from '@/components/data-table/heat-cell'
import { TableFrame } from '@/components/data-table/table-frame'
import { EmptyDash } from '@/components/empty-dash'
import { Flag } from '@/components/flag'
import { InfoTooltip } from '@/components/info-tooltip'
import { InternalLink } from '@/components/links'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { detailHref } from '@/lib/detail-href'
import { EMPTY, formatDecimal, formatNumber, formatPercent } from '@/lib/format'
import { computeRanges } from '@/lib/query'

interface Props {
  alliance: AllianceRow
}

/**
 * The alliance's member countries with the stats the in-game view lacks.
 *
 * A few dozen rows at most, so a plain table instead of DataTable.
 */
export function MembersTable({ alliance: a }: Props) {
  // Heat ranges within this alliance's members, so the tints compare the bloc's
  // countries against each other rather than the whole world.
  const ranges = computeRanges(a.members)

  // The members' core developments sum to the alliance's; fall back to the
  // recomputed sum if the alliance-level field is ever missing.
  const coreTotal = a.coreDevelopment ?? a.members.reduce((sum, m) => sum + m.coreDevelopment, 0)

  return (
    <TableFrame>
      <Table className="min-w-[860px]">
        <TableHeader>
          <TableRow>
            <TableHead>Country</TableHead>
            <TableHead className="text-right">
              <InfoTooltip
                label="Core Dev"
                hint="Development of this country's core (original) regions; drives the Share column."
              />
            </TableHead>
            <TableHead className="text-right">Share</TableHead>
            <TableHead className="text-right">
              <InfoTooltip
                label="Avg Dev"
                hint="(core + current development) / 2"
              />
            </TableHead>
            <TableHead className="text-right">Population</TableHead>
            <TableHead className="text-right">Weekly Dmg</TableHead>
            <TableHead className="text-right">Wealth</TableHead>
            <TableHead className="text-right">Avg Lvl</TableHead>
            <TableHead>Tier</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {a.members.map((m) => {
            const share = coreTotal > 0 ? m.coreDevelopment / coreTotal : null

            return (
              <TableRow key={m.countryId}>
                <TableCell>
                  <span className="flex min-w-0 items-center gap-2">
                    <Flag code={m.code} />
                    <InternalLink href={detailHref('country', m.countryId, m.name)} className="truncate">
                      {m.name}
                    </InternalLink>
                    {m.suspended && <Badge variant="destructive">suspended</Badge>}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <HeatCell value={m.coreDevelopment} range={ranges.coreDevelopment} mode="median">
                    {formatDecimal(m.coreDevelopment)}
                  </HeatCell>
                </TableCell>
                <TableCell className="text-muted-foreground text-right text-xs tabular-nums">
                  {share !== null ? formatPercent(share) : EMPTY}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <HeatCell value={m.averageDevelopment} range={ranges.averageDevelopment} mode="median">
                    {formatDecimal(m.averageDevelopment)}
                  </HeatCell>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {m.activePopulation === null ? <EmptyDash /> : (
                    <HeatCell value={m.activePopulation} range={ranges.activePopulation} mode="ramp">
                      {formatNumber(m.activePopulation)}
                    </HeatCell>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <HeatCell value={m.weeklyDamage} range={ranges.weeklyDamage} mode="median">
                    <CompactNumber value={m.weeklyDamage} />
                  </HeatCell>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <HeatCell value={m.citizenWealth} range={ranges.citizenWealth} mode="median">
                    <CompactNumber value={m.citizenWealth} />
                  </HeatCell>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {m.avgLevel === null ? <EmptyDash /> : (
                    <HeatCell value={m.avgLevel} range={ranges.avgLevel} mode="median">
                      {m.avgLevel}
                    </HeatCell>
                  )}
                </TableCell>
                <TableCell><TierBadge tier={m.damageTier} /></TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </TableFrame>
  )
}
